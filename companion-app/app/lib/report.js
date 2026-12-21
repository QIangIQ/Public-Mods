// After-game report: built in the app from the frames it already receives (no extra in-game work).
// Per player slot, from P / Q lines: time alive, downed and disabled (by state), downs and deaths (state changes),
// time out of coherency, toughness breaks (toughness reaching 0), lowest health, distance moved, ability and blitz
// uses (charges going down), peak peril. Self only: accuracy and hit counters (C lines). The scoreboard block is the
// last QIangIQsAnotherScoreboard snapshot the Link sent (slow.scoreboard, per stat per slot). A health / toughness
// sample every 5 s per slot draws the timeline. The report is written when the mission ends (the screen leaves
// "mission" or the mission id changes) to <userData>/reports/<time>_<mission>.json.
'use strict';
const fs = require('fs');
const path = require('path');

const DISABLED = new Set(['NETTED', 'POUNCED', 'GRABBED', 'CONSUMED', 'LEDGE', 'HOGTIED']);
const SAMPLE_S = 5;

class ReportRecorder {
  constructor(dir) { this.dir = dir || null; this.cur = null; this.lastSaved = null; }

  start(f, slow) {
    const m = (slow && slow.mission) || {};
    this.cur = { version: 1, mission: m.id || '?', mission_name: m.name_key || null, circumstance: m.circumstance || null,
      havoc_rank: m.havoc_rank || null, havoc_modifiers: m.havoc_modifiers || [], replay: !!(f && f.replay) || !!m.replay,
      started_at: new Date().toISOString(), global_stats_start: (slow && slow.global_stats) || null, t0: f.t, t1: f.t, players: {}, self: {}, scoreboard: null, timeline: [], events: [], lastSample: null };
  }

  slot(s) {
    const P = this.cur.players;
    return P[s] || (P[s] = { slot: s, name: null, archetype: null, account: null, true_level: null, prestige: null, self: false, alive_s: 0, downed_s: 0, disabled_s: 0, dead_s: 0, out_of_coherency_s: 0,
      downs: 0, deaths: 0, disables: {}, toughness_breaks: 0, min_hp_pct: null, distance_m: 0, ability_uses: 0, blitz_uses: 0, peak_peril: 0,
      dmg_melee: null, dmg_ranged: null, dmg_other: null, dmg_boss: null, kills_boss: null, kills_elite: null, kills_special: null, kills_lesser: null, biggest_hit: null,
      blocks: null, blocks_broken: null, clutch_s: 0, clutches: 0, best_streak: 0, loadout: null,
      _state: null, _tg: null, _x: null, _abl: null, _blz: null, _clutch: false, _kAtDown: 0 });
  }

