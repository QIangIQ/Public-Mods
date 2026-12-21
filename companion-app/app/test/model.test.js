'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { parseFast } = require('../lib/wire');
const { Model, classify } = require('../lib/model');

const frame = (seq, t, extra) => parseFast([`H,${seq},${t},mission,0,0.3`, 'B,chaos_poxwalker:horde+minion,renegade_netgunner:special+minion,chaos_ogryn_executor:elite+ogryn+minion', 'M,0,0,0,0', ...extra].join('\n'));
const slow = { mission: { id: 'dm_forge' } };

test('aggregates by breed with nearest and bearing', () => {
  const m = new Model();
  m.ingest(frame(1, 10, ['U,1,1,10,0,0,1', 'U,2,0,0,5,1,', 'U,3,0,0,8,0,']), slow);
  const v = m.view();
  const sp = v.specials[0];
  assert.equal(sp.breed, 'renegade_netgunner');
  assert.equal(Math.round(sp.brg), 90);
  const pox = v.breeds.find((b) => b.breed === 'chaos_poxwalker');
  assert.equal(pox.n, 2);
  assert.equal(Math.round(pox.near * 100) / 100, Math.round(Math.hypot(5, 1) * 100) / 100);
  assert.equal(Math.round(pox.dz), 1);
  assert.equal(v.counts.total, 3);
});

test('two writes between polls lose no damage (counter diff)', () => {
  const m = new Model();
  m.ingest(frame(1, 10, ['C,dmg,0']), slow);
  m.ingest(frame(5, 12, ['C,dmg,1000']), slow); // seq 2-4 never read
  assert.equal(m.dps(5), 500);
});

test('toughness gain/loss from deltas', () => {
  const m = new Model();
  m.ingest(frame(1, 0, ['S,tg,100']), slow);
  m.ingest(frame(2, 1, ['S,tg,80']), slow);
  m.ingest(frame(3, 2, ['S,tg,90']), slow);
  const t = m.view().tough;
  assert.equal(t.loss_s, 10); assert.equal(t.gain_s, 5); assert.equal(t.net_s, -5);
});

test('resets on mission change', () => {
  const m = new Model();
  m.ingest(frame(1, 10, ['C,dmg,500', 'E,1,10,spawn,x,']), slow);
  m.ingest(frame(2, 11, ['C,dmg,600']), { mission: { id: 'km_station' } });
  assert.equal(m.log.length, 0);
  assert.equal(m.dmgHist.length, 1);
});

test('event dedup by eseq', () => {
  const m = new Model();
  m.ingest(frame(1, 10, ['E,1,9.5,warn,Net,']), slow);
  m.ingest(frame(2, 10.1, ['E,1,9.5,warn,Net,', 'E,2,10,state,2,DOWNED']), slow);
  assert.equal(m.log.length, 2);
});

test('log keeps last 200', () => {
  const m = new Model();
  const ev = []; for (let i = 0; i < 250; i++) ev.push(`E,${i},10,spawn,x,`);
  m.ingest(frame(1, 10, ev), slow);
  assert.equal(m.log.length, 200);
});

test('classify follows HavocTracker order', () => {
  assert.equal(classify('chaos_ogryn_executor', ['elite', 'ogryn']), 'ogryn');
  assert.equal(classify('chaos_ogryn_houndmaster', ['monster', 'ogryn']), 'monster');
  assert.equal(classify('cultist_ritualist', ['ritualist', 'minion']), 'excluded');
  assert.equal(classify('x', []), 'other');
});

test('ability use makes a pulse with the cited radius', () => {
  const m = new Model();
  m.ingest(frame(1, 10, ['P,3,5,5,0,0,1,1,1,1,,1', 'Q,3,abl_charges,1', 'Q,3,abl_name,ogryn_taunt_shout']), slow);
  m.ingest(frame(2, 10.2, ['P,3,5,5,0,0,1,1,1,1,,1', 'Q,3,abl_charges,0', 'Q,3,abl_name,ogryn_taunt_shout']), slow);
  const p = m.view().pulses;
  assert.equal(p.length, 1); assert.equal(p[0].r, 12); assert.equal(p[0].x, 5);
  m.ingest(frame(3, 14, ['P,3,5,5,0,0,1,1,1,1,,1', 'Q,3,abl_charges,0']), slow);
  assert.equal(m.view().pulses.length, 0);
});

