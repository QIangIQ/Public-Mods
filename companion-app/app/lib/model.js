// All maths the in-game Link does NOT do. Input: parsed fast frames (wire.js). Output: view().
'use strict';
const { director } = require('./director');
const { ClientPacing } = require('./clientpacing');

const { AREA } = require('./abilities');
const { dodge, bleedout } = require('./derive');
const { nextChance } = require('./prd');

// Breed class from the game's breed tags, in the order HavocTracker_cap.lua classify() uses
// (Dio's HavocTracker/scripts/mods/HavocTracker/HavocTracker_cap.lua:356-420): name overrides,
// ritualist, monster, captain, elite(+ogryn), special, horde, roamer.
const BY_NAME = { chaos_armored_hound: 'armored', chaos_mutator_daemonhost: 'excluded' };
const BIG_TIMED = new Set(['chaos_daemonhost', 'chaos_mutator_daemonhost']);
const DANGER = { chaos_poxwalker_bomber: [[6, 'blast'], [3, 'close']], chaos_daemonhost: [[7.5, 'alert'], [12, 'outer']], chaos_mutator_daemonhost: [[7.5, 'alert'], [12, 'outer']] };
function classify(name, tags) {
  if (BY_NAME[name]) return BY_NAME[name];
  const t = new Set(tags || []);
  if (t.has('ritualist')) return 'excluded';
  if (t.has('monster')) return 'monster';
  if (t.has('captain')) return 'captain';
  if (t.has('elite')) return t.has('ogryn') ? 'ogryn' : 'elite';
  if (t.has('special')) return 'special';
  if (t.has('horde')) return 'horde';
  if (t.has('roamer')) return 'roamer';
  return 'other';
}
// Weights of HavocTracker's cap model (HavocTracker_cap.lua:126-163); a model, not game values.
const CAP_W = { ogryn: 2.0, elite: 1.0, special: 1.0, horde: 0.3, roamer: 0.3 };
const CAP_BUDGET = 55; // HavocTracker_cap.lua:7

// Bearing clockwise from world +y (DCL_map.lua unit_heading convention), 0..360.
function bearing(me, x, y) { const b = Math.atan2(x - me.x, y - me.y) * 180 / Math.PI; return (b + 360) % 360; }

class Model {
  constructor(opts) { this.cp = new ClientPacing(opts && opts.pacingStore); this.reset(null); }

  reset(mission) {
    this.mission = mission;
    if (this.cp) this.cp.reset();
    this.dmgHist = []; // [t, cumulative dmg]
    this.timerHist = {}; // pacing timers: key -> [[t, value]] (last 6 s, cleared when the timer resets)
    this.hpHist = {}; // boss / daemonhost unit id -> [[t, hp fraction]] (last 8 s), for the time-to-zero / time-to-full estimate
    this.tgHist = []; // [t, tg]
    this.seen = new Set();
    this.log = [];
    this.kills = []; // notable kills (E kill: slot, in-game breed name, group), newest last, 40 kept
    this.frame = null;
    this.prevCharges = {};
    this.slotTg = {}; // slot -> [[t, tg]] for 2 s
    this.downHp = {}; // slot -> [[t, hp]] while DOWNED
    this.hist = []; // one sample per second, 120 s: {t, minions, cr, tg, team_tg, dps, tension, lead}
    this.lastSample = null;
    this.feed = []; // spawn/death events of non-horde units, 60 s
    this.objHist = {}; // objective name -> [[t, progress 0..1]]
    this.pulses = [];
  }

  addLog(t, src, text) { this.log.unshift({ t, src, text }); if (this.log.length > 200) this.log.length = 200; }

