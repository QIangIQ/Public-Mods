'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { parseFast } = require('../lib/wire');
const { ClientPacing, timeFor } = require('../lib/clientpacing');
const { director } = require('../lib/director');

const slow = { mission: { id: 'dm_forge', havoc_rank: 40, mutators: ['mutator_havoc_override_horde_pacing_02', 'mutator_add_resistance'] } };
const fr = (t, c, lead, extra) => parseFast([`H,${t},${t},mission,0,0.3`, 'B,chaos_poxwalker:horde+minion,renegade_netgunner:special+minion',
  `D,path_lead_m,${lead}`, `C,spawn:0,${c.h || 0}`, `C,spawn:1,${c.ss || 0}`, `C,death:1,${c.sd || 0}`, ...(extra || [])].join('\n'));
const run = (cp, steps) => { for (const [t, c, lead, extra] of steps) { const f = fr(t, c, lead, extra); cp.ingest(f, director(f.dir, slow, f.units, f.team), slow); } };

test('horde bursts group into hordes; samples are ratios on the same clock as the countdown', () => {
  const cp = new ClientPacing(null); const steps = []; let h = 0;
  for (let t = 0; t <= 400; t++) { if ([30, 37, 44, 160, 290].includes(t)) h += 12; steps.push([t, { h }, 1000 + t]); }
  run(cp, steps);
  assert.equal(cp.hordes.length, 3); // 30, 37, 44 stream into one horde (10 s window)
  assert.equal(cp.run.hordeK.length, 3); // app saw the mission start, so the first horde is a sample too
  const v = cp.view(director({}, slow, [], []));
  assert.equal(v.rule, 'havoc02'); assert.match(v.horde.src, /this run/);
  assert.ok(v.horde.inPess <= v.horde.inExpect && v.horde.inExpect <= v.horde.inAvg + 1e-9);
});

test('a burst during a mid-mission event objective is skipped when GATE_EVENTS is on', () => {
  const cp = new ClientPacing(null); ClientPacing.GATE_EVENTS = true;
  run(cp, [[0, {}, 10], [1, {}, 20], [2, { h: 20 }, 30, ['O,obj_hold,timed,1,1,0.1,0.1,0,,,60,default']], [10, { h: 20 }, 40]]);
  assert.equal(cp.hordes.length, 0); assert.equal(cp.eventBursts, 1); assert.equal((cp.run.hordeK || []).length, 0);
  ClientPacing.GATE_EVENTS = false; // default from the replay check: event bursts count as hordes
  const cp2 = new ClientPacing(null);
  run(cp2, [[0, {}, 10], [1, {}, 20], [2, { h: 20 }, 30, ['O,obj_hold,timed,1,1,0.1,0.1,0,,,60,default']], [10, { h: 20 }, 40]]);
  assert.equal(cp2.hordes.length, 1); assert.equal(cp2.eventBursts, 1);
});

test('travel rule blocks the pessimistic clock', () => {
  const cp = new ClientPacing(null); let h = 0; const steps = [];
  for (let t = 0; t <= 100; t++) { if (t === 5 || t === 50) h += 12; steps.push([t, { h }, 40]); } // 2 hordes at 40 m: ceil(40/45) = 1 <= 2
  run(cp, steps);
  assert.equal(cp.travel.state, 'blocked');
  const u = cp.uP; run(cp, [[101, { h }, 40], [102, { h }, 40]]); assert.equal(cp.uP, u);
});

test('specials: deaths pair with spawns; Havoc r6 only; time split at 10 s', () => {
  const cp = new ClientPacing(null);
  run(cp, [[0, {}, 0], [10, { sd: 1 }, 0], [12, { sd: 2 }, 0], [50, { sd: 2, ss: 1 }, 0], [90, { sd: 2, ss: 2 }, 0]]);
  assert.equal(cp.run.specialK.length, 2);
  assert.equal(Math.round(timeFor(60, 3) * 10) / 10, 26.7); // 10 + 50 / 3
  const cp2 = new ClientPacing(null); const slowDefault = { mission: { id: 'dm_forge' } };
  for (const [t, c] of [[0, {}], [10, { sd: 1 }], [50, { sd: 1, ss: 1 }]]) { const f = fr(t, c, 0); cp2.ingest(f, director(f.dir, slowDefault, [], []), slowDefault); }
  assert.equal((cp2.run.specialK || []).length, 0);
});

test('ramp model: rises with movement, holds, waits, a player death clears it', () => {
  const cp = new ClientPacing(null);
  for (let t = 0; t <= 400; t++) cp.stepRamp(t, 1, 0, false), (cp.fwdT = t);
  assert.equal(cp.ramp.waiting, true);
  cp.stepRamp(401, 1, 0, true); assert.equal(cp.rampPct(), 0);
});

test('replay: Havoc 40 assumed, seek resets, respawn burst after a seek is ignored', () => {
  const cp = new ClientPacing(null); const slowR = { mission: { id: 'cm_raid' } };
  const rf = (t, c) => { const f = fr(t, c, 0); f.replay = true; return f; };
  const go = (t, c) => { const f = rf(t, c); cp.ingest(f, director(Object.assign({}, f.dir, { host: 0 }), slowR, [], []), slowR); };
  go(100, {}); go(101, { h: 30 }); // respawn burst right after the replay starts: ignored
  assert.equal(cp.hordes.length, 0); assert.equal(cp.assumed, true);
  for (let t = 102; t <= 110; t++) go(t, { h: 30 }); go(111, { h: 50 }); assert.equal(cp.hordes.length, 1);
  go(300, { h: 50 }); assert.equal(cp.hordes.length, 0); // seek forward: start over
  assert.ok(cp.view(director({}, slowR, [], [])).specials);
});
