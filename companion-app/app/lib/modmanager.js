// Mod manager (from the original companion app): installs or updates a mod from a zip, without touching settings.
//
// Darktide keeps every mod's settings in %APPDATA%\Fatshark\Darktide\
// user_settings.config, not in the mod folder, so replacing a mod folder
// keeps your settings as they are.
//
// Steps for each mod found in the zip:
//   1. refuse while Darktide is running (it holds the files);
//   2. move the existing folder to mods\_companion_backups\<name>-<time>\;
//   3. extract the new folder;
//   4. make sure mod_load_order.txt has a line for it. An existing line is
//      left alone, including a disabled ("-- ") one: that is your choice.
// Files a zip has for the game's binaries\ folder (Havoc Auspex's network
// plugin, for example) are installed there, backing up anything replaced.
'use strict';

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const AdmZip = require('adm-zip');

const GAME = 'Warhammer 40,000 DARKTIDE';

// Mods this app reads (through the Link) and mods whose screen it replaces.
// role: link = the in-game exporter; source = read by the Link when loaded;
// replaced = shown here instead; disable it in the load order to save game CPU.
const MOD_USES = {
  QIangIQsCompanionLink: ['link', 'exports raw game state to this app'],
  'Spidey Sense': ['source', 'warning events'],
  'Havoc Auspex': ['source', 'lobby Havoc orders'],
  'Vox Manifold': ['source', 'lobby Havoc orders (with Havoc Auspex)'],
  true_level: ['source', 'party true levels'],
  who_are_you: ['source', 'party account names'],
  WhosNotReady: ['source', 'who has not readied up'],
  LetMePlayHavoc: ['source', 'why the party cannot start Havoc'],
  ritual_timer: ['replaced', 'boss / ritual time left (app, from health rate)'],
  DisplayPing: ['replaced', 'ping (Self; Link reads Network.ping itself)'],
  QIangIQsMemoryDoctor: ['source', 'Lua heap'],
  strikemap: ['source', 'map floor plans when the map viewer has none (data only)'],
  Radar: ['replaced', 'map + enemies by breed'],
  QIangIQsSquadVitals: ['replaced', 'squad table'],
  QIangIQsTeamCooldownBars: ['replaced', 'squad abl/blz'],
  QIangIQsGeneralEnemyTracker: ['replaced', 'enemies by breed, spawn/death log'],
  QIangIQsSpecialTracer: ['replaced', 'specials table (world tracers are lost)'],
  DPSMeter: ['replaced', 'dps'],
  PerilGauge: ['replaced', 'peril / heat'],
  WarpUnboundTimer: ['replaced', 'buff table'],
  QIangIQsSpeedGauge: ['replaced', 'speed'],
  QIangIQsCritGauge: ['replaced', 'crit chance'],
  QIangIQsAutoQuell: ['source', 'optional: its stop target for the quell countdown (the Link has its own quell-to-0 numbers)'],
  range_finder: ['replaced', 'range to crosshair hit (Self; Link raycasts itself)'],
  OverflowMeter: ['replaced', 'toughness generated / overflowed / shared (Self; Link reads the game procs)'],
  QIangIQsAnotherScoreboard: ['source', 'scoreboard (Mission, Report)'],
  FriendlyFireNotify: ['replaced', 'friendly fire dealt / taken (Self, Report)'],
  GlobalStat: ['replaced', 'account lifetime stats (Report)'],
  show_accuracy: ['replaced', 'accuracy (Self, Report)'],
  RitualZones: ['replaced', 'boss / daemonhost time left'],
  danger_zone: ['replaced', 'danger rings on the map'],
  uptime: ['replaced', 'buff uptime (Report)'],
  Power_DI: ['replaced', 'per-player stats (Report), constant memory'],
  KhaosDamageMeter: ['replaced', 'per-player damage (Report)'],
};
const COMPANION_MODS = Object.keys(MOD_USES).sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
const DATA_ONLY = new Set(['strikemap']);

function readVersion(dir, name) {
  try {
    const text = fs.readFileSync(path.join(dir, name, name + '.mod'), 'utf8');
    const m = text.match(/version\s*=\s*"([^"]+)"/);
    if (m) return m[1];
  } catch (e) { /* no .mod */ }
  try {
    const info = JSON.parse(fs.readFileSync(path.join(dir, name, 'info.json'), 'utf8'));
    if (info && typeof info.version === 'string') return info.version;
  } catch (e) { /* no info.json */ }
  return null;
}

function loadOrder(dir) {
  try { return fs.readFileSync(path.join(dir, 'mod_load_order.txt'), 'utf8').split(/\r?\n/); } catch (e) { return null; }
}

function orderState(lines, name) {
  if (!lines) return 'unknown';
  for (const raw of lines) {
    const l = raw.trim();
    if (l === name) return 'enabled';
    if (l.replace(/^--\s*/, '') === name && l.startsWith('--')) return 'disabled';
  }
  return 'missing';
}