  ingest(fast, slow) {
    if (!fast) return;
    const mission = slow && slow.mission ? slow.mission.id : this.mission;
    if (mission !== this.mission || (this.frame && fast.t != null && this.frame.t != null && fast.t < this.frame.t - 1)) this.reset(mission);
    this.prevTrickle = this.frame && this.frame.trickle ? this.frame.trickle.timer : null;
    if (fast.t != null) {
      // health history of big units (bosses, captains, daemonhosts): ritual_timer / RitualZones estimate time left
      // from the health-% rate (ritual_timer_main.lua:212-234, RitualZones.lua:4006-4095)
      const seen = new Set();
      for (const u of fast.units || []) {
        if (u.hp == null || !(BIG_TIMED.has(u.breed) || (u.tags || []).includes('monster') || (u.tags || []).includes('captain'))) continue;
        seen.add(u.id); const h = (this.hpHist[u.id] = this.hpHist[u.id] || []);
        h.push([fast.t, u.hp]); while (h.length > 1 && h[0][0] < fast.t - 8) h.shift();
      }
      for (const id of Object.keys(this.hpHist)) if (!seen.has(Number(id))) delete this.hpHist[id];
    }
    if (fast.t != null) {
      const track = (key, v, dir) => { // dir +1 counts up (horde), -1 counts down (specials)
        if (typeof v !== 'number') { delete this.timerHist[key]; return; }
        const h = (this.timerHist[key] = this.timerHist[key] || []);
        if (h.length && (v - h[h.length - 1][1]) * dir < -0.05) h.length = 0; // reset or new roll
        h.push([fast.t, v]); while (h.length > 1 && h[0][0] < fast.t - 6) h.shift();
      };
      track('horde', fast.dir.horde_timer, 1);
      for (const s of fast.sslots || []) track('special' + s.slot, s.spawned ? null : s.timer, -1);
    }
    this.frame = fast;
    this.slow = slow;
    // replay playback runs as a local single-player session, so its pacing manager is not the recorded game's:
    // treat it as a client (host-only rows off) and let the estimator assume the Havoc 40 ruleset (clientpacing.js)
    const dirOf = (fr) => (fr && fr.replay ? Object.assign({}, fr.dir, { host: 0 }) : (fr ? fr.dir : {}));
    this.dirOf = dirOf;
    try { this.cp.ingest(fast, director(dirOf(fast), slow, fast.units, fast.team), slow); } catch (e) { /* estimate only */ }
    const t = fast.t;
    if (t != null) {
      if (this.lastSample == null || t - this.lastSample >= 1) { this.lastSample = t; this.sample(fast, t, slow); }
      if (fast.counters.dmg != null) { this.dmgHist.push([t, fast.counters.dmg]); while (this.dmgHist.length && this.dmgHist[0][0] < t - 60) this.dmgHist.shift(); }
      if (fast.self.tg != null) { this.tgHist.push([t, fast.self.tg]); while (this.tgHist.length && this.tgHist[0][0] < t - 5) this.tgHist.shift(); }
    }
    // per-teammate toughness rate (P lines), 2 s window
    if (t != null) {
      for (const p of fast.team) {
        if (p.tg == null) continue;
        const h = (this.slotTg[p.slot] = this.slotTg[p.slot] || []);
        h.push([t, p.tg]); while (h.length && h[0][0] < t - 2) h.shift();
      }
      if (fast.self.tg != null && slow && Array.isArray(slow.team)) {
        const mine = slow.team.find((p) => p.self);
        if (mine) { const h = (this.slotTg[mine.slot] = this.slotTg[mine.slot] || []); h.push([t, fast.self.tg]); while (h.length && h[0][0] < t - 2) h.shift(); }
      }
    }
    // objective progress history for fill-time estimates (10 s window)
    if (t != null) for (const o of fast.objectives || []) {
      const p = o.inc_max > 0 ? o.inc / o.inc_max : (o.total ?? o.prog);
      if (p == null) continue;
      const h = (this.objHist[o.name] = this.objHist[o.name] || []); h.push([t, p]); while (h.length && h[0][0] < t - 10) h.shift();
    }
    // bleedout samples while a teammate is DOWNED
    if (t != null) for (const p of fast.team) {
      if (p.state === 'DOWNED' && p.hp != null) { const h = (this.downHp[p.slot] = this.downHp[p.slot] || []); h.push([t, p.hp]); while (h.length && h[0][0] < t - 4) h.shift(); }
      else delete this.downHp[p.slot];
    }
    // ability use: a slot's combat-ability charges went down
    if (t != null) {
      for (const [slot, q] of Object.entries(fast.slots)) {
        const prev = this.prevCharges[slot];
        if (q.abl_charges != null && prev != null && q.abl_charges < prev) {
          const mine = slow && Array.isArray(slow.team) && slow.team.find((p) => p.self);
          const pos = fast.team.find((p) => String(p.slot) === slot) || (mine && String(mine.slot) === slot ? fast.me : null);
          const area = AREA[q.abl_name];
          if (pos) this.pulses.push({ slot: +slot, t, x: pos.x, y: pos.y, z: pos.z, name: q.abl_name || 'ability', r: area ? area.r : null, s: area ? area.s : 2, label: area ? area.label : (q.abl_name || 'ability') });
          this.addLog(t, 'ability', `slot ${slot} ${q.abl_name || ''}`);
        }
        if (q.abl_charges != null) this.prevCharges[slot] = q.abl_charges;
      }
      this.pulses = this.pulses.filter((p) => t - p.t <= p.s);
    }
    for (const e of fast.events) {
      if (e.eseq == null || this.seen.has(e.eseq)) continue;
      this.seen.add(e.eseq);
      if (e.kind === 'spawn' || e.kind === 'death') { this.feed.push({ t: e.t, kind: e.kind, breed: e.a, id: e.b }); }
      if (e.kind === 'kill') { this.kills.push({ t: e.t, slot: e.a, breed: e.b, group: e.c }); if (this.kills.length > 40) this.kills.shift(); }
      this.addLog(e.t, e.kind, [e.a, e.b].filter(Boolean).join(' '));
    }
  }

