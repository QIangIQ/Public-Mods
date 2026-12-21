// Demo frame for screenshots (QIQ_FIXTURE): units placed on the real dm_forge navmesh near the
// main path. Values are demo values; the app labels the run "FIXTURE DATA".
'use strict';
const fs = require('fs');
const path = require('path');
const { loadMap } = require('../lib/mapsrc');
const m = loadMap('dm_forge', { mapViewerDir: process.env.QIQ_MAPVIEWER || null });
const pts = m.path.flat(); const me = pts[Math.floor(pts.length * 0.4)];
const near = [];
for (let i = 0; i < m.tris.length; i += 9) {
  const x = (m.tris[i] + m.tris[i + 3] + m.tris[i + 6]) / 3, y = (m.tris[i + 1] + m.tris[i + 4] + m.tris[i + 7]) / 3, z = m.tris[i + 2];
  const d = Math.hypot(x - me[0], y - me[1]); if (d > 4 && d < 60 && Math.abs(z - me[2]) < 3) near.push([x, y, z]);
}
let r = 11; const R = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
const at = () => near[Math.floor(R() * near.length)];
const B = ['chaos_poxwalker:horde+minion:0.4:Poxwalker', 'renegade_melee:roamer+minion:1:Scab Bruiser', 'renegade_rifleman:roamer+minion:1:Scab Shooter', 'renegade_executor:elite+minion:4:Scab Mauler', 'renegade_gunner:elite+minion:4:Scab Gunner', 'chaos_ogryn_executor:elite+ogryn+minion:8:Crusher', 'renegade_netgunner:special+minion:3:Scab Trapper', 'chaos_hound:special+minion:3:Pox Hound', 'chaos_poxwalker_bomber:special+minion:3:Poxburster', 'renegade_flamer:special+minion:3:Scab Flamer', 'chaos_daemonhost:monster+witch+minion:20:Daemonhost', 'renegade_captain:captain+minion:20:Scab Captain'];
const plan = [[0, 34], [1, 9], [2, 4], [3, 3], [4, 4], [5, 2], [6, 1], [7, 2], [8, 1], [9, 1], [10, 1], [11, 1]];
const L = ['H,18442,1062.3,mission,0,0.41', 'B,' + B.join(','), `M,${me[0].toFixed(2)},${me[1].toFixed(2)},${me[2].toFixed(2)},312`];
const tm = [[2, 'Mira', 90, 150, 200, 200, '', 1], [3, 'Grox', 600, 700, 32, 300, '', 0], [4, 'Sef', 54, 150, 0, 150, 'NETTED', 0]];
for (const t of tm) { const p = at(); L.push(`P,${t[0]},${p[0].toFixed(2)},${p[1].toFixed(2)},${p[2].toFixed(2)},300,${t[2]},${t[3]},${t[4]},${t[5]},${t[6]},${t[7]}`); }
L.push('Q,1,abl_charges,1', 'Q,1,abl_max,1', 'Q,1,abl_missing,0', 'Q,1,blz_charges,3', 'Q,1,blz_max,4', 'Q,2,abl_charges,0', 'Q,2,abl_max,1', 'Q,2,abl_missing,14.2', 'Q,2,abl_pct,0.47', 'Q,2,blz_charges,1', 'Q,2,blz_max,1', 'Q,2,ammo,71', 'Q,2,ammo_max,180', 'Q,3,abl_charges,1', 'Q,3,abl_max,1', 'Q,3,abl_missing,0', 'Q,3,abl_name,ogryn_taunt_shout', 'Q,3,ammo,8', 'Q,3,ammo_max,24', 'Q,4,abl_charges,0', 'Q,4,abl_max,1', 'Q,4,abl_missing,22', 'Q,4,abl_pct,0.73', 'Q,4,abl_paused,1', 'Q,4,warp_pct,64', 'Q,1,coh_r,8', 'Q,1,wounds,2', 'Q,1,wounds_max,3', 'Q,1,corrupt,40', 'Q,2,wounds,1', 'Q,2,wounds_max,2', 'Q,2,corrupt,25', 'Q,3,wounds,3', 'Q,3,wounds_max,3', 'Q,3,corrupt,0', 'Q,4,wounds,1', 'Q,4,wounds_max,2', 'Q,4,corrupt,60', 'Q,2,coh_r,12', 'Q,3,coh_r,12', 'Q,4,coh_r,14');
let id = 90;
for (const [b, n] of plan) for (let i = 0; i < n; i++) { const p = at(); L.push(`U,${id++},${b},${p[0].toFixed(1)},${p[1].toFixed(1)},${p[2].toFixed(1)},${b >= 3 ? (0.4 + R() * 0.6).toFixed(2) : ''}`); }
{ const p = at(); L.push(`A,dome,4,${p[0].toFixed(1)},${p[1].toFixed(1)},${p[2].toFixed(1)},0,17.6`); }
L.push('S,hp,246', 'S,hp_max,300', 'S,tg,120', 'S,tg_max,200', 'S,warp_pct,0', 'S,stamina_frac,0.8', 'S,dodges,2', 'S,dodge_cd_left,0.5', 'S,is_dodging,0', 'S,sliding,0', 'S,slide_was_cd,0', 'S,dodge_dr_start,2', 'S,dodge_dr_limit,2', 'S,dodge_dr_dist,0.5', 'S,vel_x,3.1', 'S,vel_y,3.6', 'S,vel_z,0', 'S,crit_chance,0.18', 'S,prd_state,3', 'S,range_m,23.7', 'S,ovf_generated,842', 'S,ovf_overflowed,196', 'S,abl_charges,1', 'S,abl_max,1', 'S,blz_charges,3', 'S,blz_max,4', 'S,ammo_clip,0', 'S,ammo_res,0', 'S,ping,38', 'S,heap_mb,611');
L.push('T,melee_damage,0.45', 'T,damage_vs_elites,0.2', 'T,critical_strike_chance,0.13', 'T,attack_speed,0.1', 'T,toughness_damage_taken_multiplier,0.75', 'T,extra_consecutive_dodges,0');
L.push('Q,1,abl_name,zealot_invisibility', 'Q,1,blz_name,zealot_throwing_knives', 'Q,1,melee,combatsword_p2_m1', 'Q,1,ranged,bolter_p1_m1', 'Q,2,abl_name,veteran_combat_ability_shout', 'Q,2,blz_name,veteran_krak_grenade', 'Q,2,melee,combatknife_p1_m1', 'Q,2,ranged,lasgun_p2_m2', 'Q,3,blz_name,ogryn_grenade_box', 'Q,3,melee,ogryn_powermaul_p1_m1', 'Q,3,ranged,ogryn_heavystubber_p1_m1', 'Q,4,abl_name,psyker_force_field_dome', 'Q,4,blz_name,psyker_smite', 'Q,4,melee,forcesword_p1_m1', 'Q,4,ranged,forcestaff_p1_m1');
L.push('F,zealot_fury_stacks,5,5.2,Fury', 'F,blazing_spirit,1,3.0,Blazing Spirit', 'F,martyrdom,4,,Martyrdom', 'F,syringe_speed_boost,1,0.8,Celerity Stimm', 'F,inexorable_judgement,1,9.1,Inexorable Judgement');
L.push('C,dmg,188402', 'C,hits,1210', 'C,down:2,1', 'C,down:3,1', 'C,down:4,1', 'C,death:0,312', 'C,removed:0,4', 'C,spawn:0,346', 'C,death:6,9', 'C,spawn:6,10');
L.push('D,path_lead_m,412.3', 'D,path_pct,0.41', 'D,fwd_stall_s,3.2', 'D,back_stall_s,11.8', 'D,pacing_state,sustain_peak', 'D,pacing_state_s,14.1', 'D,tension,37.5', 'D,mission_progress_m,410', 'Q,1,path_d,401.2', 'Q,2,path_d,398.4', 'Q,3,path_d,371.0', 'Q,4,path_d,404.9');
{ const a = at(), b = at(), c = at(), d = at(); L.push('D,challenge,5', 'D,resistance,6', 'D,cr_total,141.6', 'D,aggroed,38', 'D,allocated,96', 'D,max_tension,175', 'D,combat_state,high', 'D,decaying,0', 'D,thr_specials,160', 'D,thr_hordes,180', 'D,thr_trickle_hordes,40', 'D,thr_roamers,180', 'D,thr_terror_events,200', 'D,gate_specials,ok', 'D,gate_hordes,ok', 'D,gate_trickle_hordes,disabled_by_challenge_rating', 'D,gate_roamers,ok', 'D,gate_terror_events,ok', 'D,gate_monsters,ok', 'D,ramp_specials,2.4', 'D,ramp_hordes,1.6', 'D,ramp_trickle_hordes,1.6', 'D,ramp_terror_events,1.6');
L.push('D,host,1', 'D,monsters_allowed,1', 'D,twins_mutator,1', `G,monsters,chaos_spawn,520,${a[0].toFixed(1)},${a[1].toFixed(1)},${a[2].toFixed(1)},7`, `G,captains,renegade_captain,455,${b[0].toFixed(1)},${b[1].toFixed(1)},${b[2].toFixed(1)},5`, 'G,patrol,,300,,,,2,320', `W,2,610,${c[0].toFixed(1)},${c[1].toFixed(1)},${c[2].toFixed(1)}`, `W,1,380,${d[0].toFixed(1)},${d[1].toFixed(1)},${d[2].toFixed(1)}`, 'W,1,200,0,0,0', 'W,3,820,0,0,0', 'W,3,900,0,0,0'); }
L.push('D,path_total_m,1006.4', 'R,120', 'R,330', 'R,480', 'R,760', 'R,930');
L.push('K,60.2,-31.0,-12.9,3,4,455.0', 'K,-20.5,110.3,8.7,0,4,190.0', 'K,140.0,-150.0,-30.0,4,4,690.0');
L.push('O,objective_decode_servers,decode,2,3,0.62,0.54,0,2,3,,default', 'O,objective_side_grimoire,side,1,1,0,0,0,1,2,,default', 'O,objective_hold_zone,timed,1,1,0.35,0.35,0,,,41.5,default');
L.push('S,tg_vmax,170', 'Q,2,tg_vmax,170'); // gold toughness sample: self 200/170 -> +30 gold
L.push('D,horde_timer,62.4', 'D,horde_next_at,140', 'Z,far_vector_horde,120,2,0,chaos_poxwalker:22-26+renegade_melee:4-6', 'X,1,renegade_netgunner,0,21.5,15.5,0,0', 'X,2,chaos_hound,0,48.2,,0,0', 'X,3,renegade_flamer,1,0,,0,0', 'X,4,chaos_poxwalker_bomber,0,9.1,3.1,0,0');
L.push('V,event_dm_forge_furnace_holdout,5,22,delay,7.2,spawn_by_points,7.2,7.2,61.8,', 'Y,18.4,2,4');
L.push('E,44,1062.0,spawn,renegade_gunner,201', 'E,43,1061.5,death,chaos_hound,147', 'E,42,1061.0,spawn,chaos_hound,200', 'E,41,1061.9,warn,Net,', 'E,40,1060.0,spawn,renegade_netgunner,22 m', 'E,39,1058.2,state,Mira,DOWNED', 'E,38,1059.6,state,Mira,ok');
const dir = path.join(__dirname, '..', 'renderer', 'fixtures'); fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'fast.txt'), L.join('\n'));
// second frame: Grox (slot 3) uses the taunt, so the app draws the 12 m area
fs.writeFileSync(path.join(dir, 'fast_b.txt'), L.join('\n').replace('Q,3,abl_charges,1', 'Q,3,abl_charges,0').replace('Q,3,abl_missing,0', 'Q,3,abl_missing,49').replace('H,18442,1062.3', 'H,18443,1064.3').replace('D,horde_timer,62.4', 'D,horde_timer,65.4').replace('X,1,renegade_netgunner,0,21.5,15.5', 'X,1,renegade_netgunner,0,19.5,13.5').replace('X,4,chaos_poxwalker_bomber,0,9.1,3.1', 'X,4,chaos_poxwalker_bomber,0,7.1,1.1'));
fs.writeFileSync(path.join(dir, 'slow.json'), JSON.stringify({ v: 1, link: '0.1.0', screen: 'mission', mission: { id: 'dm_forge', name: 'Forge', havoc_rank: 30, faction: 'renegade', circumstance: 'default' },
  team: [{ slot: 1, name: 'QIangIQ', archetype: 'zealot', level: 30, self: true }, { slot: 2, name: 'Mira', archetype: 'veteran', level: 30 }, { slot: 3, name: 'Grox', archetype: 'ogryn', level: 30 }, { slot: 4, name: 'Sef', archetype: 'psyker', level: 30 }],
  party: { members: [] }, lobby: { available: false },
  scoreboard: { total_kills: { 1: 412, 2: 288, 3: 95, 4: 131 }, _total_damage: { 1: 188402, 2: 141090, 3: 97551, 4: 76334 }, specials_killed: { 1: 14, 2: 19, 3: 2, 4: 6 }, elites_killed: { 1: 38, 2: 22, 3: 31, 4: 9 }, enemies_aggroed: { 1: 61, 2: 12, 3: 140, 4: 8 }, critical_hits: { 1: 210, 2: 98, 3: 12, 4: 40 }, headshots: { 1: 3, 2: 160, 3: 11, 4: 70 }, damage_taken: { 1: 940, 2: 1210, 3: 2400, 4: 860 }, downs: { 2: 1, 3: 1, 4: 1 }, revives_and_rescues: { 1: 2, 3: 1 } } }));
fs.writeFileSync(path.join(dir, 'path.json'), JSON.stringify({ mission: 'dm_forge', segments: m.path.map((seg) => seg.flat().map((x) => +x.toFixed(1))) }));
console.log('units', id - 90, 'lines', L.length);
