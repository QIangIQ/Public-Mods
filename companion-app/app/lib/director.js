// AI director reference model (Darktide 1.13.4, Aussiemon source commit e46b892, read 2026-11-24).
// Every table below is copied from the cited source line. Indexing follows DifficultyManager
// get_table_entry_by_challenge / _by_resistance: t[min(#t, value)] (difficulty_manager.lua:56-66).
// Host (pacing runs on the server) sends the game's live numbers in D lines; this module gives the
// template values every peer can compute, and the live client-side estimates, labelled as such.
'use strict';

const at = (t, v) => t[Math.min(t.length, Math.max(1, Math.floor(v || 1))) - 1];

// default_pacing_template.lua:20-30, 187-194; havoc_pacing_template.lua:10-33
const CR_STEP = [1, 1.25, 1.5, 1.75, 2];
const CR_BASE = { default: { specials: 40, hordes: 30, trickle_hordes: 20, roamers: 90, terror_events: 100 },
  havoc: { specials: 80, hordes: 90, trickle_hordes: 20, roamers: 90, terror_events: 100 } };
const MAX_TENSION = [100, 120, 135, 150, 175]; // default_pacing_template.lua:187 (_multiplier_step(100))
// pacing_manager.lua:589-620, by challenge then alive non-hogtied players 1..4; skipped with mutator_auric_tension_modifier (:645-661)
const MAX_OUT_TENSION = [[1, 1, 1, 0], [1, 1, 1, 0], [1, 1, 1, 0], [1, 1, 0, 0], [0, 0, 0, 0]];
// default_pacing_template.lua:90-178 (ramp_modifiers at 100 %)
const RAMP_MAX = [{ hordes: 1.25, specials: 2 }, { hordes: 1.25, specials: 2, terror_events: 1.25 },
  { hordes: 1.5, specials: 2.5, terror_events: 1.5, trickle_hordes: 1.5 }, { hordes: 1.5, specials: 2.5, terror_events: 1.75, trickle_hordes: 1.5 },
  { hordes: 2, specials: 3, terror_events: 2, trickle_hordes: 2 }];
// default/havoc_specials_pacing_template.lua:33,85,150,216,308,400 (max_alive_specials by resistance, same in both)
const SPECIALS_MAX = [3, 4, 5, 6, 8, 10];
// special_pacing_template_settings.lua:101-132 (default) and :219-250 (havoc); [challenge][non-disabled players 1..4]
const DISABLERS = { default: [[0, 0, 1, 1], [0, 1, 1, 2], [0, 1, 2, 3], [1, 2, 3, 3], [1, 2, 3, 4]],
  havoc: [[0, 0, 1, 1], [0, 1, 1, 2], [2, 2, 3, 3], [3, 3, 3, 3], [4, 4, 4, 4]] };
// default_horde_pacing_template.lua:244,302,541,817,1176,1655; havoc_horde_pacing_template.lua:244,302,541,817,1176 (5 blocks)
const HORDE_MAX_ACTIVE = { default: [70, 70, 85, 90, 95, 110], havoc: [70, 70, 85, 90, 95] };
// mutator_horde_pacing_template.lua:216-222 (havoc_01), 629-635 (havoc_02); applied by
// mutator_havoc_override_horde_pacing_01/_02 (havoc_circumstance_template.lua:190-231, mutator_horde_pacing_overrides.lua:8-21)
const HORDE_OVERRIDE = { mutator_havoc_override_horde_pacing_01: { max: 90, waves_s: 10, timer: [140, 240], time_based: true },
  mutator_havoc_override_horde_pacing_02: { max: 110, waves_s: 7, timer: [100, 200], time_based: true } };
const HORDE_STILL_S = [60, 60, 60, 15, 10]; // horde_pacing.lua:71-77 (second definition wins), used at :113 by resistance
const TERROR_POINT_SCALE = [1, 1.25, 1.5, 2, 2.5]; // minion_difficulty_settings.lua:1017-1023, by resistance
const TERROR_DELAY_SCALE = [1, 1, 0.9, 0.75, 0.5]; // minion_difficulty_settings.lua:1024-1030, by resistance
const HARD_ALLOCATED = 145; // pacing_manager.lua:474
const TERROR_AGGRO_STALL = 100; // terror_event_nodes.lua:298 (MAX_TERROR_EVENT_THRESHOLD)
const TERROR_MAX_POINTS = 60; // terror_event_nodes.lua:299
const TRICKLE_TOTAL = 200; // terror_event_manager.lua:399 (DEFAULT_TOTAL_MINIONS_ALLOWED)
// player_unit_status.lua:23-33 REQUIRES_HELP; Link P state names (QCL_collect.lua disabled_state). VORTEX is not in REQUIRES_HELP.
const NEEDS_HELP = new Set(['HOGTIED', 'DOWNED', 'LEDGE', 'NETTED', 'POUNCED', 'GRABBED', 'CONSUMED']);