  sample(f, t, slow) {
    let cr = 0; for (const u of f.units) cr += u.cr || 0;
    const tgs = f.team.map((p) => (p.tg_max ? p.tg / p.tg_max : null)).filter((x) => x != null);
    const s = { t, minions: f.units.length, cr, tg: f.self.tg_max ? f.self.tg / f.self.tg_max : null, team_tg: tgs.length ? tgs.reduce((a, b) => a + b, 0) / tgs.length : null,
      dps: this.dps(5), tension: typeof f.dir.tension === 'number' ? f.dir.tension : null, lead: typeof f.dir.path_lead_m === 'number' ? f.dir.path_lead_m : null };
    this.hist.push(s); while (this.hist.length && this.hist[0].t < t - 120) this.hist.shift();
    this.feed = this.feed.filter((e) => e.t >= t - 60);
  }

  dps(window) {
    const h = this.dmgHist; if (h.length < 2) return null;
    const last = h[h.length - 1]; let first = h[0];
    for (const p of h) { if (p[0] >= last[0] - window) { first = p; break; } }
    const dt = last[0] - first[0]; return dt > 0 ? (last[1] - first[1]) / dt : null;
  }

  tough() {
    const h = this.tgHist; if (h.length < 2) return null;
    let gain = 0, loss = 0;
    for (let i = 1; i < h.length; i++) { const d = h[i][1] - h[i - 1][1]; if (d > 0) gain += d; else loss -= d; }
    const dt = h[h.length - 1][0] - h[0][0]; if (dt <= 0) return null;
    return { gain_s: gain / dt, loss_s: loss / dt, net_s: (gain - loss) / dt };
  }

