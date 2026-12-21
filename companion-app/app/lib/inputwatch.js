// Live key and mouse state for the Input panel (what NohBoard shows), from a global input hook
// (uiohook-napi, MIT). Runs in the app, not in the game: zero game cost. Nothing is stored or
// written to disk; only the current state, per-key press counts since start and a 60 s press
// rate are kept in memory.
'use strict';

let hook = null;
try { hook = require('uiohook-napi'); } catch (e) { hook = null; }

function start(onChange) {
  if (!hook) return { ok: false, reason: 'uiohook-napi not available' };
  const { uIOhook, UiohookKey } = hook;
  const names = {};
  for (const [name, code] of Object.entries(UiohookKey)) names[code] = name;
  const down = new Set();
  const counts = {};
  const recent = [];
  const wheel = { up: 0, down: 0, t: 0 };
  let dirty = true;
  const press = (k) => { if (!down.has(k)) { down.add(k); counts[k] = (counts[k] || 0) + 1; recent.push(Date.now()); dirty = true; } };
  const release = (k) => { if (down.delete(k)) dirty = true; };
  uIOhook.on('keydown', (e) => press(names[e.keycode] || 'k' + e.keycode));
  uIOhook.on('keyup', (e) => release(names[e.keycode] || 'k' + e.keycode));
  uIOhook.on('mousedown', (e) => press('M' + e.button));
  uIOhook.on('mouseup', (e) => release('M' + e.button));
  uIOhook.on('wheel', (e) => { if (e.rotation < 0) wheel.up++; else wheel.down++; wheel.t = Date.now(); counts[e.rotation < 0 ? 'WheelUp' : 'WheelDown'] = (counts[e.rotation < 0 ? 'WheelUp' : 'WheelDown'] || 0) + 1; recent.push(Date.now()); dirty = true; });
  uIOhook.start();
  const timer = setInterval(() => {
    const now = Date.now();
    while (recent.length && recent[0] < now - 60000) recent.shift();
    const wheelOn = now - wheel.t < 150;
    if (!dirty && !wheelOn) return;
    dirty = false;
    onChange({ down: [...down], counts, per_min: recent.length, wheel: wheelOn ? (wheel.up >= wheel.down ? 'up' : 'down') : null });
    wheel.up = 0; wheel.down = 0;
  }, 33);
  return { ok: true, stop: () => { clearInterval(timer); try { uIOhook.stop(); } catch (e) { /* ignore */ } } };
}

module.exports = { start };