  ingest(f, slow, v) {
    if (!f || f.t == null) return;
    const onMission = f.screen === 'mission';
    const mid = slow && slow.mission ? slow.mission.id : null;
    if (this.cur && (!onMission || (mid && mid !== this.cur.mission) || f.t < this.cur.t1 - 5)) this.finish();
    if (!onMission) return;
    if (!this.cur) this.start(f, slow);
    const R = this.cur; const dt = Math.max(0, Math.min(2, f.t - R.t1)); R.t1 = f.t; const c0 = f.counters || {};
    const team = (slow && Array.isArray(slow.team)) ? slow.team : [];
    for (const p of team) { const o = this.slot(String(p.slot)); o.name = p.name || o.name; o.archetype = p.archetype || o.archetype; o.self = !!p.self; o.account = p.account || o.account; o.true_level = p.true_level ?? o.true_level; o.prestige = p.prestige ?? o.prestige; }
    // P lines are teammates only (QCL_collect.lua: `if p ~= me and alive`); your own row comes from the S / M lines
    const rows = (f.team || []).slice(); const me = team.find((p) => p.self);
    if (me && f.self && !rows.some((p) => String(p.slot) === String(me.slot))) rows.push({ slot: me.slot, hp: f.self.hp, hp_max: f.self.hp_max, tg: f.self.tg, tg_max: f.self.tg_max, state: f.self.state || '', coherent: null, x: f.me ? f.me.x : null, y: f.me ? f.me.y : null });
    for (const p of rows) {
      const o = this.slot(String(p.slot)); const st = p.state || '';
      if (st === 'DEAD') o.dead_s += dt; else o.alive_s += dt;
      if (st === 'DOWNED') o.downed_s += dt;
      if (DISABLED.has(st)) o.disabled_s += dt;
      if (st !== 'DEAD' && p.coherent === false && !o.self) o.out_of_coherency_s += dt;
      if (st !== o._state) {
        if (o._state != null && (st === 'DOWNED' || st === 'DEAD' || DISABLED.has(st))) (R.events = R.events || []).push({ t: Math.round(f.t - R.t0), slot: p.slot, kind: st });
        if (st === 'DOWNED' || st === 'DEAD') o._kAtDown = o.kills || 0;
        if (st === 'DOWNED') o.downs++;
        if (st === 'DEAD') o.deaths++;
        if (DISABLED.has(st)) o.disables[st] = (o.disables[st] || 0) + 1;
        o._state = st;
      }
      if (p.tg != null) { if (p.tg <= 0 && o._tg != null && o._tg > 0) o.toughness_breaks++; o._tg = p.tg; }
      if (p.hp != null && p.hp_max) { const pct = p.hp / p.hp_max * 100; if (o.min_hp_pct == null || pct < o.min_hp_pct) o.min_hp_pct = pct; }
      if (p.x != null && p.y != null) { if (o._x) { const d = Math.hypot(p.x - o._x[0], p.y - o._x[1]); if (d < 15) o.distance_m += d; } o._x = [p.x, p.y]; }
      const q = (f.slots || {})[p.slot] || {};
      if (typeof q.abl_charges === 'number') { if (o._abl != null && q.abl_charges < o._abl) o.ability_uses += o._abl - q.abl_charges; o._abl = q.abl_charges; }
      if (typeof q.blz_charges === 'number') { if (o._blz != null && q.blz_charges < o._blz) o.blitz_uses += o._blz - q.blz_charges; o._blz = q.blz_charges; }
      if (typeof q.warp_pct === 'number' && q.warp_pct > o.peak_peril) o.peak_peril = q.warp_pct;
      // attacks of this player and damage it took (Link C pd/ph/pc/pw/pk/pt:<slot>, cumulative)
      const cc = f.counters || {}; const s = p.slot;
      for (const [k, name] of [['pd', 'damage'], ['ph', 'hits'], ['pc', 'crits'], ['pw', 'weakspots'], ['pk', 'kills'], ['pt', 'damage_taken'],
        // as Information Overload: damage by attack type, boss damage, kills by enemy group, biggest hit; as DTLogs: blocks
        ['pdm', 'dmg_melee'], ['pdr', 'dmg_ranged'], ['pdx', 'dmg_other'], ['pdb', 'dmg_boss'], ['pkb', 'kills_boss'], ['pke', 'kills_elite'], ['pks', 'kills_special'], ['pkl', 'kills_lesser'],
        ['pbig', 'biggest_hit'], ['blk', 'blocks'], ['blkb', 'blocks_broken'], ['ptg', 'toughness_taken'], ['pdg', 'dodges'], ['pdo', 'dodge_rolls'], ['psl', 'slides'],
        // defense, as Power_DI: damage received by enemy group and attack type, blocks by enemy group
        ['ptb', 'taken_boss'], ['pte', 'taken_elite'], ['pts', 'taken_special'], ['ptl', 'taken_lesser'], ['ptm', 'taken_melee'], ['ptr', 'taken_ranged'], ['ptx', 'taken_other'],
        ['bkb', 'blocks_boss'], ['bke', 'blocks_elite'], ['bks', 'blocks_special'], ['bkl', 'blocks_lesser']]) if (typeof cc[`${k}:${s}`] === 'number') o[name] = cc[`${k}:${s}`];
      // kill streak between downs (Information Overload "kills without a down")
      if (o.kills != null && o.kills - (o._kAtDown || 0) > o.best_streak) o.best_streak = o.kills - (o._kAtDown || 0);
      // loadout as last seen (Q ability / blitz / weapons, in-game names when the Link sends them)
      if (q.abl_name || q.melee) o.loadout = { ability: q.abl_loc || q.abl_name || null, blitz: q.blz_loc || q.blz_name || null, melee: q.melee_loc || q.melee || null, ranged: q.ranged_loc || q.ranged || null };
      // friendly fire (Link C ff:<from>><to>, damage), as FriendlyFireNotify
      let ffo = 0, ffi = 0; for (const [k, v] of Object.entries(cc)) { const m = /^ff:(\d+)>(\d+)$/.exec(k); if (!m) continue; if (Number(m[1]) === s) ffo += v; if (Number(m[2]) === s) ffi += v; }
      o.ff_dealt = ffo; o.ff_taken = ffi;
    }
    // clutch (Information Overload): the only player standing while every other player is down, dead or disabled
    const bad = (st) => st === 'DOWNED' || st === 'DEAD' || DISABLED.has(st);
    // a team slot with no P row is a teammate without a living body (P lines are written only for alive players), so dead
    const st = {}; for (const p of team) st[String(p.slot)] = 'DEAD'; for (const p of rows) st[String(p.slot)] = p.state || '';
    const slots = Object.keys(st);
    if (slots.length >= 2) for (const k of slots) { const o = this.slot(k); const alone = !bad(st[k]) && slots.every((x) => x === k || bad(st[x]));
      if (alone) { o.clutch_s += dt; if (!o._clutch) o.clutches++; } o._clutch = alone; }
    // what downed or killed a player (Link E state events carry the last minion that hit them, within 3 s)
    R._eseq = R._eseq || new Set(); R.causes = R.causes || [];
    for (const e of f.events || []) if (e.kind === 'state' && (e.b === 'DOWNED' || e.b === 'DEAD') && !R._eseq.has(e.eseq)) { R._eseq.add(e.eseq); R.causes.push({ t: Math.round(f.t - R.t0), slot: e.a, state: e.b, cause: e.c || 'unknown' }); }
    // joins, leaves and bot takeovers (Information Overload departures), from the slow team list
    R._roster = R._roster || {}; R.roster_events = R.roster_events || [];
    { const now = {}; for (const p of team) now[String(p.slot)] = `${p.name || ''}${p.bot ? ' [bot]' : ''}`;
      for (const k of new Set([...Object.keys(R._roster), ...Object.keys(now)])) { const a = R._roster[k], b = now[k];
        if (team.length && a !== b && (a != null || R.t1 - R.t0 > 5)) R.roster_events.push({ t: Math.round(f.t - R.t0), slot: k, from: a || null, to: b || null }); }
      if (team.length) R._roster = now; }
    if (slow && slow.mission && slow.mission.outcome) R.outcome = slow.mission.outcome;
    if (slow && slow.mission && slow.mission.private != null) R.private = !!slow.mission.private;
    // notable kills (E kill) and frame hitches
    R.kills = R.kills || [];
    for (const e of f.events || []) if (e.kind === 'kill' && !R._eseq.has(e.eseq)) { R._eseq.add(e.eseq); if (R.kills.length < 2000) R.kills.push({ t: Math.round(f.t - R.t0), slot: e.a, breed: e.b, group: e.c }); }
    if (typeof c0.hitch === 'number') R.hitches = c0.hitch;
    // buff uptime, you only (F lines are the local player's buffs, as the uptime mod): seconds each buff was active
    const U = (R.uptime = R.uptime || {});
    for (const b of f.buffs || []) { const k = b.loc || b.name; const e = (U[k] = U[k] || { s: 0, max_stacks: 0, timed: b.left != null }); e.s += dt; if ((b.stacks || 0) > e.max_stacks) e.max_stacks = b.stacks; }
    const c = f.counters || {};
    R.self = { damage: c.dmg ?? null, hits: c.hits ?? null, crits: c.crits ?? null, weakspots: c.weak ?? null, kills: c.kills ?? null,
      shots: c.acc_shots ?? null, shots_hit: c.acc_hits ?? null, shots_weakspot: c.acc_weak ?? null };
    if (slow && slow.scoreboard && typeof slow.scoreboard === 'object') R.scoreboard = slow.scoreboard;
    if (slow && slow.global_stats) { R.global_stats_end = slow.global_stats; if (!R.global_stats_start) R.global_stats_start = slow.global_stats; }
    if (R.lastSample == null || f.t - R.lastSample >= SAMPLE_S) {
      R.lastSample = f.t;
      // p: [slot, health %, toughness %, state, damage dealt, kills, damage taken] (cumulative counters);
      // m: enemies alive by group; dps: your 5 s dps; tension / peril / cr (charts tab)
      const cc = f.counters || {}; const n = (v && v.counts) || {};
      R.timeline.push({ t: Math.round(f.t - R.t0), p: rows.map((p) => [p.slot, p.hp_max ? Math.round(p.hp / p.hp_max * 100) : null, p.tg_max ? Math.round(p.tg / p.tg_max * 100) : null, p.state || '',
        cc[`pd:${p.slot}`] ?? null, cc[`pk:${p.slot}`] ?? null, cc[`pt:${p.slot}`] ?? null, cc[`ptg:${p.slot}`] ?? null, cc[`pdg:${p.slot}`] ?? null, cc[`pdo:${p.slot}`] ?? null]),
        m: v ? { horde: n.horde || 0, roamer: n.roamer || 0, elite: (n.elite || 0) + (n.ogryn || 0), special: (n.special || 0) + (n.armored || 0), boss: (n.monster || 0) + (n.captain || 0) } : null,
        dps: v && v.dps ? Math.round(v.dps.cur5 || 0) : null, tension: f.dir && f.dir.tension != null ? f.dir.tension : null,
        peril: f.self && typeof f.self.warp_pct === 'number' ? f.self.warp_pct : null, cr: v && v.crTotal != null ? Math.round(v.crTotal) : null,
        fps: f.self && typeof f.self.fps === 'number' ? f.self.fps : null, worst_ms: f.self && typeof f.self.frame_worst_ms === 'number' ? f.self.frame_worst_ms : null,
        cpu: v && v.proc ? v.proc.cpu_pct : null, ram_mb: v && v.proc ? v.proc.ws_mb : null });
    }
  }

