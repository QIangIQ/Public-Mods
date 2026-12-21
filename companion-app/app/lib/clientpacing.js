// Client-side next-horde / next-special estimate (works without host data, e.g. public Havoc).
// A client does not run the pacing manager, so its live timers are not readable. What a client does see:
//   spawn / death counters per breed (Link C spawn:<b> / death:<b>), breed tags (B: horde, special),
//   players' main-path distances (Q path_d), team states (P), objectives (O), gameplay time (H t).
// What the source fixes (Darktide 1.13.4, Aussiemon e46b892):
//   Hordes, Havoc ruleset 02 (mutator_horde_pacing_template.lua:629-665): horde_timer_range 100-200,
//     first_spawn_timer_modifer 0.4-0.8, time_between_waves 7, travel_distance_required_for_horde 45-70 m,
//     travel_distance_spawning false (timer runs on dt). Ruleset 01 (:216-222): 140-240, waves 10 s.
//   Horde timer: +dt x ramp(hordes) x rate_modifier while hordes are allowed (horde_pacing.lua:51-120);
//     rate_modifier = 1 + Havoc horde_spawn_rate_modifier (game_mode_extension_havoc.lua:107-110).
//     Not allowed: ceil(furthest_travel / required_m) - triggered <= 0, spawned >= max_active, CR gate (:81-101).
//   Specials, Havoc resistance 6 (havoc_specials_pacing_template.lua:399-420): timer_range 60-220; a slot re-rolls
//     on its special's death (specials_pacing.lua:351-362); above 10 s the timer runs at dt x ramp(specials) x
//     _timer_multiplier, below 10 s at plain dt (:265, 446-460). When the last alive special dies a coordinated
//     strike may start instead (:1199-1240, chance 0.35, 90-190 s): not modelled.
//   Ramp, the speed-up (pacing_manager.lua:734-813; challenge 5 settings default_pacing_template.lua:158-177;
//     Havoc clones the default template, havoc_pacing_template.lua:8): ramp = 1 + (max - 1) x pct, pct = 1 -
//     left / 200; left drops by dt + metres travelled while the forward travel changed in the last 20 s; at 100 %
//     it holds 100 s, then waits for a clear: a player death or a knock-down on 2 wounds (:583-585, 622-625) or
//     120-200 s, then restarts at 1. It only runs in the build-up pacing states (:742), which follow tension, a
//     server value a client cannot read. So the modelled ramp is the fastest it can be (an upper bound).
// Estimates are kept in timer units (seconds at speed 1): "earliest" integrates the upper-bound speed over all
// time not surely blocked; "typical" integrates the mid speed over time surely allowed. Every horde / special a
// client sees gives k = typical progress at arrival / template midpoint; the median k (this run, else stored past
// runs) rescales the typical target ("black box" calibration). Bursts and spawns during a mid-mission event
// objective are not used (terror events also spawn horde and special breeds).
'use strict';
const fs = require('fs');

const HORDE_RULES = {
  mutator_havoc_override_horde_pacing_02: { key: 'havoc02', timer: [100, 200], first: [0.4, 0.8], waves_s: 7, req_m: [45, 70] },
  mutator_havoc_override_horde_pacing_01: { key: 'havoc01', timer: [140, 240], first: [0.4, 0.8], waves_s: 10, req_m: [45, 70] },
};
const SPECIAL_RULE = { timer: [60, 220], slow_below: 10 };
const RAMP = { duration: 200, hold: 100, pause_s: 20, reset: [120, 200] }; // challenge 5 entry
// horde-tagged spawns inside WAVE_WIN seconds that count as a horde (app rule, not game). Checked on real Havoc 40
// replays (tools/replay_sim.js): hordes stream in over 10-30 s at about 2-14 a second, so 8 in 3 s missed many.
const WAVE_MIN = 10;
const WAVE_WIN = 10;
const MAX_SAMPLES = 200;
// objective name -> { type, event }: event_type mid_event / end_event from the game's objective templates
// (settings/mission_objective/templates/*_objective_template.lua; built by tools/build_objective_map.js)
const OBJ_EVENTS = (() => { try { return require('./objective_events.json'); } catch (e) { return {}; } })();
const NOT_EVENT = new Set(['side', 'goal']); // fallback for names not in the map (app heuristic)
const isEvent = (o) => { const m = OBJ_EVENTS[o.name]; return m ? !!m.event : !!(o.type && !NOT_EVENT.has(o.type)); };

