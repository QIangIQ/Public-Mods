'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { findModsDir } = require('../lib/modsdir');
const G = 'Warhammer 40,000 DARKTIDE';
function lib(root, withExe) {
  const game = path.join(root, 'steamapps', 'common', G);
  fs.mkdirSync(path.join(game, 'mods'), { recursive: true });
  fs.writeFileSync(path.join(game, 'mods', 'mod_load_order.txt'), '');
  if (withExe) { fs.mkdirSync(path.join(game, 'binaries'), { recursive: true }); fs.writeFileSync(path.join(game, 'binaries', 'Darktide.exe'), ''); }
  return path.join(root, 'steamapps');
}
test('prefers library with Darktide.exe over leftover folder', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qiq-'));
  const leftover = lib(path.join(tmp, 'c'), false); const real = lib(path.join(tmp, 'a'), true);
  assert.equal(findModsDir(null, [leftover, real]), path.join(real, 'common', G, 'mods'));
});
test('setting wins when valid', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qiq-'));
  const real = lib(path.join(tmp, 'a'), true); const custom = path.join(tmp, 'x'); fs.mkdirSync(custom); fs.writeFileSync(path.join(custom, 'mod_load_order.txt'), '');
  assert.equal(findModsDir(custom, [real]), custom);
});
