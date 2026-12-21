'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { dodge, bleedout } = require('../lib/derive');
test('dodge: defaults 2 + extra, limit +1', () => {
  const d = dodge({ dodges: 3, dodge_cd_left: 0.4, extra_dodges: 1 });
  assert.equal(d.efficient, 3); assert.equal(d.limit, 4); assert.equal(d.current, 3); assert.equal(d.distance, 1);
});
test('dodge: cooled down resets to 0', () => {
  assert.equal(dodge({ dodges: 3, dodge_cd_left: -0.1, is_dodging: 0 }).current, 0);
});
test('dodge: distance falls past the efficient count', () => {
  const d = dodge({ dodges: 4, dodge_cd_left: 1, dodge_dr_start: 2, dodge_dr_limit: 2, dodge_dr_dist: 0.5 });
  assert.equal(d.distance, 0.5 + 0.5 * (1 - 2 / 4));
});
test('bleedout from health slope', () => {
  assert.equal(bleedout([[0, 300], [2, 280]]), 28);
  assert.equal(bleedout([[0, 300], [0.5, 290]]), null);
});
const { nextChance, P2C } = require('../lib/prd');
test('prd table copied from the game (99 values) and next chance', () => {
  assert.equal(P2C.length, 100); assert.equal(P2C[1], 0.0001560416916765); assert.equal(P2C[99], 0.98989898989899);
  const c = P2C[20];
  assert.equal(nextChance(0.2, 3), c * 0.2 + (1 - c) * Math.min(1, 3 * c));
  assert.equal(nextChance(1, 2), 1); assert.equal(nextChance(null, 2), null);
});