const quant = (a, q) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const i = (s.length - 1) * q; const lo = Math.floor(i); return s[lo] + (s[Math.min(s.length - 1, lo + 1)] - s[lo]) * (i - lo); };
// seconds to burn `left` timer units: above 10 left at speed sp, the last 10 at speed 1 (specials_pacing.lua:446-460)
const timeFor = (left, sp) => (left <= 0 ? 0 : left > 10 ? (left - 10) / sp + 10 : left);

class ClientPacing {
  constructor(storePath) { this.storePath = storePath || null; this.learned = this.load(); this.reset(); }
  load() { try { return this.storePath ? JSON.parse(fs.readFileSync(this.storePath, 'utf8')) : {}; } catch (e) { return {}; } }
  save() { if (!this.storePath) return; try { fs.writeFileSync(this.storePath, JSON.stringify(this.learned)); } catch (e) { /* keep in memory */ } }
  addSample(kind, ruleKey, mission, v) {
    for (const k of [`${kind}:${ruleKey}`, `${kind}:${ruleKey}:${mission || '?'}`]) { const a = (this.learned[k] = this.learned[k] || []); a.push(Math.round(v * 1000) / 1000); if (a.length > MAX_SAMPLES) a.shift(); }
    (this.run[kind] = this.run[kind] || []).push(v);
    this.save();
  }
  reset() {
    this.prev = null; this.hordeSpawns = []; this.lastBurst = null; this.hordes = []; this.inBurst = false; this.eventBursts = 0;
    this.uP = 0; this.uA = 0; this.lastT = null; this.burstEnd = null; this.joinT = null; this.pendingSpecials = []; this.run = {};
    this.ramp = { left: RAMP.duration, hold: null, waiting: false, resetAt: null }; this.lastLead = null; this.fwdT = null; this.prevStates = {};
    this.rampNow = null; this.eventActive = false; this.warmUntil = null; this.lastSpecialT = null;
  }
  rampPct() { return Math.min(1, 1 - this.ramp.left / RAMP.duration); }
  stepRamp(t, dt, travelled, cleared) {
    const R = this.ramp;
    const moving = this.fwdT != null && t - this.fwdT < RAMP.pause_s;
    if (moving) R.left = Math.max(0, R.left - (dt + travelled));
    if (this.rampPct() >= 1 && R.hold == null && !R.waiting) R.hold = RAMP.hold;
    else if (R.hold != null && !R.waiting) {
      R.hold = Math.max(0, R.hold - (dt + travelled));
      if (R.hold <= 0) { R.waiting = true; R.resetAt = t + (RAMP.reset[0] + RAMP.reset[1]) / 2; }
    }
    if (R.waiting && (cleared || t >= R.resetAt)) this.ramp = { left: RAMP.duration, hold: null, waiting: false, resetAt: null };
  }

