'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { createCloseWithGame } = require('../lib/closewithgame');

function fakeTimers() {
  const q = [];
  return { q, timers: { setTimeout: (fn) => { const t = { fn, live: true }; q.push(t); return t; }, clearTimeout: (t) => { t.live = false; } }, fire: () => { for (const t of q.splice(0)) if (t.live) t.fn(); } };
}

test('closes after the game exits', () => {
  const ft = fakeTimers(); let closed = 0;
  const w = createCloseWithGame({ enabled: () => true, onClose: () => closed++, timers: ft.timers });
  w.update({ running: true, pid: 1 }); w.update({ running: false });
  assert.strictEqual(w.pending, true); ft.fire(); assert.strictEqual(closed, 1);
});

test('control: app opened without the game does not close', () => {
  const ft = fakeTimers(); let closed = 0;
  const w = createCloseWithGame({ enabled: () => true, onClose: () => closed++, timers: ft.timers });
  w.update({ running: false }); ft.fire(); assert.strictEqual(closed, 0); assert.strictEqual(w.pending, false);
});

test('game back within the grace time cancels the close', () => {
  const ft = fakeTimers(); let closed = 0;
  const w = createCloseWithGame({ enabled: () => true, onClose: () => closed++, timers: ft.timers });
  w.update({ running: true, pid: 1 }); w.update({ running: false }); w.update({ running: true, pid: 2 });
  ft.fire(); assert.strictEqual(closed, 0);
});

test('setting off (or watching a friend) keeps the app open', () => {
  const ft = fakeTimers(); let closed = 0; let on = false;
  const w = createCloseWithGame({ enabled: () => on, onClose: () => closed++, timers: ft.timers });
  w.update({ running: true, pid: 1 }); w.update({ running: false }); ft.fire(); assert.strictEqual(closed, 0);
  on = true; w.update({ running: true, pid: 1 }); w.update({ running: false }); on = false; ft.fire(); assert.strictEqual(closed, 0);
});
