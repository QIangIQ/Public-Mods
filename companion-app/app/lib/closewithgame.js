// Closes the app after Darktide exits. Armed only once the game has been seen running in this app
// session, so opening the app by hand before the game does not close it. Waits graceMs with the game
// gone (GameWatch polls every 3 s) before closing, and cancels if the game comes back in that time.
'use strict';

function createCloseWithGame({ enabled, onClose, graceMs = 10000, timers = { setTimeout, clearTimeout } }) {
  let seen = false, running = false, timer = null;
  const cancel = () => { if (timer) { timers.clearTimeout(timer); timer = null; } };
  return {
    update(state) {
      running = !!(state && state.running);
      if (running) { seen = true; cancel(); return; }
      if (!seen || timer || !enabled()) return;
      timer = timers.setTimeout(() => {
        timer = null;
        if (!running && enabled()) onClose();
      }, graceMs);
    },
    get armed() { return seen; },
    get pending() { return !!timer; },
  };
}

module.exports = { createCloseWithGame };