  finish() {
    const R = this.cur; this.cur = null;
    if (!R || R.t1 - R.t0 < 30) return null; // under 30 s: not a mission worth a report
    R.duration_s = Math.round(R.t1 - R.t0); R.ended_at = new Date().toISOString();
    if (R.uptime) for (const e of Object.values(R.uptime)) { e.pct = Math.round(e.s / Math.max(1, R.t1 - R.t0) * 1000) / 10; e.s = Math.round(e.s); }
    for (const o of Object.values(R.players)) { for (const k of ['_state', '_tg', '_x', '_abl', '_blz', '_clutch', '_kAtDown']) delete o[k]; o.clutch_s = Math.round(o.clutch_s); for (const k of ['alive_s', 'downed_s', 'disabled_s', 'dead_s', 'out_of_coherency_s', 'distance_m']) o[k] = Math.round(o[k]); if (o.min_hp_pct != null) o.min_hp_pct = Math.round(o.min_hp_pct); }
    delete R.lastSample; delete R.t0; delete R.t1; delete R._eseq; delete R._roster;
    if (this.dir) {
      try {
        fs.mkdirSync(this.dir, { recursive: true });
        const file = path.join(this.dir, `${R.ended_at.replace(/[:.]/g, '-')}_${R.mission}.json`);
        fs.writeFileSync(file, JSON.stringify(R)); this.lastSaved = file;
      } catch (e) { /* keep the report in memory only */ }
    }
    this.last = R;
    return R;
  }

