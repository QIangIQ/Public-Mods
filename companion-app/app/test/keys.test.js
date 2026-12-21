'use strict';
// The renderer reads these keys by name; the Link harness output (link/tests/out_fast.txt, written by
// harness.py from the real Lua) must produce them, so the app and the mod cannot drift apart.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'); const path = require('path');
const { parseFast } = require('../lib/wire');
const OUT = path.join(__dirname, '..', '..', 'link', 'tests', 'out_fast.txt');
const S_USED = ['hp', 'hp_max', 'tg', 'tg_max', 'vel_x', 'vel_y'];
const Q_USED = ['abl_charges', 'abl_max', 'abl_missing', 'abl_paused', 'blz_charges', 'blz_max'];
test('renderer keys exist in the Link output', { skip: !fs.existsSync(OUT) && 'run link/tests/harness.py first' }, () => {
  const f = parseFast(fs.readFileSync(OUT, 'utf8'));
  for (const k of S_USED) assert.ok(k in f.self, 'S ' + k);
  const q = Object.values(f.slots)[0] || {};
  for (const k of Q_USED) assert.ok(k in q, 'Q ' + k);
  assert.ok(f.breeds && f.breeds.length, 'B line');
});