function list(dir) {
  if (!dir) return { dir: null, mods: [] };
  const lines = loadOrder(dir);
  const mods = COMPANION_MODS.map(name => ({
    name,
    role: MOD_USES[name][0],
    use: MOD_USES[name][1],
    dataOnly: DATA_ONLY.has(name),
    installed: fs.existsSync(path.join(dir, name)),
    version: readVersion(dir, name),
    order: orderState(lines, name),
  }));
  return { dir, mods };
}

function gameRunning() {
  return new Promise(resolve => {
    if (process.platform !== 'win32') return resolve(false);
    execFile('tasklist', ['/FI', 'IMAGENAME eq Darktide.exe', '/NH'], { windowsHide: true }, (err, stdout) => {
      resolve(!err && /Darktide\.exe/i.test(stdout || ''));
    });
  });
}

function stamp() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

// Entry names normalised to forward slashes, with a leading "mods/" dropped
// (Vortex-style zips put the mod under mods/ and the plugin under binaries/).
function normalised(entries) {
  return entries.map(e => ({ e, name: e.entryName.replace(/\\/g, '/').replace(/^\/+/, '') }))
    .filter(x => !x.name.includes('..'));
}

function findMods(items) {
  const found = new Set();
  for (const { name } of items) {
    const m = name.match(/^(?:mods\/)?([^/]+)\/([^/]+)\.mod$/);
    if (m && m[1] === m[2]) found.add(m[1]);
  }
  return [...found];
}

async function install(dir, zipPath) {
  if (!dir) return { ok: false, message: 'Could not find your Darktide mods folder. Set it on the Mods tab.' };
  if (!zipPath || !/\.zip$/i.test(zipPath)) return { ok: false, message: 'That is not a .zip file.' };
  if (await gameRunning()) return { ok: false, message: 'Close Darktide first: it keeps the mod files open while it runs.' };

  let zip;
  try { zip = new AdmZip(zipPath); } catch (e) { return { ok: false, message: 'Could not open the zip: ' + e.message }; }
  const items = normalised(zip.getEntries());
  const names = findMods(items);
  if (names.length === 0) return { ok: false, message: 'No mod found in that zip (expected a folder with a matching .mod file inside).' };

  const backupRoot = path.join(dir, '_qiq_backups');
  const when = stamp();
  const report = [];

  for (const name of names) {
    const target = path.join(dir, name);
    const before = readVersion(dir, name);
    if (fs.existsSync(target)) {
      fs.mkdirSync(backupRoot, { recursive: true });
      fs.renameSync(target, path.join(backupRoot, `${name}-${when}`));
    }
    for (const { e, name: entry } of items) {
      const rel = entry.replace(/^mods\//, '');
      if (!rel.startsWith(name + '/') || e.isDirectory) continue;
      const out = path.join(dir, ...rel.split('/'));
      if (!out.startsWith(dir)) continue;
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, e.getData());
    }
    const after = readVersion(dir, name);
    const order = DATA_ONLY.has(name) ? 'data only, not added to the load order' : ensureLoadOrder(dir, name);
    report.push({ name, before, after, order });
  }

  // binaries/ (for example binaries/plugins/darktide_plugin_rtc.dll)
  const gameDir = path.dirname(dir);
  const binaries = items.filter(x => x.name.startsWith('binaries/') && !x.e.isDirectory);
  const binReport = [];
  for (const { e, name: entry } of binaries) {
    const out = path.join(gameDir, ...entry.split('/'));
    if (!out.startsWith(gameDir)) continue;
    if (fs.existsSync(out)) {
      const bak = path.join(backupRoot, `binaries-${when}`, ...entry.split('/'));
      fs.mkdirSync(path.dirname(bak), { recursive: true });
      fs.copyFileSync(out, bak);
    }
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, e.getData());
    binReport.push(entry);
  }

  return { ok: true, mods: report, binaries: binReport, backups: fs.existsSync(backupRoot) ? backupRoot : null };
}

function ensureLoadOrder(dir, name) {
  const file = path.join(dir, 'mod_load_order.txt');
  const lines = loadOrder(dir);
  if (!lines) return 'no load order file';
  let eol = '\n';
  try { if (/\r\n/.test(fs.readFileSync(file, 'utf8'))) eol = '\r\n'; } catch (e) { /* keep \n */ }
  const state = orderState(lines, name);
  if (state !== 'missing') return state;
  fs.copyFileSync(file, file + '.bak-qiq-' + stamp());
  // Before the disabled section if the file has one, otherwise at the end.
  let at = lines.findIndex(l => /^--\s*DISABLED/i.test(l.trim()));
  if (at < 0) at = lines.length;
  lines.splice(at, 0, name);
  fs.writeFileSync(file, lines.join(eol));
  return 'added';
}

module.exports = { list, install, COMPANION_MODS, MOD_USES };