  view() {
    const f = this.frame;
    const slotTough = {};
    for (const [slot, h] of Object.entries(this.slotTg)) { if (h.length > 1 && h[h.length - 1][0] > h[0][0]) slotTough[slot] = (h[h.length - 1][1] - h[0][1]) / (h[h.length - 1][0] - h[0][0]); }
    const bleed = {}; for (const [slot, h] of Object.entries(this.downHp)) bleed[slot] = bleedout(h);
    // objectives with an estimated time to fill (progress rate over the last 10 s)
    const objectives = (f ? f.objectives || [] : []).map((o) => {
      const p = o.inc_max > 0 ? o.inc / o.inc_max : (o.total ?? o.prog);
      const h = this.objHist[o.name] || []; let eta = null;
      if (h.length > 1) { const dt = h[h.length - 1][0] - h[0][0]; const dp = h[h.length - 1][1] - h[0][1]; if (dt > 1 && dp > 0) eta = (1 - p) / (dp / dt); }
      return Object.assign({ p, eta }, o);
    });
    // main path: total = lead / share (both from the game); medicae relative to you along the path
    const d0 = f ? f.dir : {}; const sl = this.slow; const mine = sl && Array.isArray(sl.team) && sl.team.find((p) => p.self);
    const myPath = f && mine ? (f.slots[mine.slot] || {}).path_d : null;
    // clients: furthest_travel_distance stays 0 (nav_spawn_points are server-only), so lead = furthest player
    const pds = f ? Object.values(f.slots).map((q) => q.path_d).filter((x) => typeof x === 'number') : [];
    const leadFallback = pds.length ? Math.max(...pds) : null;
    const path = { lead: d0.path_lead_m > 0 ? d0.path_lead_m : leadFallback, pct: d0.path_pct ?? null, total: d0.path_total_m ?? (d0.path_lead_m != null && d0.path_pct > 0.01 ? d0.path_lead_m / d0.path_pct : null), me: myPath, beacons: f ? (f.beacons || []).slice().sort((a, b) => a - b) : [] };
    // respawn moves on once the lead passes a beacon's distance minus 25 m (BEACON_AHEAD_DISTANCE in Dio's DCL_extra.lua / HavocTracker /respawn_beacons)
    path.nextBeacon = path.lead != null ? path.beacons.find((b) => b - 25 > path.lead) ?? null : null;
    const medicae = (f ? f.medicae || [] : []).map((m) => ({ ...m, ahead: myPath != null && m.path_d != null ? m.path_d - myPath : null, d: f.me ? Math.hypot(m.x - f.me.x, m.y - f.me.y, m.z - f.me.z) : null }))
      .sort((a, b) => (a.ahead == null ? 1e9 : a.ahead < -5 ? 1e6 + -a.ahead : a.ahead) - (b.ahead == null ? 1e9 : b.ahead < -5 ? 1e6 + -b.ahead : b.ahead));
    // Twins odds (mutator_spawner.lua:356-380, 480-520): sections that hold candidates are equally likely,
    // then a uniform point in the section; one spawn (num_to_spawn 1). Live: renormalised over candidates
    // whose trigger is still ahead of the lead (fires at trigger <= ahead travel distance, :318-330).
    // A host plan entry for twins overrides (that is the real roll).
    const twins = (() => {
      const c = f ? f.twins || [] : []; if (!c.length) return [];
      const lead = path.lead; const bySec = {}; for (const p of c) (bySec[p.section] = bySec[p.section] || []).push(p);
      const S = Object.keys(bySec).length;
      const rows = c.map((p) => ({ ...p, p0: 1 / S / bySec[p.section].length, passed: lead != null && p.trigger <= lead }));
      const hostPick = f.plan.find((g) => g.kind === 'twins');
      const sum = rows.filter((r) => !r.passed).reduce((a, r) => a + r.p0, 0);
      for (const r of rows) r.p = hostPick ? (Math.abs(r.trigger - hostPick.trigger) < 0.2 && Math.abs((r.x ?? 0) - (hostPick.x ?? 0)) < 0.5 ? 1 : 0) : (r.passed || sum <= 0 ? 0 : r.p0 / sum);
      return rows.sort((a, b) => a.trigger - b.trigger);
    })();
    const plan = (f ? f.plan || [] : []).filter((g) => g.kind !== 'twins').map((g) => ({ ...g, ahead: path.lead != null && g.trigger != null ? g.trigger - path.lead : null })).sort((a, b) => a.trigger - b.trigger);
    // Entity caps / director: lib/director.js (template tables with source lines; host D values win).
    const caps = director(this.dirOf ? this.dirOf(f) : (f ? f.dir : {}), this.slow, f ? f.units : [], f ? f.team : []);
    const ritualsOn = !!(this.slow && this.slow.mission && [].concat(this.slow.mission.havoc_circumstances || [], this.slow.mission.mutators || []).some((m) => m === 'mutator_havoc_chaos_rituals'));
    // Live event countdowns. Objectives: get_time_left (timed) or the fill estimate. Terror events (host only):
    // the Link walks the event's node list; lo == hi is exact, hi null = waits on a kill / flow condition.
    const countdowns = [];
    for (const o of objectives) {
      if (o.time_left != null) countdowns.push({ kind: 'objective', name: o.name, what: 'ends', lo: o.time_left, hi: o.time_left });
      else if (o.eta != null) countdowns.push({ kind: 'objective', name: o.name, what: 'fills (est. from rate)', lo: o.eta, hi: o.eta, est: true });
    }
    for (const e of (f ? f.terror || [] : [])) {
      if (e.next_type) countdowns.push({ kind: 'terror', name: e.name, what: 'next ' + e.next_type.replace(/_/g, ' '), lo: e.next_lo, hi: e.next_hi, step: `${e.node}/${e.nodes} ${e.type}` });
      countdowns.push({ kind: 'terror', name: e.name, what: e.loops ? 'event end (can loop)' : 'event end', lo: e.end_lo, hi: e.end_hi, step: `${e.node}/${e.nodes} ${e.type}` });
    }
    // trickle: held at PAUSE_TRICKLE_TIME = 10 while over its stop threshold (terror_event_manager.lua:398, :425-440)
    const tr = f && f.trickle;
    if (tr) {
      const paused = tr.timer === 10 && this.prevTrickle === 10;
      countdowns.push({ kind: 'trickle', name: 'terror trickle', what: paused ? 'paused at cap' : `next wave (${tr.wave}/${tr.waves})`, lo: paused ? null : tr.timer, hi: paused ? null : tr.timer });
    }
    // Next spawns (host only): horde_pacing.lua:104-170 (_horde_timer counts up to _next_horde_at at
    // dt or metres travelled x ramp x rate modifier, frozen while hordes are not allowed :51-101);
    // specials_pacing.lua:382-470 (spawn_timer counts down at dt or metres x ramp, x1 below 10 s, frozen while
    // specials are not allowed). The rate is measured over the last 6 s, so a time is "at the current rate".
    const rateOf = (key, dir) => { const h = this.timerHist[key]; if (!h || h.length < 2) return null; const dt = h[h.length - 1][0] - h[0][0]; if (dt < 1.5) return null; return (h[h.length - 1][1] - h[0][1]) * dir / dt; };
    const locOf = (name) => { if (!f || !f.breeds || !name) return name; const i = f.breeds.indexOf(name); return i >= 0 && f.loc[i] ? f.loc[i] : name; };
    const eta = (left, rate) => (left == null ? { s: null, state: 'unknown' } : left <= 0 ? { s: 0, state: 'due' } : rate == null ? { s: null, state: 'measuring' } : rate < 0.02 ? { s: null, state: 'paused' } : { s: left / rate, state: 'running' });
    const spawns = { host: !!(f && f.dir.host === 1 && !f.replay), horde: null, specials: [] };
    if (f && f.horde && typeof f.dir.horde_timer === 'number' && typeof f.dir.horde_next_at === 'number') {
      const H = f.horde; const rate = rateOf('horde', 1);
      spawns.horde = { type: H.type, waves: H.waves, wave: f.dir.horde_wave, coordinated: H.coordinated, timeBased: f.dir.horde_time_based === 1, rate,
        breeds: H.breeds.map((b) => ({ ...b, loc: locOf(b.name) })), left: f.dir.horde_next_at - f.dir.horde_timer,
        next: eta(f.dir.horde_next_at - f.dir.horde_timer, rate), stinger: H.pre_at != null ? eta(H.pre_at - f.dir.horde_timer, rate) : null };
      // travel-based: the timer grows with metres moved, so the time holds only at the current pace (horde_pacing.lua:114-118)
      if (!spawns.horde.timeBased && spawns.horde.next.state === 'running') spawns.horde.next.approx = true;
      // coordinated strike active: the horde timer is not used; each strike counts down by dt (horde_pacing.lua:129-131, 365-380)
      if (H.coordinated) { spawns.horde.next = { s: null, state: 'coordinated' }; spawns.horde.stinger = null; }
    }
    spawns.strikes = f ? (f.strikes || []).map((s) => ({ ...s, next: s.left == null ? { s: null, state: 'unknown' } : s.left <= 0 ? { s: 0, state: 'due' } : { s: s.left, state: 'running' } })) : [];
    // specials above NO_MODIFIER_TIME = 10 run at dt x ramp x _timer_multiplier, below it at plain dt
    // (specials_pacing.lua:265, 446-460): split the time at 10 when the measured rate is the scaled one.
    const spRamp = f && typeof f.dir.ramp_specials === 'number' ? f.dir.ramp_specials : null;
    const spScale = spRamp != null ? spRamp * (typeof f.dir.specials_tm === 'number' ? f.dir.specials_tm : 1) : null;
    const spTravel = f ? f.dir.specials_travel === 1 : false;
    const specialEta = (left, rate) => {
      const e = eta(left, rate);
      if (e.state !== 'running') return e;
      if (spTravel) return Object.assign(e, { approx: true });
      if (left > 10 && spScale > 0) return { s: (left - 10) / rate + 10 / (rate / spScale), state: 'running' };
      return e;
    };
    if (f) for (const s of f.sslots || []) {
      const rate = rateOf('special' + s.slot, -1);
      spawns.specials.push({ ...s, loc: locOf(s.breed), next: s.spawned ? { s: null, state: 'alive' } : specialEta(s.timer, rate), stinger: s.spawned || s.foreshadow == null ? null : specialEta(s.foreshadow, rate) });
    }
    const order = (e) => (e.s != null ? e.s : e.state === 'due' ? -1 : e.state === 'alive' ? 2e9 : 1e9);
    spawns.specials.sort((a, b) => order(a.next) - order(b.next));
    spawns.client = this.cp.view(caps, f ? f.t : null);
    const out = { spawns, countdowns, caps, twins, plan, host: f ? f.dir.host === 1 : false, gate: f ? f.dir.monsters_allowed : null, twinsActive: f ? f.dir.twins_mutator === 1 : false, objectives, path, medicae, hist: this.hist, feed: this.feed, near: [], crTotal: 0, critNext: f ? nextChance(f.self.crit_chance, f.self.prd_state) : null, bleed, dodge: f ? dodge(Object.assign({ extra_dodges: f.stats.extra_consecutive_dodges }, f.self)) : null, slotTough, pulses: this.pulses, units: [], breeds: [], specials: [], bosses: [], counts: { total: 0 }, cap: null, dps: { cur5: this.dps(5), m60: this.dps(60) }, tough: this.tough(), log: this.log, kills: this.kills };
    if (!f) return out;
    const me = f.me; const by = new Map(); const cap = { pts: 0, budget: CAP_BUDGET, est: true };
    for (const u of f.units) {
      const cls = classify(u.breed, u.tags);
      const d = me ? Math.hypot(u.x - me.x, u.y - me.y, u.z - me.z) : null;
      const brg = me ? bearing(me, u.x, u.y) : null; const dz = me ? u.z - me.z : null;
      const big = cls === 'special' || cls === 'armored' || cls === 'monster' || cls === 'captain';
      const nm = u.loc || u.breed;
      out.units.push({ id: u.id, x: u.x, y: u.y, z: u.z, cls, label: big ? nm : null });
      out.crTotal += u.cr || 0;
      if (d != null) out.near.push({ id: u.id, breed: nm, cls, d, brg, dz, hp: u.hp, cr: u.cr });
      out.counts.total++; out.counts[cls] = (out.counts[cls] || 0) + 1;
      if (CAP_W[cls]) { cap.pts += CAP_W[cls]; cap[cls] = (cap[cls] || 0) + CAP_W[cls]; }
      let r = by.get(u.breed); if (!r) { r = { breed: u.loc || u.breed, id_name: u.breed, cls, n: 0, near: null, brg: null, dz: null, died: f.counters['death:' + u.b] ?? null, removed: f.counters['removed:' + u.b] ?? null, spawned: f.counters['spawn:' + u.b] ?? null }; by.set(u.breed, r); }
      r.n++; if (d != null && (r.near == null || d < r.near)) { r.near = d; r.brg = brg; r.dz = dz; }
      if (cls === 'special' || cls === 'armored') out.specials.push({ id: u.id, breed: nm, d, brg, dz, hp: u.hp });
      if (cls === 'monster' || cls === 'captain' || BIG_TIMED.has(u.breed)) {
        const h = this.hpHist[u.id]; let eta = null, dir = null;
        if (h && h.length > 1) { const dt = h[h.length - 1][0] - h[0][0]; const dh = h[h.length - 1][1] - h[0][1];
          if (dt >= 2 && Math.abs(dh) > 0.002) { const r = dh / dt; dir = r < 0 ? 'down' : 'up'; eta = r < 0 ? u.hp / -r : (1 - u.hp) / r; } }
        out.bosses.push({ id: u.id, breed: nm, d, hp: u.hp, eta, dir, ritual: u.breed === 'chaos_mutator_daemonhost' && ritualsOn });
      }
      // danger rings (danger_zone): poxburster blast radius 6 m, inner 3 m (minion_explosion_templates.lua:88-95);
      // daemonhost passive alert 7.5 m and outer alert 12 m (chaos_daemonhost_settings.lua:172-200)
      if (DANGER[u.breed]) out.units[out.units.length - 1].rings = DANGER[u.breed];
    }
    out.breeds = [...by.values()].sort((a, b) => (a.near ?? 1e9) - (b.near ?? 1e9));
    out.near.sort((a, b) => a.d - b.d); out.near.length = Math.min(out.near.length, 40);
    out.specials.sort((a, b) => (a.d ?? 1e9) - (b.d ?? 1e9));
    out.cap = cap;
    return out;
  }
}

module.exports = { Model, classify, bearing, CAP_W, CAP_BUDGET };
