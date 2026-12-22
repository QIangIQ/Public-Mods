// QIQ Companion - main process.
// Reads the two files QIangIQs Companion Link writes, runs the maths (lib/model.js) and sends the
// result to the window. The game side only exports raw values; all work is done here.
'use strict';

const { app, BrowserWindow, ipcMain, screen, dialog, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { parseFast, parseSlow } = require('./lib/wire');
const { Model } = require('./lib/model');
const { loadMap } = require('./lib/mapsrc');
const { findModsDir } = require('./lib/modsdir');
const ModManager = require('./lib/modmanager');
const InputWatch = require('./lib/inputwatch');
const GameWatch = require('./lib/gamewatch');
const { createCloseWithGame } = require('./lib/closewithgame');
const { ProcStats } = require('./lib/procstats');
const Relay = require('./lib/relay'); // spectate: share / watch Link files over HTTP
let procLast = null; // Darktide CPU / memory, read by the app (lib/procstats.js)
const proc = new ProcStats((s) => { procLast = s; send('proc', s); });
let gameState = { running: false };

const DT_DIR = path.join(process.env.APPDATA || '', 'Fatshark', 'Darktide');
// Developer previews: QIQ_USERDATA=<dir> keeps settings, reports and the instance lock apart from the real app; QIQ_TAB=<tab> opens that tab.
if (process.env.QIQ_USERDATA) app.setPath('userData', path.resolve(process.env.QIQ_USERDATA));
const FIXTURE = process.env.QIQ_FIXTURE ? path.resolve(process.env.QIQ_FIXTURE) : null;
const FAST_FILE = FIXTURE ? path.join(FIXTURE, 'fast.txt') : path.join(DT_DIR, 'qiq_companion_fast.txt');
const SLOW_FILE = FIXTURE ? path.join(FIXTURE, 'slow.json') : path.join(DT_DIR, 'qiq_companion_slow.json');
const PATH_FILE = FIXTURE ? path.join(FIXTURE, 'path.json') : path.join(DT_DIR, 'qiq_companion_path.json');
const FAST_MS = 33;
const SLOW_MS = 250;
const STALE_MS = 3000;

let win = null;
let settings = null;
const settingsPath = () => path.join(app.getPath('userData'), 'settings.json');

function loadSettings() {
  const defaults = { bounds: null, alwaysOnTop: false, modsDir: null, mapViewerDir: null, tab: 'mission', options: {}, relay: {} };
  try { settings = Object.assign(defaults, JSON.parse(fs.readFileSync(settingsPath(), 'utf8'))); } catch (e) { settings = defaults; }
}
function saveSettings() {
  try { fs.mkdirSync(path.dirname(settingsPath()), { recursive: true }); fs.writeFileSync(settingsPath(), JSON.stringify(settings, null, 2)); } catch (e) { /* not fatal */ }
}
const modsDir = () => findModsDir(settings.modsDir);

function initialBounds() {
  const displays = screen.getAllDisplays();
  const b = settings.bounds;
  if (b && displays.some((d) => { const a = d.workArea; return b.x < a.x + a.width && b.x + b.width > a.x && b.y < a.y + a.height && b.y + b.height > a.y; })) return b;
  const primary = screen.getPrimaryDisplay();
  const target = displays.filter((d) => d.id !== primary.id).sort((a, c) => c.bounds.x - a.bounds.x)[0] || primary;
  return Object.assign({}, target.workArea);
}

function createWindow() {
  const b = initialBounds();
  win = new BrowserWindow({
    x: b.x, y: b.y, width: b.width, height: b.height, minWidth: 1280, minHeight: 720, frame: false,
    backgroundColor: '#d4d0c8', title: 'QIQ Companion', alwaysOnTop: !!settings.alwaysOnTop, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.show());
  const remember = () => { if (!win || win.isMinimized() || win.isMaximized()) return; settings.bounds = win.getBounds(); saveSettings(); };
  win.on('moved', remember); win.on('resized', remember); win.on('closed', () => { win = null; });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
}

const send = (ch, p) => { if (win && !win.isDestroyed()) win.webContents.send(ch, p); };

// ------------------------------------------------------------------ file watchers
const { ReportRecorder } = require('./lib/report');
const reports = new ReportRecorder(path.join(app.getPath('userData'), 'reports')); // after-game reports (lib/report.js)
let model = new Model({ pacingStore: path.join(app.getPath('userData'), 'pacing_learned.json') }); // measured horde/special intervals (clientpacing.js)
let slow = null, slowMtime = 0, fastMtime = 0, lastFastAt = 0, status = '';
function readIf(file, last, cb) {
  fs.stat(file, (err, st) => {
    if (err) return cb(err, null, last);
    if (st.mtimeMs === last && !FIXTURE) return cb(null, null, last, st);
    fs.readFile(file, 'utf8', (e2, text) => cb(e2, e2 ? null : text, st.mtimeMs, st));
  });
}
// ------------------------------------------------------------------ spectate (lib/relay.js)
// remote = { base, key } while watching a friend: the three Link files come from their share instead of
// %APPDATA%. Reports are not recorded while watching (they would be filed as your own missions).
let remote = null, share = null, shareError = null, remoteError = null;
const inflight = { fast: false, slow: false, path: false };
const LOCAL = { fast: () => FAST_FILE, slow: () => SLOW_FILE, path: () => PATH_FILE };
function src(kind, file, last, cb) {
  if (!remote) return readIf(file, last, cb);
  if (inflight[kind]) return; // one request per file at a time
  inflight[kind] = true;
  Relay.fetchRemote(remote.base, remote.key, kind, last, (err, text, m, st) => {
    inflight[kind] = false; remoteError = err ? String(err.message || err) : null; cb(err, text, m, st);
  });
}
function relayState() {
  const r = settings.relay || {};
  return { sharing: !!share, port: r.port || Relay.DEFAULT_PORT, key: r.key || null, addrs: Relay.lanAddresses(), shareError,
    watchers: share ? share.clients() : [], watching: remote ? remote.base : null, watchAddr: r.watchAddr || '', watchKey: r.watchKey || '', remoteError };
}
const sendRelay = () => send('relay', relayState());
function resetFeed() {
  slow = null; slowMtime = 0; fastMtime = 0; pathMtime = 0; gamePath = null; status = '';
  model = new Model({ pacingStore: path.join(app.getPath('userData'), 'pacing_learned.json') });
}
async function setShare(on) {
  settings.relay = settings.relay || {};
  if (share) { await share.close(); share = null; }
  shareError = null;
  if (on) {
    if (!settings.relay.key) settings.relay.key = Relay.newKey();
    share = Relay.startShare({ port: settings.relay.port || Relay.DEFAULT_PORT, key: settings.relay.key, files: { fast: FAST_FILE, slow: SLOW_FILE, path: PATH_FILE } },
      (e) => { shareError = String(e.message || e); share = null; sendRelay(); });
  }
  settings.relay.share = !!on; saveSettings(); sendRelay(); return relayState();
}
function setWatch(addr, key) {
  settings.relay = settings.relay || {};
  const base = addr ? Relay.normalizeAddr(addr) : null;
  if (addr && (!base || !key)) return Object.assign(relayState(), { error: 'need address (ip:port) and key' });
  remote = base ? { base, key: String(key) } : null;
  if (base) { settings.relay.watchAddr = String(addr); settings.relay.watchKey = String(key); saveSettings(); }
  remoteError = null; resetFeed(); sendRelay(); return relayState();
}
let pathMtime = 0, gamePath = null;
function pollPath() {
  src('path', PATH_FILE, pathMtime, (err, text, m) => {
    if (text == null) return;
    const v = parseSlow(text); if (!v || !Array.isArray(v.segments)) return;
    pathMtime = m; gamePath = v; send('path', gamePath);
  });
}
function pollSlow() {
  pollPath();
  src('slow', SLOW_FILE, slowMtime, (err, text, m) => {
    if (text == null) return;
    const v = parseSlow(text); if (!v) return; // half written: next poll
    slowMtime = m; slow = v; send('slow', slow);
  });
}
let fixtureClock = 0;
function pollFast() {
  const file = FIXTURE && fixtureClock > 1 && fs.existsSync(path.join(FIXTURE, 'fast_b.txt')) ? path.join(FIXTURE, 'fast_b.txt') : FAST_FILE;
  src('fast', file, fastMtime, (err, text, m, st) => {
    const now = Date.now();
    if (text != null) {
      const f = parseFast(text);
      if (f) {
        if (FIXTURE) { fixtureClock += FAST_MS / 1000; f.t = (f.t || 0) + fixtureClock; f.counters.dmg = (f.counters.dmg || 0) + fixtureClock * 1300; }
        fastMtime = m; lastFastAt = now;
        let view = null;
        try { model.ingest(f, slow); view = model.view(); send('frame', { f, v: view }); } catch (e) { send('frame', { f, v: { error: String(e && e.stack || e), units: [], breeds: [], specials: [], bosses: [], counts: { total: 0 }, dps: {}, log: [], hist: [], feed: [], near: [], objectives: [], path: {}, medicae: [], pulses: [] } }); }
        try { if (view) view.proc = remote ? null : procLast; if (!remote) reports.ingest(f, slow, view); } catch (e) { /* report is optional */ }
      }
    }
    const s = err ? 'nofile' : (FIXTURE || (st && now - st.mtimeMs < STALE_MS)) ? 'linked' : 'stale';
    if (s !== status) { status = s; send('status', s); }
  });
}

// ------------------------------------------------------------------ IPC
function wireIpc() {
  ipcMain.handle('win:minimize', () => win && win.minimize());
  ipcMain.handle('win:toggleMax', () => { if (win) win.isMaximized() ? win.unmaximize() : win.maximize(); });
  ipcMain.handle('win:close', () => win && win.close());
  ipcMain.handle('win:alwaysOnTop', (_e, on) => { settings.alwaysOnTop = !!on; saveSettings(); if (win) win.setAlwaysOnTop(!!on); return settings.alwaysOnTop; });
  ipcMain.handle('settings:get', () => ({ alwaysOnTop: settings.alwaysOnTop, tab: process.env.QIQ_TAB || settings.tab, options: process.env.QIQ_MAP_ROTATE ? Object.assign({}, settings.options, { mapRotate: true }) : settings.options, modsDir: modsDir(), files: [FAST_FILE, SLOW_FILE], version: app.getVersion(), fixture: !!FIXTURE }));
  ipcMain.handle('settings:tab', (_e, t) => { settings.tab = String(t || 'mission'); saveSettings(); });
  ipcMain.handle('settings:option', (_e, k, v) => {
    if (typeof k !== 'string' || !/^[a-zA-Z0-9_.]+$/.test(k)) return false;
    settings.options[k] = v; saveSettings(); return true;
  });
  ipcMain.handle('map:get', (_e, mission) => loadMap(mission, { mapViewerDir: settings.mapViewerDir, modsDir: modsDir() }));
  ipcMain.handle('state:status', () => status);
  ipcMain.handle('state:slow', () => slow);
  ipcMain.handle('state:path', () => gamePath);
  ipcMain.handle('state:game', () => gameState);
  ipcMain.handle('reports:list', () => reports.list());
  ipcMain.handle('reports:read', (_e, name) => reports.read(name));
  ipcMain.handle('reports:summaries', () => reports.summaries());
  ipcMain.handle('reports:current', () => reports.cur ? Object.assign({}, reports.cur, { live: true }) : null);
  ipcMain.handle('mods:list', () => ModManager.list(modsDir()));
  ipcMain.handle('mods:install', (_e, zip) => ModManager.install(modsDir(), String(zip || '')));
  ipcMain.handle('mods:pickZip', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Choose a mod zip', filters: [{ name: 'Zip', extensions: ['zip'] }], properties: ['openFile'] });
    return r.canceled || !r.filePaths[0] ? null : ModManager.install(modsDir(), r.filePaths[0]);
  });
  ipcMain.handle('mods:pickFolder', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Choose your Darktide mods folder', properties: ['openDirectory'] });
    if (!r.canceled && r.filePaths[0]) { settings.modsDir = r.filePaths[0]; saveSettings(); }
    return modsDir();
  });
  ipcMain.handle('relay:get', () => relayState());
  ipcMain.handle('relay:share', (_e, on) => setShare(!!on));
  ipcMain.handle('relay:watch', (_e, addr, key) => setWatch(addr ? String(addr) : '', key ? String(key) : ''));
  ipcMain.handle('mods:openFolder', () => { const d = modsDir(); if (d) shell.openPath(d); });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    loadSettings(); wireIpc(); createWindow();
    setInterval(pollFast, FAST_MS); setInterval(pollSlow, SLOW_MS); pollSlow();
    if (settings.relay && settings.relay.share && !process.env.QIQ_SHOT) setShare(true);
    if (process.env.QIQ_WATCH) { const [a, k] = process.env.QIQ_WATCH.split(' '); setWatch(a, k); } // developer check: QIQ_WATCH="ip:port key"
    setInterval(() => { if (share || remote) sendRelay(); }, 2000);
    // Close with Darktide (Window menu, option closeWithGame, on by default); never while watching a friend.
    const closeWithGame = createCloseWithGame({
      enabled: () => settings.options.closeWithGame !== false && !remote,
      onClose: () => { try { reports.finish(); } catch (e) { /* report stays unsaved */ } app.quit(); },
    });
    if (!process.env.QIQ_SHOT) GameWatch.start((s) => { gameState = s; send('game', s); proc.watch(s.running ? s.pid : null); closeWithGame.update(s); });
    app.on('before-quit', () => proc.stop());
    if (process.env.QIQ_SHOT) setTimeout(() => send('input', { down: ['W', 'Shift', 'M1'], counts: { W: 412, A: 220, S: 96, D: 240, Space: 61, Shift: 133, M1: 1210, M2: 388, Q: 14, F: 9, G: 6, Ctrl: 31, R: 44, E: 120 }, per_min: 284 }), 1500);
    if (settings.options.inputPanel !== false && !process.env.QIQ_SHOT) { const r = InputWatch.start((s) => send('input', s)); if (!r.ok) send('input', { error: r.reason }); }
    // Developer check: QIQ_SHOT=<png> renders the window and exits.
    const shot = process.env.QIQ_SHOT;
    if (shot) {
      const [sw, sh] = String(process.env.QIQ_SHOT_SIZE || '1920x1080').split('x').map(Number);
      win.setBounds({ x: 0, y: 0, width: sw || 1920, height: sh || 1080 });
      setTimeout(async () => {
        // QIQ_DUMP=<json>: also write each Mission panel's box and state (developer check of the packed layout)
        if (process.env.QIQ_DUMP) {
          try {
            const d = await win.webContents.executeJavaScript(`[...document.querySelectorAll('#pack > fieldset[data-panel]')].map((el) => ({ p: el.dataset.panel, hidden: el.hidden, rot: el.classList.contains('rot-off'), x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight })).concat([{ pack: window.__packDebug, hud: window.QIQHud && { on: QIQHud.state.on, last: QIQHud.state.lastStep, shown: [...QIQHud.state.shown.keys()], urg: QIQHud.state.urgency, err: window.__hudErr, fits: window.__fitsLog, fitsAll: QIQPack.fits([...document.querySelectorAll('#pack > fieldset[data-panel]')].map((e) => e.dataset.panel)), fitsCore: QIQPack.fits(['map','squad','vitals','alerts','next']) } }])`);
            fs.writeFileSync(process.env.QIQ_DUMP, JSON.stringify(d, null, 1));
          } catch (e) { fs.writeFileSync(process.env.QIQ_DUMP, String(e && e.stack || e)); }
        }
        const img = await win.webContents.capturePage(); fs.writeFileSync(shot, img.toPNG()); app.exit(0);
      }, Number(process.env.QIQ_SHOT_DELAY || 3500));
    }
  });
  app.on('window-all-closed', () => app.quit());
}
