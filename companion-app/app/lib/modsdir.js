// Finds the Darktide mods folder. The original app took the first Steam library with a
// mods\mod_load_order.txt, which on the owner's PC is a leftover C: folder with no game
// (vault: lesson-steam-leftover-darktide-folder). Here a library only counts when the game
// executable is next to it.
'use strict';

const fs = require('fs');
const path = require('path');

const GAME = 'Warhammer 40,000 DARKTIDE';

function steamLibraries() {
  const roots = ['C:\\Program Files (x86)\\Steam', 'C:\\Program Files\\Steam'];
  const out = new Set();
  for (const root of roots) {
    out.add(path.join(root, 'steamapps'));
    try {
      const vdf = fs.readFileSync(path.join(root, 'steamapps', 'libraryfolders.vdf'), 'utf8');
      for (const m of vdf.matchAll(/"path"\s+"([^"]+)"/g)) out.add(path.join(m[1].replace(/\\\\/g, '\\'), 'steamapps'));
    } catch (e) { /* no Steam there */ }
  }
  return [...out];
}

const hasOrder = (dir) => fs.existsSync(path.join(dir, 'mod_load_order.txt'));
const hasGame = (gameDir) => fs.existsSync(path.join(gameDir, 'binaries', 'Darktide.exe')) || fs.existsSync(path.join(gameDir, 'Darktide.exe'));

function findModsDir(setting, libraries) {
  if (setting && hasOrder(setting)) return setting;
  for (const lib of libraries || steamLibraries()) {
    const game = path.join(lib, 'common', GAME);
    const mods = path.join(game, 'mods');
    if (hasGame(game) && hasOrder(mods)) return mods;
  }
  return null;
}

module.exports = { findModsDir, steamLibraries };