  list() {
    if (!this.dir) return [];
    try { return fs.readdirSync(this.dir).filter((n) => n.endsWith('.json')).sort().reverse().slice(0, 200); } catch (e) { return []; }
  }

  // compact per-mission rows for the History tab (newest 200), cached by file name
  summaries() {
    this._sum = this._sum || {};
    const out = [];
    for (const name of this.list()) {
      let r = this._sum[name];
      if (!r) {
        const R = this.read(name); if (!R) continue;
        const P = Object.values(R.players || {}); const me = P.find((o) => o.self) || {}; const S = R.self || {};
        r = this._sum[name] = { name, mission: R.mission, ended_at: R.ended_at, duration_s: R.duration_s || 0, havoc: R.havoc_rank || null, replay: !!R.replay,
          my_damage: me.damage ?? S.damage ?? null, my_kills: me.kills ?? S.kills ?? null, my_taken: me.damage_taken ?? null,
          shots: S.shots ?? null, shots_hit: S.shots_hit ?? null, shots_weak: S.shots_weakspot ?? null,
          team_damage: P.reduce((a, o) => a + (o.damage || 0), 0), downs: P.reduce((a, o) => a + (o.downs || 0), 0), deaths: P.reduce((a, o) => a + (o.deaths || 0), 0),
          my_downs: me.downs || 0, my_deaths: me.deaths || 0, players: P.length, outcome: R.outcome || null, my_archetype: me.archetype || null,
          my_biggest: me.biggest_hit ?? null, my_blocks: me.blocks ?? null, my_clutches: me.clutches || 0, my_dodges: me.dodges ?? null, my_dodge_rolls: me.dodge_rolls ?? null, my_tg_taken: me.toughness_taken ?? null,
          causes: (R.causes || []).map((c) => ({ cause: c.cause, state: c.state, me: me.slot != null && String(c.slot) === String(me.slot) })) };
      }
      out.push(r);
    }
    return out;
  }

  read(name) {
    if (!this.dir || !/^[\w.-]+\.json$/.test(String(name))) return null;
    try { return JSON.parse(fs.readFileSync(path.join(this.dir, name), 'utf8')); } catch (e) { return null; }
  }
}

module.exports = { ReportRecorder };