test('twins odds: sections equal, point uniform, renormalised over candidates ahead', () => {
  const m = new Model();
  // section 1: 3 points, section 2: 2 points -> prior 1/6 each in s1, 1/4 each in s2
  const W = ['W,1,100,0,0,0', 'W,1,200,0,0,0', 'W,1,300,0,0,0', 'W,2,400,0,0,0', 'W,2,500,0,0,0', 'D,twins_mutator,1'];
  m.ingest(frame(1, 10, [...W, 'Q,1,path_d,50']), { mission: { id: 'dm_forge' }, team: [{ slot: 1, self: true }] });
  let tw = m.view().twins;
  assert.ok(Math.abs(tw[0].p - 1 / 6) < 1e-9 && Math.abs(tw[3].p - 1 / 4) < 1e-9);
  // lead passes the first two section-1 triggers: remaining prior mass 1/6 + 1/4 + 1/4 = 2/3
  m.ingest(frame(2, 11, [...W, 'Q,1,path_d,250']), { mission: { id: 'dm_forge' }, team: [{ slot: 1, self: true }] });
  tw = m.view().twins;
  assert.equal(tw[0].p, 0); assert.ok(Math.abs(tw[2].p - (1 / 6) / (2 / 3)) < 1e-9); assert.ok(Math.abs(tw[4].p - (1 / 4) / (2 / 3)) < 1e-9);
  // only the last candidate left -> 100%
  m.ingest(frame(3, 12, [...W, 'Q,1,path_d,450']), { mission: { id: 'dm_forge' }, team: [{ slot: 1, self: true }] });
  assert.equal(m.view().twins[4].p, 1);
});

test('entity caps: client thresholds from templates at Havoc challenge 5', () => {
  const m = new Model();
  m.ingest(frame(1, 10, ['D,challenge,5', 'U,1,0,1,0,0,']), { mission: { id: 'dm_forge', havoc_rank: 40 } });
  const k = m.view().caps;
  const t = Object.fromEntries(k.gates.map((r) => [r.type, r.thr]));
  assert.deepEqual([t.specials, t.hordes, t.trickle_hordes, t.roamers, t.terror_events], [160, 180, 40, 180, 200]);
  assert.equal(k.crExact, false); assert.equal(k.cr, 0); // test frame's breed table carries no challenge rating
});
test('entity caps: host values win', () => {
  const m = new Model();
  m.ingest(frame(1, 10, ['D,host,1', 'D,cr_total,88.5', 'D,thr_hordes,180', 'D,gate_hordes,disabled_by_challenge_rating', 'D,allocated,120']), { mission: { id: 'dm_forge' } });
  const k = m.view().caps; const h = k.gates.find((r) => r.type === 'hordes');
  assert.equal(h.thr, 180); assert.equal(h.cr, 88.5); assert.equal(h.gate, 'disabled_by_challenge_rating'); assert.equal(k.rows.find((r) => r.key === 'hard').cur, 120);
});

test('director: Havoc 40 client model (c5 r6, highest difficulty mutators, modifiers)', () => {
  const m = new Model();
  const slow = { mission: { id: 'dm_forge', havoc_rank: 40, havoc_challenge: 5, havoc_resistance: 5,
    mutators: ['mutator_always_allow_all_spawn_types', 'mutator_auric_tension_modifier', 'mutator_add_resistance', 'mutator_havoc_override_horde_pacing_02', 'mutator_havoc_more_points_allowed_terror_event'],
    havoc_modifiers: [{ name: 'more_alive_specials', level: 5, values: { add_max_alive_specials: 6 } }, { name: 'horde_spawn_rate', level: 7, values: { horde_spawn_rate_modifier: 1.4 } }] } };
  m.ingest(frame(1, 10, ['D,challenge,5', 'D,resistance,6', 'P,1,0,0,0,0,100,100,50,50,,1', 'P,2,0,0,0,0,100,100,50,50,DOWNED,1', 'P,3,0,0,0,0,100,100,50,50,,1', 'P,4,0,0,0,0,100,100,50,50,HOGTIED,0']), slow);
  const k = m.view().caps; const row = (key) => k.rows.find((r) => r.key === key);
  assert.equal(row('specials').cap, 16); // 10 (r6) + 6
  assert.equal(row('disablers').cap, 4); // havoc c5, 2 non-disabled players
  assert.equal(row('horde_minions').cap, 110); // havoc_02 override
  assert.equal(k.tensionMod, 0.5); assert.equal(k.deathMaxes, false); assert.equal(k.allowAll, true);
  assert.equal(k.terror.maxPoints, 90); assert.equal(k.terror.pointScale, 2.5); assert.equal(k.horde.timeBased, true);
  assert.equal(k.maxTension, 175); assert.equal(k.gates.find((g) => g.type === 'specials').thr, 160);
});
test('director: Malice, no mutators, a death maxes tension with 3 alive', () => {
  const m = new Model();
  m.ingest(frame(1, 10, ['D,challenge,3', 'D,resistance,3', 'P,1,0,0,0,0,1,1,1,1,,1', 'P,2,0,0,0,0,1,1,1,1,,1', 'P,3,0,0,0,0,1,1,1,1,,1']), { mission: { id: 'dm_forge' } });
  const k = m.view().caps;
  assert.equal(k.deathMaxes, true); assert.equal(k.rows.find((r) => r.key === 'specials').cap, 5);
  assert.equal(k.rows.find((r) => r.key === 'disablers').cap, 2); assert.equal(k.rows.find((r) => r.key === 'horde_minions').cap, 85);
  assert.equal(k.horde.stillS, 60);
});

