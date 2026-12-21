'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { parseFast } = require('../lib/wire');
const { ReportRecorder } = require('../lib/report');

const slow = { mission: { id: 'cm_raid', havoc_rank: 40 }, team: [{ slot: 1, name: 'Me', archetype: 'zealot', self: true }, { slot: 2, name: 'Mira', archetype: 'veteran' }] };
const fr = (t, screen, lines) => parseFast([`H,${t},${t},${screen},0,0.3`, 'B,chaos_poxwalker:horde+minion', ...lines].join('\n'));

test('report: states, downs, breaks, ability uses, per-player attacks, uptime; saved at mission end', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qiqrep-'));
  const R = new ReportRecorder(dir);
  for (let t = 0; t <= 60; t++) {
    const down = t >= 20 && t < 30;
    R.ingest(fr(t, 'mission', [
      `P,1,${t},0,0,0,100,100,${t === 10 ? 0 : 50},100,WALKING,1`,
      `P,2,0,0,0,0,${down ? 10 : 80},100,40,100,${down ? 'DOWNED' : 'WALKING'},${t < 40 ? 1 : 0}`,
      `Q,2,abl_charges,${t < 15 ? 1 : 0}`,
      `C,pd:2,${t * 10}`, `C,pk:2,${Math.floor(t / 10)}`, `C,pt:1,${t}`,
      ...(t < 30 ? ['F,zealot_fury,3,,Fury'] : []),
    ]), slow);
  }
  R.ingest(fr(61, 'hub', []), slow);
  const files = fs.readdirSync(dir); assert.equal(files.length, 1);
  const rep = JSON.parse(fs.readFileSync(path.join(dir, files[0]), 'utf8'));
  const me = rep.players['1'], mira = rep.players['2'];
  assert.equal(me.toughness_breaks, 1); assert.equal(me.distance_m, 60); assert.equal(me.damage_taken, 60);
  assert.equal(mira.downs, 1); assert.equal(mira.downed_s, 10); assert.equal(mira.ability_uses, 1);
  assert.equal(mira.damage, 600); assert.equal(mira.kills, 6); assert.equal(mira.out_of_coherency_s, 21); assert.equal(mira.min_hp_pct, 10);
  assert.equal(rep.uptime.Fury.s, 29); assert.equal(rep.uptime.Fury.max_stacks, 3);
  assert.equal(rep.mission, 'cm_raid'); assert.equal(rep.duration_s, 60);
});

test('report: friendly fire, account, true level, account stats start/end', () => {
  const R = new ReportRecorder(null);
  const s2 = (gs) => ({ mission: { id: 'm' }, global_stats: gs, team: [{ slot: 1, name: 'Me', self: true, account: 'Acc1', true_level: 412, prestige: 5 }, { slot: 2, name: 'Mira' }] });
  for (let t = 0; t <= 40; t++) R.ingest(fr(t, 'mission', ['P,1,0,0,0,0,100,100,50,100,WALKING,1', 'P,2,0,0,0,0,100,100,50,100,WALKING,1', `C,ff:1>2,${t}`, 'C,ff:2>1,5']), s2({ total_kills: 100 + t }));
  const rep = R.finish();
  assert.equal(rep.players['1'].ff_dealt, 40); assert.equal(rep.players['1'].ff_taken, 5);
  assert.equal(rep.players['2'].ff_dealt, 5); assert.equal(rep.players['2'].ff_taken, 40);
  assert.equal(rep.players['1'].account, 'Acc1'); assert.equal(rep.players['1'].true_level, 412); assert.equal(rep.players['1'].prestige, 5);
  assert.equal(rep.global_stats_start.total_kills, 100); assert.equal(rep.global_stats_end.total_kills, 140);
});

test('report: your own row comes from S / M lines (P lines are teammates only)', () => {
  const R = new ReportRecorder(null);
  const sl = { mission: { id: 'm' }, team: [{ slot: 1, name: 'Me', self: true }, { slot: 2, name: 'Mira' }] };
  for (let t = 0; t <= 40; t++) R.ingest(fr(t, 'mission', [`M,${t},0,0,0`, `S,hp,${t === 20 ? 30 : 100}`, 'S,hp_max,100', `S,tg,${t === 10 ? 0 : 50}`, 'S,tg_max,100', 'P,2,0,0,0,0,100,100,50,100,WALKING,1', `C,pd:1,${t * 5}`, `C,ff:1>2,${t}`]), sl);
  const me = R.finish().players['1'];
  assert.equal(me.alive_s, 40); assert.equal(me.min_hp_pct, 30); assert.equal(me.toughness_breaks, 1); assert.equal(me.distance_m, 40);
  assert.equal(me.damage, 200); assert.equal(me.ff_dealt, 40);
});

