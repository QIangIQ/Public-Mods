'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { loadMap, floorBand } = require('../lib/mapsrc');
const dirs = { mapViewerDir: path.join(__dirname, 'fixtures', 'mv'), modsDir: path.join(__dirname, 'fixtures', 'mods') };

test('reads topdown.json first', () => {
  const m = loadMap('aa_test', dirs);
  assert.equal(m.source, 'topdown'); assert.equal(m.tris.length, 18); assert.equal(m.edges.length, 6);
  assert.equal(m.tris[8], 1); assert.equal(m.pois[0].c, 'chest');
});
test('falls back to old-format strikemap tdata', () => {
  const m = loadMap('bb_test', dirs);
  assert.equal(m.source, 'strikemap'); assert.equal(m.tris.length, 18);
  assert.deepEqual(m.bounds, [[0, 0, 5], [1, 1, 6]]);
});
test('missing mission -> nomap', () => { assert.equal(loadMap('cc_none', dirs).reason, 'nomap'); });
test('bad mission id refused', () => { assert.equal(loadMap('../x', dirs).ok, false); });
test('floor band', () => { assert.deepEqual(floorBand(10), [8, 13]); });
