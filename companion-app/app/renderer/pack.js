// Packed layout for the mission view: no fixed columns. Every panel gets a width in grid units
// (one or two choices) and its natural content height (capped). Panels are placed one by one where the
// skyline is lowest (least empty space under them), then every panel is stretched down to the panel
// below it or the window bottom, so gaps become extra table rows instead of empty grey.
'use strict';
(function () {
  const U = 48; // grid units across the window
  const GAP = 4;
  // w: allowed widths in units (1 unit = width/48, 40 px at 1920); max: natural height cap in px
  const CFG = {
    map: { fixed: { x: 15, w: 19 }, h: (H) => Math.round(Math.max(380, H * 0.56)) }, // back to the taller map now that panels take turns
    vitals: { w: [15], keep: true, pin: 1 }, alerts: { w: [15], keep: true, pin: 2 },
    ch_hp: { w: [14, 19], max: 190 }, ch_dmg: { w: [14, 19], max: 190 }, ch_dps: { w: [14, 19], max: 190 }, ch_enemies: { w: [14, 19], max: 190 },
    squad: { w: [15], keep: true, pin: 0 }, loadout: { w: [15], keep: true }, self: { w: [15] },
    specials: { w: [14], max: 190 }, bosses: { w: [14], max: 110 }, next: { w: [14, 19], max: 230 }, cap: { w: [14], max: 200 },
    progress: { w: [19], max: 200 }, events: { w: [10, 14], max: 170 }, plan: { w: [9, 14], max: 190 },
    counts: { w: [14], max: 90 }, caps: { w: [14, 19], max: 150 }, aidirector: { w: [14, 19], max: 210 },
    buffs: { w: [8], max: 240 }, stats: { w: [7], max: 240 }, scoreboard: { w: [14, 19], max: 140 },
    director: { w: [8], max: 330 }, input: { w: [11], h: () => 176 }, breeds: { w: [8, 10], max: 300 },
    trends: { w: [7], max: 330 }, log: { w: [7, 9], max: 320 }, near: { w: [7, 9], max: 420 },
    kills: { w: [7, 9], max: 240 },
  };
  const SCALES = [1, 0.85, 0.72, 0.6, 0.5, 0.4, 0.3, 0];
  // One packing pass. scale shrinks every capped natural height (never below MIN_H) so more panels fit.
  const MIN_H = 64;
  function pack(nat, H, scale) {
    const sky = new Array(U).fill(0); const placed = [];
    for (const n of nat) {
      if (!n.c.fixed) continue;
      const { x, w } = n.c.fixed; placed.push({ el: n.el, c: n.c, x, w, y: 0, h: n.h, grow: false });
      for (let i = x; i < x + w; i++) sky[i] = n.h + GAP;
    }
    for (const n of nat) {
      if (n.c.fixed) continue;
      let best = null;
      n.ws.forEach((w, k) => {
        const h = n.c.keep ? n.hs[k] : Math.max(MIN_H, Math.round(n.hs[k] * scale)); // keep: squad and loadout never shrink
        for (let x = 0; x + w <= U; x++) {
          let y = 0; for (let i = x; i < x + w; i++) y = Math.max(y, sky[i]);
          let waste = 0; for (let i = x; i < x + w; i++) waste += y - sky[i];
          const score = y + waste * 0.15 + (y + h > H ? 5000 : 0);
          if (!best || score < best.score) best = { x, w, y, h, score };
        }
      });
      placed.push({ el: n.el, c: n.c, x: best.x, w: best.w, y: best.y, h: best.h });
      for (let i = best.x; i < best.x + best.w; i++) sky[i] = best.y + best.h + GAP;
    }
    // a panel overflows when it cannot keep MIN_H inside the window
    const overflow = placed.some((p) => p.el.dataset.panel !== 'map' && p.y + MIN_H > H);
    return { placed, overflow };
  }
  let lastKey = '', lastAt = 0, pending = false;
  const natCache = {}; // panel -> { ws, hs } natural heights from its last layout (a hidden panel cannot be measured)
  const pinOrder = (el) => { const c = CFG[el.dataset.panel]; return c && c.pin != null ? c.pin : c && c.fixed ? -1 : 100; };
  // Would these panels fit without shrinking below 85 % of their natural height? (hud.js asks before showing one)
  function fits(names) {
    const root = document.getElementById('pack'); if (!root || root.offsetParent === null) return null; // not measurable now
    const W = root.clientWidth, H = root.clientHeight; if (W < 200 || H < 200) return null;
    const nat = names.map((n) => {
      const c = CFG[n] || { w: [10] };
      if (c.fixed) return { el: { dataset: { panel: n } }, c, h: c.h(H) };
      const k = natCache[n]; const ws = c.w || [10];
      return { el: { dataset: { panel: n } }, c, ws, hs: k ? k.hs : ws.map(() => (c.h ? c.h(H) : Math.min(c.max || 200, 200))) };
    }).sort((a, b) => ((a.c.pin ?? (a.c.fixed ? -1 : 100)) - (b.c.pin ?? (b.c.fixed ? -1 : 100))));
    // every panel must keep at least 85 % of its natural height (min 64 px) inside the window
    const r = pack(nat, H, 1);
    return r.placed.every((p) => p.c.fixed || p.y + Math.max(64, Math.round(p.h * 0.85)) <= H);
  }

  function natural(el, wpx) {
    const ow = el.style.width, oh = el.style.height;
    el.style.width = wpx + 'px'; el.style.height = 'auto';
    for (const lv of el.querySelectorAll('.lv')) lv.style.flex = 'none';
    const h = el.offsetHeight;
    for (const lv of el.querySelectorAll('.lv')) lv.style.flex = '';
    el.style.width = ow; el.style.height = oh;
    return h;
  }

  function layout(force) {
    const root = document.getElementById('pack'); if (!root || root.offsetParent === null) return;
    const W = root.clientWidth, H = root.clientHeight; if (W < 200 || H < 200) return;
    const unit = (W + GAP) / U;
    const px = (u) => Math.round(u * unit - GAP);
    const panels = [...root.children].filter((el) => el.dataset.panel && !el.hidden && !el.classList.contains('rot-off'))
      // pinned panels (hud.js) first, in a fixed order, so the panels that take turns never move them
      .sort((a, b) => pinOrder(a) - pinOrder(b));
    // natural heights (cheap enough at 1 Hz); skip a repack when nothing moved by more than 12 px
    const nat = panels.map((el) => {
      const c = CFG[el.dataset.panel] || { w: [10] };
      if (c.fixed) return { el, c, h: c.h(H) };
      const ws = c.w || [10];
      const hs = ws.map((w) => (c.h ? c.h(H) : Math.min(c.max || 9999, natural(el, px(w)))));
      natCache[el.dataset.panel] = { ws, hs };
      return { el, c, ws, hs };
    });
    const key = W + 'x' + H + ':' + nat.map((n) => n.el.dataset.panel + (n.hs ? n.hs.map((h) => Math.round(h / 12)).join('/') : '')).join(',');
    if (!force && key === lastKey) return;
    lastKey = key;
    // Shrink the panels' natural heights step by step until every panel keeps MIN_H inside the window.
    // If even the smallest heights do not fit, the pack area scrolls instead of hiding panels below the edge.
    let res = null;
    for (const s of SCALES) { res = pack(nat, H, s); if (!res.overflow) break; }
    const placed = res.placed;
    window.__packDebug = { W, H, scale: SCALES.find((x) => !pack(nat, H, x).overflow), order: nat.map((n) => n.el.dataset.panel + ':' + (n.hs ? n.hs.join('/') : n.h)), placed: placed.map((p) => [p.el.dataset.panel, p.x, p.y, p.w, p.h]) };
    const scroll = res.overflow;
    root.style.overflowY = scroll ? 'auto' : 'hidden'; root.style.overflowX = 'hidden';
    const bottom = scroll ? Math.max(H, ...placed.map((p) => p.y + p.h)) : H;
    // widen each panel to the next panel on its right (or the edge) across its rows
    const sorted = [...placed].sort((a, b) => b.x - a.x);
    for (const p of sorted) {
      if (p.el.dataset.panel === 'map' || p.c.pin != null) continue; // pinned panels keep their size
      let right = U;
      for (const q of placed) if (q !== p && q.x >= p.x + p.w && q.y < p.y + p.h && q.y + q.h > p.y) right = Math.min(right, q.x);
      p.w = right - p.x;
    }
    // stretch each panel down to the next panel below it (or the bottom of the pack area)
    for (const p of placed) {
      if (p.el.dataset.panel === 'map' || p.c.pin != null) continue;
      let below = bottom;
      for (const q of placed) if (q !== p && q.y >= p.y + p.h && q.x < p.x + p.w && q.x + q.w > p.x) below = Math.min(below, q.y - GAP);
      p.h = Math.max(MIN_H, Math.min(below, bottom) - p.y);
    }
    for (const p of placed) {
      const st = p.el.style; st.left = Math.round(p.x * unit) + 'px'; st.top = p.y + 'px'; st.width = px(p.w) + 'px'; st.height = p.h + 'px';
    }
    window.dispatchEvent(new Event('qiq-packed'));
  }

  // The layout is frozen during play so panels never move mid-fight: it is packed on the first frame, on
  // resize, panel toggle, tab switch and a new mission (app.js), never because live data changed.
  let packedOnce = false;
  function schedule(force) {
    if (!force && packedOnce) return;
    if (pending) return;
    pending = true;
    setTimeout(() => { pending = false; packedOnce = true; lastAt = Date.now(); layout(true); }, force ? 0 : 300);
  }
  window.addEventListener('resize', () => schedule(true));
  void lastAt;
  window.QIQPack = { schedule, layout, CFG, fits };
})();