// modifier values: the Link sends them from the game's own havoc_settings (QCL_slow.lua); when a source has only
// name + level (e.g. a replay header), the same table from havoc_settings.lua modifier_templates is used
// (havoc_modifiers.json, built by tools/build_havoc_modifiers.py)
const HAVOC_MODS = (() => { try { return require('./havoc_modifiers.json'); } catch (e) { return {}; } })();
function havocValue(mods, key) {
  let v = null;
  for (const m of mods || []) {
    const vals = m && (m.values || (HAVOC_MODS[m.name] && m.level ? HAVOC_MODS[m.name][m.level - 1] : null));
    if (vals && typeof vals[key] === 'number') v = (v || 0) + vals[key];
  }
  return v;
}

// d: fast-file D lines; slow: slow JSON; units: parsed U lines (with tags, cr); team: P lines
function director(d, slow, units, team) {
  d = d || {}; const mission = (slow && slow.mission) || {}; const muts = new Set(Array.isArray(mission.mutators) ? mission.mutators : []);
  const host = d.host === 1;
  const havoc = !!mission.havoc_rank;
  const c = typeof d.challenge === 'number' ? d.challenge : (mission.havoc_challenge || 5);
  const r = typeof d.resistance === 'number' ? d.resistance : (mission.havoc_resistance || c) + (muts.has('mutator_add_resistance') ? 1 : 0); // modify_resistance +1 (mutator_modify_pacing_templates.lua:250-254)
  const kind = havoc ? 'havoc' : 'default';
  const mods = Array.isArray(mission.havoc_modifiers) ? mission.havoc_modifiers : [];
  const auricTension = muts.has('mutator_auric_tension_modifier');
  const allowAll = muts.has('mutator_always_allow_all_spawn_types');
  const ov = HORDE_OVERRIDE[[...muts].find((m) => HORDE_OVERRIDE[m])] || null;

  // live counts every peer sees (Link U lines and P lines)
  let crAll = 0, specials = 0, disablers = 0; const alive = units ? units.length : 0;
  for (const u of units || []) { crAll += u.cr || 0; const t = new Set(u.tags || []); if (t.has('special')) specials++; if (t.has('disabler')) disablers++; }
  const players = (team || []).filter((p) => p.state !== 'DEAD');
  const nonDisabled = Math.min(4, players.filter((p) => !NEEDS_HELP.has(p.state)).length);
  const aliveForTension = Math.min(4, players.filter((p) => p.state !== 'HOGTIED').length);

  const cr = host && typeof d.cr_total === 'number' ? d.cr_total : crAll;
  const step = at(CR_STEP, c);
  const gates = ['specials', 'hordes', 'trickle_hordes', 'roamers', 'terror_events', 'monsters'].map((t) => {
    const tmpl = CR_BASE[kind][t] != null ? CR_BASE[kind][t] * step : null;
    const thr = host && typeof d['thr_' + t] === 'number' ? d['thr_' + t] : tmpl;
    return { type: t, thr, cr, fill: thr ? cr / thr : null, gate: host ? (d['gate_' + t] || '-') : null,
      ramp: host ? d['ramp_' + t] ?? null : null, rampMax: at(RAMP_MAX, c)[t] ?? null };
  });

  const bonus = havocValue(mods, 'add_max_alive_specials') || 0;
  const specialsCap = host && typeof d.specials_max === 'number' ? d.specials_max : Math.ceil(at(SPECIALS_MAX, r) + bonus);
  const disTable = at(DISABLERS[kind], c);
  const disCap = nonDisabled > 0 ? disTable[nonDisabled - 1] : 0;
  const hordeCap = host && typeof d.horde_max_active === 'number' ? d.horde_max_active : (ov ? ov.max : at(HORDE_MAX_ACTIVE[kind], r));
  const spawned = host && typeof d.spawned_minions === 'number' ? d.spawned_minions : alive;
  const aggro = host && typeof d.aggroed === 'number' ? d.aggroed : alive;

  const rows = [
    { key: 'hard', label: 'allocated (145)', cur: host && typeof d.allocated === 'number' ? d.allocated : alive, cap: HARD_ALLOCATED, exact: host && typeof d.allocated === 'number', note: 'all spawn types except terror events stop (pacing_manager.lua:474)' },
    { key: 'horde_minions', label: 'horde minion cap', cur: spawned, cap: hordeCap, exact: host && typeof d.spawned_minions === 'number', note: 'no new horde allowance at or above (horde_pacing.lua:84-85)' },
    { key: 'specials', label: 'specials slots', cur: host && typeof d.specials_alive === 'number' ? d.specials_alive : specials, cap: specialsCap, exact: host && typeof d.specials_alive === 'number', note: bonus ? `max ${at(SPECIALS_MAX, r)} + Havoc ${bonus}` : `max_alive_specials r${Math.min(6, r)}` },
    { key: 'disablers', label: 'disablers', cur: disablers, cap: disCap, exact: false, note: `${nonDisabled} non-disabled players; extra disabler slots become scramblers (specials_pacing.lua:1051-1060)` },
    { key: 'terror_aggro', label: 'terror spawn stall', cur: aggro, cap: TERROR_AGGRO_STALL, exact: host && typeof d.aggroed === 'number', note: 'spawn_by_points waits at 100 aggroed (terror_event_nodes.lua:298-319)' },
    { key: 'trickle_total', label: 'terror trickle cap', cur: spawned, cap: TRICKLE_TOTAL, exact: host && typeof d.spawned_minions === 'number', note: 'trickles pause 10 s at 200 (terror_event_manager.lua:399-441)' },
  ].map((x) => Object.assign(x, { fill: x.cap ? x.cur / x.cap : (x.cur > 0 ? 1 : 0) }));

  const maxT = host && typeof d.max_tension === 'number' ? d.max_tension : at(MAX_TENSION, c);
  const deathMaxes = !auricTension && aliveForTension > 0 && !!at(MAX_OUT_TENSION, c)[aliveForTension - 1];
  const stillS = at(HORDE_STILL_S, r);
  // clients: furthest_travel_distance stays 0 (nav_spawn_points are server-only), so the stall timer is host only
  const sinceFwd = host && typeof d.fwd_stall_s === 'number' ? d.fwd_stall_s : null;

  return {
    host, havoc, c, r, kind, cr, crExact: host && typeof d.cr_total === 'number', gates, rows,
    tension: host ? d.tension ?? null : null, maxTension: maxT, tensionMod: auricTension ? 0.5 : 1, deathMaxes, aliveForTension,
    state: host ? d.pacing_state || null : null, stateS: host ? d.pacing_state_s ?? null : null,
    allowAll, horde: { override: ov, timeBased: host && typeof d.horde_time_based === 'number' ? d.horde_time_based === 1 : (ov ? true : kind === 'default' && r >= 6), // default r6 block travel_distance_spawning false (default_horde_pacing_template.lua:1659); havoc block 5 true (havoc_horde_pacing_template.lua:1180)
      timer: host ? d.horde_timer ?? null : null, nextAt: host ? d.horde_next_at ?? null : null, wave: host ? d.horde_wave ?? null : null,
      triggered: host ? d.horde_triggered ?? null : null, reqM: host ? d.horde_req_m ?? null : null, stillS, sinceFwd,
      rate: (havocValue(mods, 'horde_spawn_rate_modifier') || 0) },
    specialsNext: host ? d.specials_next ?? null : null, rampWait: host ? d.ramp_wait === 1 : null,
    terror: { pointScale: at(TERROR_POINT_SCALE, r), delayScale: at(TERROR_DELAY_SCALE, r), pointMod: havocValue(mods, 'terror_event_point_modifier') || 0,
      maxPoints: TERROR_MAX_POINTS * (muts.has('mutator_havoc_more_points_allowed_terror_event') ? 1.5 : 1) },
    mutators: [...muts], modifiers: mods, circumstance: mission.circumstance || null,
  };
}

module.exports = { director, NEEDS_HELP, at };
