// Top-down map, north up. The floor plan for the current height band is drawn once into an
// offscreen canvas in world space and only re-drawn when the band or zoom changes; each frame
// just blits it and draws the markers.
'use strict';

(function () {
  const CLS_COLOR = { special: '#d00000', armored: '#d00000', monster: '#800000', captain: '#800000', elite: '#e07000', ogryn: '#e07000', roamer: '#606060', horde: '#909090', excluded: '#800080', other: '#4060a0' };
  const CLS_R = { special: 4.5, armored: 4.5, monster: 6.5, captain: 6, elite: 3.5, ogryn: 4.5, roamer: 2.6, horde: 2.2, excluded: 3, other: 2.6 };
  const POI = { chest: '#c08a3e', medicae: '#5fd06a', pickup: '#9aa', grimoire: '#b04ad0', scripture: '#d0c04a', martyr_skull: '#e0e0e0', objective: '#4aa0ff', luggable: '#4aa0ff', side_mission: '#d0c04a', hazard: '#ff5050' };
  const SLOT_COLOR = ['#ffd700', '#1e6fd9', '#1e6fd9', '#1e6fd9', '#1e6fd9'];

  function drawFloor(ctx, map, toS, lo, hi) {
    const t = map.tris;
    for (let i = 0; i < t.length; i += 9) {
      const z = (t[i + 2] + t[i + 5] + t[i + 8]) / 3;
      const lit = z >= lo && z <= hi, below = !lit && z < lo && z > lo - 8;
      if (!lit && !below) continue;
      const a = toS(t[i], t[i + 1]), b = toS(t[i + 3], t[i + 4]), c = toS(t[i + 6], t[i + 7]);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.closePath();
      if (lit) { const k = Math.max(0, Math.min(1, (z - lo) / (hi - lo))); const v = 222 + k * 33 | 0; ctx.fillStyle = `rgb(${v},${v},${v - 6})`; ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.6; ctx.stroke(); } else ctx.fillStyle = '#a7a39b';
      ctx.fill();
    }
    const e = map.edges;
    ctx.strokeStyle = '#404040'; ctx.lineWidth = 1; ctx.beginPath();
    for (let i = 0; i < e.length; i += 6) {
      const z = (e[i + 2] + e[i + 5]) / 2; if (z < lo || z > hi) continue;
      const a = toS(e[i], e[i + 1]), b = toS(e[i + 3], e[i + 4]); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
    }
    ctx.stroke();
  }

  class MapView {
    constructor(canvas, floorsEl) {
      this.cv = canvas; this.ctx = canvas.getContext('2d'); this.floorsEl = floorsEl;
      this.map = null; this.ppm = 4; this.band = null; this.layer = null; this.bandOffset = 0;
    }
    setMap(map) { this.map = map && map.ok ? map : null; this.layer = null; this.band = null; this.cache = null; this.zc = null; this.thumbsFor = null; }
    setRotate(on) { this.rotate = !!on; }
    atDistance(d) { const gp = this.gamePath; if (!gp) return null; for (let i = 1; i < gp.pts.length; i++) if (gp.cum[i] >= d) { const k = (d - gp.cum[i - 1]) / ((gp.cum[i] - gp.cum[i - 1]) || 1); const a = gp.pts[i - 1], b = gp.pts[i]; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; } return null; }
    // The game's main path for this run (qiq_companion_path.json). Triangle travel distances are the
    // closest-point projection onto it, the client-side method (EngineOptimized.closest_pos_at_main_path
    // via MainPathQueries.closest_position); the server additionally assigns rooms by nav group, so a
    // split line can differ on a host. Computed lazily per triangle and cached.
    setGamePath(gp) {
      this.gamePath = null; this.triD = null;
      if (!gp || !Array.isArray(gp.segments)) return;
      const pts = []; for (const seg of gp.segments) for (let i = 0; i + 2 < seg.length; i += 3) pts.push([seg[i], seg[i + 1], seg[i + 2]]);
      if (pts.length < 2) return;
      const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
      this.gamePath = { pts, cum, total: cum[cum.length - 1] };
    }
    travel(x, y, z) {
      const gp = this.gamePath; if (!gp) return null; const P = gp.pts; let best = 1e18, at = 0;
      for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i]; const vx = b[0] - a[0], vy = b[1] - a[1], vz = b[2] - a[2]; const L2 = vx * vx + vy * vy + vz * vz || 1;
        const t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (y - a[1]) * vy + (z - a[2]) * vz) / L2)); const dx = x - (a[0] + vx * t), dy = y - (a[1] + vy * t), dz = z - (a[2] + vz * t); const d = dx * dx + dy * dy + dz * dz;
        if (d < best) { best = d; at = gp.cum[i - 1] + Math.sqrt(L2) * t; } }
      return at;
    }
    zoom(dir) { this.ppm = Math.max(1, Math.min(14, this.ppm * (dir > 0 ? 1.25 : 0.8))); this.layer = null; }
    resize() {
      const r = this.cv.getBoundingClientRect(); const k = window.devicePixelRatio || 1;
      const w = Math.round(r.width * k), h = Math.round(r.height * k);
      if (w !== this.cv.width || h !== this.cv.height) { this.cv.width = w; this.cv.height = h; }
      this.k = k; this.w = r.width; this.h = r.height;
    }
    buildLayer(lo, hi) {
      const m = this.map; const [[x0, y0], [x1, y1]] = m.bounds; const ppm = this.ppm;
      const pad = 4; const W = Math.ceil((x1 - x0 + pad * 2) * ppm), H = Math.ceil((y1 - y0 + pad * 2) * ppm);
      const scale = Math.min(1, 8192 / Math.max(W, H));
      const c = document.createElement('canvas'); c.width = Math.ceil(W * scale); c.height = Math.ceil(H * scale);
      const g = c.getContext('2d'); g.scale(scale, scale);
      const ox = x0 - pad, oy = y1 + pad;
      drawFloor(g, m, (x, y) => [(x - ox) * ppm, (oy - y) * ppm], lo, hi);
      this.layer = { c, ox, oy, scale };
    }
    thumbs(z) {
      if (!this.floorsEl) return;
      this.floorsEl.innerHTML = '';
      if (!this.map) return;
      for (const [name, dz] of [['above', 5], ['this floor', 0], ['below', -5], ['below 2', -10]]) {
        const d = document.createElement('div'); if (dz === 0) d.className = 'on';
        const c = document.createElement('canvas'); c.width = 150; c.height = 110; d.appendChild(c);
        const s = document.createElement('span'); s.textContent = name; d.appendChild(s);
        d.addEventListener('click', () => { this.bandOffset = dz; this.layer = null; });
        this.floorsEl.appendChild(d);
        const g = c.getContext('2d'); g.fillStyle = '#c0bdb5'; g.fillRect(0, 0, 150, 110);
        const cx = this.me ? this.me.x : 0, cy = this.me ? this.me.y : 0;
        drawFloor(g, this.map, (X, Y) => [75 + (X - cx) * 0.8, 55 - (Y - cy) * 0.8], z - 2 + dz, z + 3 + dz);
        g.fillStyle = '#c00000'; g.fillRect(73, 53, 4, 4);
      }
    }
    draw(frame, view) {
      this.resize();
      const g = this.ctx; g.setTransform(this.k, 0, 0, this.k, 0, 0);
      g.fillStyle = '#c0bdb5'; g.fillRect(0, 0, this.w, this.h);
      const me = frame && frame.me; this.me = me;
      if (!me || me.x == null) { g.fillStyle = '#000'; g.font = '12px Tahoma'; g.fillText(this.map ? 'no position yet' : 'no floor plan for this mission', 12, 40); return; }
      const ppm = this.ppm; const cx = me.x, cy = me.y;
      // Always centred on you. rotate = turn with your view (your heading points up), else north up.
      const rot = this.rotate && me.h != null ? me.h * Math.PI / 180 : 0;
      const cr = Math.cos(rot), sr = Math.sin(rot);
      const toS = (x, y) => { const dx = (x - cx) * ppm, dy = -(y - cy) * ppm; return [this.w / 2 + dx * cr + dy * sr, this.h / 2 - dx * sr + dy * cr]; };
      const hdg = (h) => (h || 0) - (rot * 180 / Math.PI);
      if (this.map) {
        // Hysteresis: keep the floor until the feet are 1.5 m away from its reference height,
        // so stairs and slopes do not rebuild the layer every frame. Layers are cached per band.
        if (this.zc == null || Math.abs(me.z - this.zc) > 1.5) { this.zc = Math.round(me.z); this.layer = null; this.thumbsFor = null; }
        const band = [this.zc - 2 + this.bandOffset, this.zc + 3 + this.bandOffset];
        if (!this.layer) {
          const key = band[0] + '|' + this.ppm;
          this.cache = this.cache || new Map();
          if (this.cache.has(key)) this.layer = this.cache.get(key);
          else { this.buildLayer(band[0], band[1]); this.cache.set(key, this.layer); if (this.cache.size > 6) this.cache.delete(this.cache.keys().next().value); }
          this.band = band;
        }
        if (this.thumbsFor !== this.zc) { this.thumbsFor = this.zc; this.thumbs(this.zc); }
        const L = this.layer;
        g.imageSmoothingEnabled = !!rot;
        g.save(); g.translate(this.w / 2, this.h / 2); g.rotate(-rot);
        g.drawImage(L.c, (L.ox - cx) * ppm, (cy - L.oy) * ppm, L.c.width / L.scale, L.c.height / L.scale);
        g.restore();
        g.strokeStyle = '#006400'; g.lineWidth = 2; g.setLineDash([6, 4]);
        if (this.gamePath) { g.setLineDash([]); g.lineWidth = 3; g.beginPath(); this.gamePath.pts.forEach((q, i) => { const s = toS(q[0], q[1]); i ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1]); }); g.stroke(); }
        else for (const seg of this.map.path) { g.beginPath(); seg.forEach((q, i) => { const s = toS(q[0], q[1]); i ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1]); }); g.stroke(); }
        g.setLineDash([]);
        for (const q of this.map.pois) {
          if (q.p[2] < this.band[0] - 1 || q.p[2] > this.band[1] + 1) continue;
          const s = toS(q.p[0], q.p[1]); g.fillStyle = POI[q.c] || '#888'; g.fillRect(s[0] - 3, s[1] - 3, 6, 6); g.strokeStyle = '#000'; g.lineWidth = 1; g.strokeRect(s[0] - 3, s[1] - 3, 6, 6);
        }
      }
      // grid scale bar
      g.fillStyle = '#000'; g.fillRect(this.w - 140, this.h - 40, 20 * ppm, 3); g.font = '10px Tahoma'; g.fillText('20 m', this.w - 140, this.h - 44);
      const band = this.band || [me.z - 2, me.z + 3];
      // minions: horde first, bosses last
      const order = { horde: 0, roamer: 1, other: 1, excluded: 1, elite: 2, ogryn: 2, special: 3, armored: 3, captain: 4, monster: 4 };
      const units = (view && view.units) || [];
      units.sort((a, b) => (order[a.cls] || 0) - (order[b.cls] || 0));
      g.font = '10px Tahoma';
      for (const u of units) {
        const s = toS(u.x, u.y); if (s[0] < -10 || s[1] < -10 || s[0] > this.w + 10 || s[1] > this.h + 10) continue;
        const off = u.z < band[0] - 1 || u.z > band[1] + 1;
        g.globalAlpha = off ? 0.35 : 1;
        if (u.rings) for (const [r, kind] of u.rings) { g.save(); g.setLineDash(kind === 'close' || kind === 'alert' ? [] : [4, 3]); g.strokeStyle = kind === 'blast' || kind === 'close' ? 'rgba(200,0,0,0.85)' : 'rgba(150,0,150,0.8)'; g.lineWidth = 1.3; g.beginPath(); g.arc(s[0], s[1], r * ppm, 0, 7); g.stroke(); g.restore(); }
        g.fillStyle = CLS_COLOR[u.cls] || '#888'; g.beginPath(); g.arc(s[0], s[1], CLS_R[u.cls] || 2.5, 0, 7); g.fill();
        g.strokeStyle = '#000'; g.lineWidth = 1; g.stroke();
        if (u.label) { g.fillStyle = '#000'; g.fillText(u.label, s[0] + 7, s[1] + 3); }
        g.globalAlpha = 1;
      }
      // respawn split lines: triangles whose travel distance is within 0.8 m of a threshold
      // (beacon distance - 25 m); the next one red, later ones orange
      if (this.gamePath && this.map && view.path && view.path.beacons && view.path.beacons.length) {
        const thr = view.path.beacons.map((b) => b - 25);
        const next = view.path.nextBeacon != null ? view.path.nextBeacon - 25 : null;
        const t = this.map.tris; const n = t.length / 9;
        if (!this.triD || this.triD.length !== n) this.triD = new Float32Array(n).fill(NaN);
        let budget = 4000;
        const R2 = (Math.max(this.w, this.h) / ppm) ** 2;
        for (let i = 0; i < n; i++) {
          const o = i * 9; const x = (t[o] + t[o + 3] + t[o + 6]) / 3, y = (t[o + 1] + t[o + 4] + t[o + 7]) / 3, z = (t[o + 2] + t[o + 5] + t[o + 8]) / 3;
          if ((x - cx) ** 2 + (y - cy) ** 2 > R2 || z < band[0] - 1 || z > band[1] + 1) continue;
          let d = this.triD[i]; if (Number.isNaN(d)) { if (budget-- <= 0) continue; d = this.triD[i] = this.travel(x, y, z); }
          for (const th of thr) {
            if (Math.abs(d - th) < 0.8) { const a = toS(t[o], t[o + 1]), b = toS(t[o + 3], t[o + 4]), c = toS(t[o + 6], t[o + 7]);
              g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.closePath(); g.fillStyle = th === next ? 'rgba(200,0,0,0.85)' : 'rgba(230,120,0,0.6)'; g.fill(); }
          }
        }
        for (const b of view.path.beacons) { const pt = this.atDistance(b); if (pt) { const s = toS(pt[0], pt[1]); g.fillStyle = '#606060'; g.fillRect(s[0] - 4, s[1] - 4, 8, 8); g.fillStyle = '#000'; g.font = 'bold 10px Tahoma'; g.fillText('R ' + Math.round(b) + 'm', s[0] + 6, s[1] - 4); } }
      }
      // spawn plan markers (host: exact) and twins candidates with their live chance
      g.font = 'bold 10px Tahoma';
      for (const p of view.plan || []) {
        let x = p.x, y = p.y;
        if (x == null && p.spawn_td != null) { const pt = this.atDistance(p.spawn_td); if (pt) { x = pt[0]; y = pt[1]; } }
        if (x == null) continue; const s = toS(x, y);
        g.fillStyle = '#800000'; g.beginPath(); g.moveTo(s[0], s[1] - 8); g.lineTo(s[0] + 8, s[1]); g.lineTo(s[0], s[1] + 8); g.lineTo(s[0] - 8, s[1]); g.closePath(); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke();
        g.fillStyle = '#000'; g.fillText(`${(view.breedName && view.breedName(p.breed)) || p.breed || p.kind} 100%`, s[0] + 10, s[1] + 4);
        if (p.trigger != null) { const tp = this.atDistance(p.trigger); if (tp) { const q = toS(tp[0], tp[1]); g.strokeStyle = '#800000'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(s[0], s[1]); g.stroke(); g.setLineDash([]); } }
      }
      for (const tw of view.twins || []) {
        if (tw.x == null || (tw.p === 0 && tw.passed)) continue; const s = toS(tw.x, tw.y);
        g.globalAlpha = tw.p > 0 ? 1 : 0.4; g.fillStyle = '#a000a0'; g.fillRect(s[0] - 6, s[1] - 6, 12, 12); g.strokeStyle = '#fff'; g.strokeRect(s[0] - 6, s[1] - 6, 12, 12);
        g.fillStyle = '#000'; g.fillText(`twins ${(tw.p * 100).toFixed(tw.p < 0.1 ? 1 : 0)}%`, s[0] + 9, s[1] + 4); g.globalAlpha = 1;
      }
      // ability areas: live force fields (A lines) and recent ability uses (model pulses)
      const circ = (x, y, r, fill, stroke, dash, label) => {
        const s = toS(x, y); g.beginPath(); g.arc(s[0], s[1], r * ppm, 0, 7);
        if (fill) { g.fillStyle = fill; g.fill(); }
        g.setLineDash(dash || []); g.strokeStyle = stroke; g.lineWidth = 2; g.stroke(); g.setLineDash([]);
        if (label) { g.fillStyle = '#000'; g.font = '10px Tahoma'; g.fillText(label, s[0] + r * ppm * 0.72, s[1] - r * ppm * 0.72); }
      };
      // coherency zones (radius per player from the Link, QIangIQsCoherencyZone method) and links to you
      if (this.showCoherency !== false) {
        const mySlot = view.mySlot;
        const players = (frame.team || []).map((p) => ({ slot: p.slot, x: p.x, y: p.y, coherent: p.coherent }));
        if (mySlot != null) players.push({ slot: mySlot, x: me.x, y: me.y, coherent: true, me: true });
        for (const p of players) {
          const q = (frame.slots || {})[p.slot] || {};
          if (p.x == null || !q.coh_r) continue;
          circ(p.x, p.y, q.coh_r, p.coherent ? 'rgba(0,128,0,0.07)' : 'rgba(176,0,0,0.05)', p.coherent ? '#2e8b57' : '#b00000', [2, 3], null);
          if (!p.me && p.coherent) { const a = toS(me.x, me.y), b = toS(p.x, p.y); g.strokeStyle = '#2e8b57'; g.lineWidth = 1.5; g.setLineDash([1, 3]); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); g.setLineDash([]); }
        }
      }
      for (const f of frame.fields || []) {
        const who = f.slot != null ? ((view.names && view.names[f.slot]) || 'slot ' + f.slot) : '';
        if (f.kind === 'dome') circ(f.x, f.y, 6, 'rgba(10,36,106,0.18)', '#0a246a', null, `dome ${who} ${f.left != null ? f.left.toFixed(0) + 's' : ''}`);
        else { const s = toS(f.x, f.y); g.save(); g.translate(s[0], s[1]); g.rotate(hdg(f.h) * Math.PI / 180); g.fillStyle = '#0a246a'; g.fillRect(-3 * ppm, -2, 6 * ppm, 4); g.restore(); g.fillStyle = '#000'; g.fillText(`${f.kind} ${who}`, s[0] + 8, s[1] - 6); }
      }
      const now = frame.t;
      for (const p of view.pulses || []) {
        g.globalAlpha = Math.max(0.15, 1 - (now - p.t) / p.s);
        if (p.r) circ(p.x, p.y, p.r, 'rgba(0,100,0,0.12)', '#006400', [5, 3], `${p.label} ${p.r} m`);
        else circ(p.x, p.y, 2, null, '#006400', [3, 3], p.label);
        g.globalAlpha = 1;
      }
      const tri = (x, y, h, col, lab) => {
        const s = toS(x, y); g.save(); g.translate(s[0], s[1]); g.rotate(hdg(h) * Math.PI / 180);
        g.beginPath(); g.moveTo(0, -9); g.lineTo(6, 6); g.lineTo(-6, 6); g.closePath(); g.fillStyle = col; g.fill(); g.strokeStyle = '#000'; g.stroke(); g.restore();
        if (lab) { g.fillStyle = '#000'; g.font = 'bold 10px Tahoma'; g.fillText(lab, s[0] + 9, s[1] + 4); }
      };
      for (const p of frame.team || []) if (p.x != null) tri(p.x, p.y, p.h, SLOT_COLOR[p.slot] || '#4fc3f7', (view.names && view.names[p.slot]) || String(p.slot));
      tri(me.x, me.y, me.h, SLOT_COLOR[0], 'you');
    }
  }

  window.QMap = { MapView, CLS_COLOR };
})();
