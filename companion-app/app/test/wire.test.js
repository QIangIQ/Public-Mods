'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { parseFast, parseSlow } = require('../lib/wire');

const FRAME = [
  'H,12,345.5,mission,0,0.42',
  'B,chaos_poxwalker:horde+minion,renegade_netgunner:special+minion',
  'M,1,2,3,90',
  'P,2,5,5,3,180,100,150,50,200,,1',
  'U,7,1,10,2,3,0.5',
  'U,8,0,0,0,0,',
  'S,warp_pct,64.5',
  'C,dmg,1200',
  'E,4,340.1,warn,Net,',
  'Z,whatever',
].join('\n');

test('parses header/me/units', () => {
  const f = parseFast(FRAME);
  assert.equal(f.seq, 12);
  assert.equal(f.screen, 'mission');
  assert.deepEqual(f.me, { x: 1, y: 2, z: 3, h: 90 });
  assert.equal(f.units.length, 2);
  assert.equal(f.units[0].hp, 0.5);
  assert.equal(f.units[1].hp, null);
  assert.equal(f.team[0].coherent, true);
  assert.equal(f.self.warp_pct, 64.5);
  assert.equal(f.counters.dmg, 1200);
  assert.equal(f.events[0].kind, 'warn');
});

test('resolves breeds from the same write (joined mid-mission)', () => {
  const f = parseFast(FRAME);
  assert.equal(f.units[0].breed, 'renegade_netgunner');
  assert.equal(f.units[1].breed, 'chaos_poxwalker');
  assert.deepEqual(f.units[0].tags, ['special', 'minion']);
});

test('returns null on empty or truncated header', () => {
  assert.equal(parseFast(''), null);
  assert.equal(parseFast('H,1,2'), null);
  assert.equal(parseFast('U,1,2,3'), null);
  assert.equal(parseFast(null), null);
});

test('keeps replay flag', () => {
  assert.equal(parseFast('H,1,2,mission,1,0').replay, true);
});

test('ignores unknown tags', () => {
  assert.doesNotThrow(() => parseFast(FRAME));
});

test('parseSlow tolerates half-written json', () => {
  assert.equal(parseSlow('{"a":'), null);
  assert.deepEqual(parseSlow('{"a":1}'), { a: 1 });
});

test('parseSlow turns empty Lua lists ({}) into arrays (replay: mission.mutators = {})', () => {
  const v = parseSlow('{"mission":{"id":"cm_archives","mutators":{},"havoc_modifiers":{}},"team":{},"lobby":{"rows":{}}}');
  assert.deepEqual(v.mission.mutators, []); assert.deepEqual(v.mission.havoc_modifiers, []); assert.deepEqual(v.team, []); assert.deepEqual(v.lobby.rows, []);
});