test('event countdowns: timed objective, terror step bounds, trickle', () => {
  const m = new Model();
  m.ingest(frame(1, 10, ['D,host,1', 'O,obj_timed,timed,1,1,0.2,0.2,0,,,95.4,default', 'V,event_a,2,8,delay,3.4,spawn_by_points,3.4,3.4,9.4,', 'Y,12.3,1,3']), slow);
  const c = m.view().countdowns;
  assert.deepEqual(c.map((x) => [x.kind, x.what, x.lo, x.hi]), [
    ['objective', 'ends', 95.4, 95.4], ['terror', 'next spawn by points', 3.4, 3.4], ['terror', 'event end', 9.4, null], ['trickle', 'next wave (1/3)', 12.3, 12.3]]);
});

test('event countdowns: restart_when has no end bound; trickle held at 10 reads paused', () => {
  const m = new Model();
  m.ingest(frame(1, 10, ['D,host,1', 'V,event_b,3,6,restart_when,20,,,,5,,1', 'Y,10,0,3']), slow);
  m.ingest(frame(2, 11, ['D,host,1', 'V,event_b,3,6,restart_when,19,,,,5,,1', 'Y,10,0,3']), slow);
  const c = m.view().countdowns;
  assert.deepEqual(c.map((x) => [x.what, x.lo, x.hi]), [['event end (can loop)', 5, null], ['paused at cap', null, null]]);
});

test('next spawns: horde eta from measured timer rate, specials sorted, paused slot', () => {
  const m = new Model();
  const base = (t, ht, s1, s2) => frame(t, t, ['D,host,1', `D,horde_timer,${ht}`, 'D,horde_next_at,120', 'D,horde_time_based,1', 'Z,ambush_horde,100,2,0,chaos_poxwalker:20-25',
    `X,1,renegade_netgunner,0,${s1},,0,0`, `X,2,chaos_hound,0,${s2},,0,0`, 'X,3,renegade_flamer,1,0,,0,0']);
  m.ingest(base(10, 40, 30, 50), slow);
  m.ingest(base(12, 43, 28, 50), slow);
  const S = m.view().spawns;
  assert.equal(S.horde.next.state, 'running'); assert.equal(Math.round(S.horde.next.s), Math.round(77 / 1.5));
  assert.equal(Math.round(S.horde.stinger.s), Math.round(57 / 1.5));
  assert.deepEqual(S.specials.map((s) => [s.breed, s.next.state]), [['renegade_netgunner', 'running'], ['chaos_hound', 'paused'], ['renegade_flamer', 'alive']]);
  assert.equal(Math.round(S.specials[0].next.s), 28);
});

test('next spawns: coordinated strike replaces horde timer; specials split at 10 s', () => {
  const m = new Model();
  const fr = (t, s1) => frame(t, t, ['D,host,1', 'D,horde_timer,0', 'D,horde_next_at,120', 'D,horde_time_based,1', 'Z,ambush_horde,100,2,1,', 'J,far_vector_horde,8.5,1,3',
    'D,ramp_specials,2.4', 'D,specials_tm,1', 'D,specials_travel,0', `X,1,renegade_netgunner,0,${s1},,0,0`]);
  m.ingest(fr(10, 24.8), slow);
  m.ingest(fr(12, 20), slow); // 2.4 per s above 10
  const S = m.view().spawns;
  assert.equal(S.horde.next.state, 'coordinated');
  assert.deepEqual(S.strikes.map((k) => [k.type, k.next.s, k.wave, k.waves]), [['far_vector_horde', 8.5, 1, 3]]);
  assert.equal(Math.round(S.specials[0].next.s * 10) / 10, Math.round((10 / 2.4 + 10) * 10) / 10); // ~14.2 s, not 20/2.4
});