  // f: parsed fast frame; caps: director() result; slow: slow JSON
  ingest(f, caps, slow) {
    if (!f || f.t == null || !f.breeds) return;
    const t = f.t; const mission = slow && slow.mission ? slow.mission.id : null;
    const muts = new Set(slow && slow.mission && Array.isArray(slow.mission.mutators) ? slow.mission.mutators : []);
    this.rule = HORDE_RULES[[...muts].find((m) => HORDE_RULES[m])] || null;
    // replay playback: the replay session does not load Havoc mutators, so the Havoc 40 ruleset is assumed
    // (owner: main use is Havoc 40); a seek is a time jump: start over, and ignore the respawn burst after it
    this.assumed = false;
    if (f.replay && !this.rule) { this.rule = HORDE_RULES.mutator_havoc_override_horde_pacing_02; this.assumed = true; }
    this.mission = mission;
    if (this.lastT != null && (t < this.lastT - 1 || (f.replay && t > this.lastT + 5))) this.reset();
    if (this.warmUntil == null) this.warmUntil = f.replay ? t + 5 : -1;
    if (this.joinT == null) this.joinT = t;
    const dt = this.lastT == null ? 0 : Math.max(0, Math.min(2, t - this.lastT));
    const R = this.rule; const havocR6 = !!(caps && caps.havoc && caps.r >= 6) || this.assumed;
    this.havocR6 = havocR6;
    let dHorde = 0, dSpecSpawn = 0, dSpecDeath = 0;
    if (this.prev) {
      f.breeds.forEach((name, b) => {
        const tags = f.tags[b] || [];
        const ds = (f.counters['spawn:' + b] || 0) - (this.prev['spawn:' + b] || 0);
        const dd = (f.counters['death:' + b] || 0) - (this.prev['death:' + b] || 0);
        if (ds < 0 || dd < 0) return; // Link reloaded
        if (tags.includes('horde')) dHorde += ds;
        if (tags.includes('special')) { dSpecSpawn += ds; dSpecDeath += dd; }
      });
    }
    this.prev = Object.assign({}, f.counters);
    this.eventActive = (f.objectives || []).some(isEvent);

    // forward travel (furthest player along the main path) and team deaths / knock-downs for the ramp model
    const pds = Object.values(f.slots).map((q) => q.path_d).filter((x) => typeof x === 'number');
    const lead = typeof f.dir.path_lead_m === 'number' && f.dir.path_lead_m > 0 ? f.dir.path_lead_m : (pds.length ? Math.max(...pds) : null);
    let travelled = 0;
    if (lead != null && (this.lastLead == null || lead > this.lastLead + 0.5)) { travelled = this.lastLead == null ? 0 : lead - this.lastLead; this.fwdT = t; this.lastLead = lead; }
    let cleared = false;
    for (const p of f.team || []) {
      const was = this.prevStates[p.slot];
      if (p.state === 'DEAD' && was !== 'DEAD') cleared = true;
      if (p.state === 'DOWNED' && was !== 'DOWNED' && (f.slots[p.slot] || {}).wounds === 2) cleared = true;
      this.prevStates[p.slot] = p.state;
    }
    this.stepRamp(t, dt, travelled, cleared);
    const maxOf = (type) => (caps && caps.gates ? (caps.gates.find((g) => g.type === type) || {}).rampMax || 1 : 1);
    const rH = 1 + (maxOf('hordes') - 1) * this.rampPct();
    const rS = 1 + (maxOf('specials') - 1) * this.rampPct();
    this.rampNow = { hordes: rH, specials: rS, pct: this.rampPct(), waiting: this.ramp.waiting };
    const rate = 1 + ((caps && caps.horde && caps.horde.rate) || 0);

    // horde allowance (client view): travel rule bounds from lead distance and hordes seen
    const trig = this.hordes.length;
    let travel = 'unknown';
    if (R && lead != null) travel = Math.ceil(lead / R.req_m[1]) > trig ? 'allowed' : Math.ceil(lead / R.req_m[0]) <= trig ? 'blocked' : 'maybe';
    const hg = caps && caps.gates ? caps.gates.find((g) => g.type === 'hordes') : null;
    const crHeld = !!(hg && hg.thr && hg.cr >= hg.thr); // client CR is an upper bound: only "maybe held"
    const hm = caps && caps.rows ? caps.rows.find((x) => x.key === 'horde_minions') : null;
    const minionsFull = !!(hm && hm.cap && hm.cur >= hm.cap);
    if (!(travel === 'blocked' || minionsFull)) this.uP += dt * rate * rH;
    if ((travel === 'allowed' || travel === 'unknown') && !crHeld && !minionsFull) this.uA += dt * rate * (1 + rH) / 2; // unknown lead: not held
    this.travel = { state: travel, lead, trig, needM: R && lead != null ? { min: trig * R.req_m[0] - lead, max: trig * R.req_m[1] - lead } : null };
    this.crHeld = crHeld; this.minionsFull = minionsFull;

    // horde waves from horde-tagged spawn bursts; bursts during a mid-mission event are not counted as hordes
    const gate = this.eventActive && ClientPacing.GATE_EVENTS;
    if (dHorde > 0) { this.hordeSpawns.push([t, dHorde]); if (this.inBurst && !gate) { this.uP = 0; this.uA = 0; this.burstEnd = t; } } // the game restarts the horde timer at every wave spawn (horde_pacing.lua:168)
    while (this.hordeSpawns.length && this.hordeSpawns[0][0] < t - WAVE_WIN) this.hordeSpawns.shift();
    const recent = this.hordeSpawns.reduce((a, x) => a + x[1], 0);
    if (t < this.warmUntil) { this.hordeSpawns.length = 0; }
    else if (!this.inBurst && recent >= WAVE_MIN) {
      this.inBurst = true; const at = this.hordeSpawns[0][0];
      if (this.eventActive) this.eventBursts++;
      if (!gate) {
        // bursts that start within 15 s of the previous burst's last spawn are waves of one horde (same rule as tools/replay_sim.js)
        const sameHorde = this.burstEnd != null && this.hordes.length > 0 && at - this.burstEnd <= 15;
        if (!sameHorde) {
          // measured gap between horde starts (seconds); the first horde's time from mission start goes to its own list
          if (R && this.hordes.length) this.addSample('hordeGap', R.key, mission, at - this.hordes[this.hordes.length - 1].start);
          else if (R && this.joinT <= 5) this.addSample('hordeFirst', R.key, mission, at);
          if (R && this.uA > 0 && (this.hordes.length > 0 || this.joinT <= 5)) { const first = this.hordes.length === 0; const mid = ((R.timer[0] + R.timer[1]) / 2) * (first ? (R.first[0] + R.first[1]) / 2 : 1); this.addSample('hordeK', R.key, mission, this.uA / mid); }
          this.hordes.push({ start: at, last: at, waves: 1 });
        } else { const h = this.hordes[this.hordes.length - 1]; h.last = at; h.waves++; }
        this.lastBurst = at; this.burstEnd = t; this.uP = 0; this.uA = 0;
      }
    }
    if (this.inBurst && recent === 0) this.inBurst = false;

    // specials: a death opens a slot re-roll; its progress in timer units; spawns pair FIFO with open deaths
    for (const p of this.pendingSpecials) {
      p.uP += dt * (SPECIAL_RULE.timer[0] - p.uP > 10 ? rS : 1);
      p.uA += dt * ((SPECIAL_RULE.timer[0] + SPECIAL_RULE.timer[1]) / 2 - p.uA > 10 ? (1 + rS) / 2 : 1);
    }
    if (t < this.warmUntil) { dSpecDeath = 0; dSpecSpawn = 0; }
    for (let i = 0; i < dSpecDeath; i++) this.pendingSpecials.push({ died: t, uP: 0, uA: 0, event: this.eventActive });
    for (let i = 0; i < dSpecSpawn; i++) {
      if (havocR6 && !this.eventActive && this.lastSpecialT != null && i === 0) this.addSample('specialGap', 'havoc_r6', mission, t - this.lastSpecialT);
      if (i === 0) this.lastSpecialT = t;
      const p = this.pendingSpecials.shift();
      if (p && havocR6 && !this.eventActive && !p.event && p.uA > 0) this.addSample('specialK', 'havoc_r6', mission, p.uA / ((SPECIAL_RULE.timer[0] + SPECIAL_RULE.timer[1]) / 2));
    }
    if (this.pendingSpecials.length > 20) this.pendingSpecials.splice(0, this.pendingSpecials.length - 20);
    this.lastT = t;
  }