test('report: chart samples (enemies by group, dps, peril), down events, history summaries', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qiqrep-'));
  const R = new ReportRecorder(dir);
  const sl = { mission: { id: 'm1' }, team: [{ slot: 1, name: 'Me', self: true }, { slot: 2, name: 'Mira' }] };
  const v = { counts: { horde: 20, roamer: 3, elite: 2, ogryn: 1, special: 1, armored: 1, monster: 1 }, dps: { cur5: 812.4 }, crTotal: 55.2 };
  for (let t = 0; t <= 40; t++) R.ingest(fr(t, 'mission', ['S,hp,100', 'S,hp_max,100', 'S,warp_pct,42', `P,2,0,0,0,0,100,100,50,100,${t >= 20 && t < 25 ? 'DOWNED' : 'WALKING'},1`, `C,pd:1,${t * 10}`, `C,pd:2,${t * 5}`, 'C,acc_shots,10', 'C,acc_hits,7']), sl, v);
  R.ingest(fr(41, 'hub', []), sl);
  const rep = JSON.parse(fs.readFileSync(path.join(dir, fs.readdirSync(dir)[0]), 'utf8'));
  const s = rep.timeline[1];
  assert.deepEqual(s.m, { horde: 20, roamer: 3, elite: 3, special: 2, boss: 1 });
  assert.equal(s.dps, 812); assert.equal(s.peril, 42); assert.equal(s.p.find((x) => x[0] === 2)[4], 25);
  assert.deepEqual(rep.events.map((e) => [e.t, e.slot, e.kind]), [[20, 2, 'DOWNED']]);
  const sum = R.summaries();
  assert.equal(sum.length, 1); assert.equal(sum[0].my_damage, 400); assert.equal(sum[0].team_damage, 600); assert.equal(sum[0].downs, 1); assert.equal(sum[0].shots, 10);
});

test('report: IO / DTLogs style fields, clutch, down causes, roster changes, outcome', () => {
  const R = new ReportRecorder(null);
  const team = [{ slot: 1, name: 'Me', self: true }, { slot: 2, name: 'Mira' }];
  const sl = (t) => ({ mission: { id: 'm', outcome: t > 35 ? 'won' : undefined }, team: t < 30 ? team : [team[0], { slot: 2, name: 'Bot', bot: true }] });
  for (let t = 0; t <= 40; t++) {
    const down = t >= 10 && t < 20;
    R.ingest(fr(t, 'mission', ['S,hp,100', 'S,hp_max,100', `P,2,0,0,0,0,100,100,50,100,${down ? 'DOWNED' : 'WALKING'},1`,
      `C,pk:2,${t}`, 'C,pdm:2,300', 'C,pdr:2,200', 'C,pdb:2,90', 'C,pkb:2,1', 'C,pke:2,4', 'C,pbig:2,777', 'C,blk:1,12', 'C,blkb:1,2', 'Q,2,abl_name,veteran_shout', 'Q,2,melee,knife',
      ...(t === 10 ? ['E,55,10,state,2,DOWNED,Scab Rager'] : []), ...(t === 11 ? ['E,55,10,state,2,DOWNED,Scab Rager'] : [])]), sl(t));
  }
  const rep = R.finish(); const me = rep.players['1'], mira = rep.players['2'];
  assert.equal(mira.dmg_melee, 300); assert.equal(mira.dmg_ranged, 200); assert.equal(mira.dmg_boss, 90); assert.equal(mira.kills_boss, 1); assert.equal(mira.kills_elite, 4);
  assert.equal(mira.biggest_hit, 777); assert.equal(me.blocks, 12); assert.equal(me.blocks_broken, 2);
  assert.equal(me.clutches, 1); assert.equal(me.clutch_s, 10);
  assert.equal(mira.best_streak, 31); // counted from the kills of the frame before the down (9) to 40
  assert.deepEqual(rep.causes, [{ t: 10, slot: '2', state: 'DOWNED', cause: 'Scab Rager' }]);
  assert.deepEqual(rep.roster_events.map((e) => [e.slot, e.from, e.to]), [['2', 'Mira', 'Bot [bot]']]);
  assert.equal(rep.outcome, 'won'); assert.equal(mira.loadout.ability, 'veteran_shout');
});

test('report: clutch counts when teammates have no body (no P lines)', () => {
  const R = new ReportRecorder(null);
  const sl = { mission: { id: 'm' }, team: [{ slot: 1, name: 'Me', self: true }, { slot: 2, name: 'A' }, { slot: 3, name: 'B' }] };
  for (let t = 0; t <= 40; t++) R.ingest(fr(t, 'mission', ['S,hp,100', 'S,hp_max,100', ...(t < 20 ? ['P,2,0,0,0,0,100,100,50,100,WALKING,1', 'P,3,0,0,0,0,100,100,50,100,WALKING,1'] : [])]), sl);
  const me = R.finish().players['1'];
  assert.equal(me.clutches, 1); assert.equal(me.clutch_s, 21); // frames t = 20..40, 1 s each
});

test('report: frame time, process CPU / memory, notable kills, private flag', () => {
  const R = new ReportRecorder(null);
  const sl = { mission: { id: 'm', private: true }, team: [{ slot: 1, name: 'Me', self: true }] };
  for (let t = 0; t <= 40; t++) R.ingest(fr(t, 'mission', ['S,hp,100', 'S,hp_max,100', 'S,fps,118.4', 'S,frame_worst_ms,31', `C,hitch,${Math.floor(t / 10)}`, ...(t === 7 ? ['E,90,7,kill,1,Scab Trapper,special'] : [])]), sl,
    { counts: {}, dps: { cur5: 0 }, crTotal: 0, proc: { cpu_pct: 21.5, ws_mb: 9100 } });
  const rep = R.finish();
  assert.equal(rep.timeline[2].fps, 118.4); assert.equal(rep.timeline[2].worst_ms, 31); assert.equal(rep.timeline[2].cpu, 21.5); assert.equal(rep.timeline[2].ram_mb, 9100);
  assert.deepEqual(rep.kills, [{ t: 7, slot: '1', breed: 'Scab Trapper', group: 'special' }]);
  assert.equal(rep.hitches, 4); assert.equal(rep.private, true);
});