  // Measured estimate: given the time already waited, the remaining time is read from the real gaps longer than that
  // (conditional quantiles). earliest = 10th percentile, typical = median, expect = halfway. Needs 3+ such gaps.
  measured(kind, key, waited) {
    const sets = [[this.run[kind] || [], 'this run'], [this.learned[`${kind}:${key}:${this.mission || '?'}`] || [], 'this mission, past runs'], [this.learned[`${kind}:${key}`] || [], 'all missions, past runs']];
    for (const [a, label] of sets) {
      if (a.length < 8) continue;
      const rest = a.filter((g) => g > waited).map((g) => g - waited);
      if (rest.length < 3) return { inPess: 0, inAvg: 0, inExpect: 0, src: `${label} (${a.length}): overdue, waited longer than ${a.length - rest.length} of ${a.length}`, overdue: true };
      const p10 = quant(rest, 0.1), p50 = quant(rest, 0.5);
      return { inPess: p10, inAvg: p50, inExpect: (p10 + p50) / 2, src: `${label} (${a.length} gaps)` };
    }
    return null;
  }

  view(caps) {
    const R = this.rule; const out = { assumed: !!this.assumed, rule: R ? R.key : null, ramp: this.rampNow, eventActive: this.eventActive, eventBursts: this.eventBursts, horde: null, specials: null };
    const rate = 1 + ((caps && caps.horde && caps.horde.rate) || 0);
    const rH = this.rampNow ? this.rampNow.hordes : 1, rS = this.rampNow ? this.rampNow.specials : 1;
    const pickK = (kind, key) => {
      const run = this.run[kind] || []; const Lm = this.learned[`${kind}:${key}:${this.mission || '?'}`] || []; const L = this.learned[`${kind}:${key}`] || [];
      const src = run.length >= 2 ? { a: run, label: 'this run' } : Lm.length >= 3 ? { a: Lm, label: 'this mission, past runs' } : L.length >= 3 ? { a: L, label: 'all missions, past runs' } : null;
      // typical uses the median k; earliest uses the 15th percentile, never above 1 (the template floor)
      return src ? { k: quant(src.a, 0.5), kLo: Math.min(1, quant(src.a, 0.15)), label: `${src.label} (${src.a.length})` } : { k: 1, kLo: 1, label: 'template' };
    };
    if (R) {
      const first = this.hordes.length === 0;
      const lo = R.timer[0] * (first ? R.first[0] : 1); const mid = ((R.timer[0] + R.timer[1]) / 2) * (first ? (R.first[0] + R.first[1]) / 2 : 1);
      const K = pickK('hordeK', R.key);
      const inPess = Math.max(0, lo * K.kLo - this.uP) / (rate * rH);
      const inAvg = Math.max(0, mid * K.k - this.uA) / (rate * (1 + rH) / 2);
      out.horde = { first, lateJoin: first && this.joinT > 30, inPess, inAvg, inExpect: (inPess + inAvg) / 2, src: K.label, k: K.k,
        travel: this.travel, crHeld: this.crHeld, minionsFull: this.minionsFull, hordes: this.hordes.length, model: 'template' };
      // measured gaps win when there are enough of them (replay check, tools/replay_sim.js)
      const t = this.lastT;
      const M = t == null ? null : first ? (this.joinT <= 5 ? this.measured('hordeFirst', R.key, t) : null) : this.measured('hordeGap', R.key, t - this.hordes[this.hordes.length - 1].start);
      if (M) Object.assign(out.horde, M, { model: 'measured' });
    }
    if ((caps && caps.havoc && caps.r >= 6) || this.assumed) {
      const lo = SPECIAL_RULE.timer[0]; const mid = (SPECIAL_RULE.timer[0] + SPECIAL_RULE.timer[1]) / 2; const K = pickK('specialK', 'havoc_r6');
      out.specials = { src: K.label, k: K.k, pessT: timeFor(lo, rS), avgT: timeFor(mid * K.k, (1 + rS) / 2),
        pending: this.pendingSpecials.map((p) => { const inPess = timeFor(lo * K.kLo - p.uP, rS); const inAvg = timeFor(mid * K.k - p.uA, (1 + rS) / 2); return { died: p.died, inPess, inAvg, inExpect: (inPess + inAvg) / 2 }; }) };
      // next special of any kind from measured gaps between special spawns
      const MS = this.lastT != null && this.lastSpecialT != null ? this.measured('specialGap', 'havoc_r6', this.lastT - this.lastSpecialT) : null;
      if (MS) out.specials.next = MS;
    }
    return out;
  }
}

// Bursts during a mid/end-event objective: GATE_EVENTS true skips them (not hordes); false counts them (decided by
// the replay check, tools/replay_sim.js).
ClientPacing.GATE_EVENTS = false; // replay check 2026-11-24, 10 Havoc 40 games, 60 points: counting them gave 21 s vs 28 s median error

module.exports = { ClientPacing, HORDE_RULES, SPECIAL_RULE, RAMP, quant, timeFor };
