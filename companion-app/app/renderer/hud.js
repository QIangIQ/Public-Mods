// Dynamic HUD for the Mission page (owner 2026-12-01, from a sci-fi HUD wallpaper reference):
//  - pinned panels that never move: map, squad, Vitals (dials), Alerts (tile grid);
//  - every other panel and a few live chart cards take turns in the rest of the screen. High priority panels stay
//    longer, low priority ones cycle faster, and a panel with something urgent (a boss, a horde under 15 s, ...)
//    comes in at once and stays while it is urgent. Panels only change at a rotation step, never mid-step.
// Loaded after app.js (uses its helpers: $, esc, fx, arr, slow, last, settings, Q, tab, names).
'use strict';
(function () {
  const PINNED = new Set(['map', 'squad', 'vitals', 'alerts']);
  const TIER = { high: { dwell: 30, base: 30 }, normal: { dwell: 15, base: 20 }, low: { dwell: 8, base: 10 }, chart: { dwell: 12, base: 16 } };
  const ROT = {
    next: 'high', events: 'high', bosses: 'high', specials: 'high', self: 'high', progress: 'high',
    loadout: 'normal', cap: 'normal', aidirector: 'normal', director: 'normal', plan: 'normal', breeds: 'normal', near: 'normal',
    kills: 'normal', log: 'normal', buffs: 'normal',
    stats: 'low', scoreboard: 'low', counts: 'low', caps: 'low', input: 'low', trends: 'low',
    ch_hp: 'chart', ch_dmg: 'chart', ch_enemies: 'chart', ch_dps: 'chart',
  };
  const STEP_S = 2; // rotation step
  const MIN_SHOWN_S = 5; // an urgent panel may push out a panel only after this long on screen

  const state = { shown: new Map(), lastShown: new Map(), urgency: {}, on: true, lastStep: 0, alerts: {}, lit: {} };

  // ---------------------------------------------------------------- urgency (0 = none, 1..3)
  function urgency(f, v) {
    const u = {};
    const kinds = new Set((v.specials || []).map((s) => s.breed));
    const disabler = [...kinds].some((b) => /trapper|netgunner|hound|mutant|Pox Hound|Trapper|Mutant/i.test(String(b)));
    if ((v.bosses || []).length) u.bosses = 3;
    if ((v.specials || []).length) u.specials = disabler ? 3 : 2;
    const h = hordeIn(v); if (h != null && h < 20) u.next = 3;
    if ((v.countdowns || []).some((c) => c.lo != null && c.lo < 20)) u.events = 2;
    const k = v.kills || []; if (k.length && f.t - k[k.length - 1].t < 8) u.kills = 1;
    if ((f.buffs || []).some((b) => b.left != null && b.left > 0 && b.left < 5)) u.buffs = 1;
    if ((v.log || []).some((e) => e.src === 'warn' && f.t - e.t < 5)) u.log = 1;
    if ((v.near || []).filter((n) => n.d != null && n.d < 5).length > 6) u.near = 1;
    const s = f.self || {}; if ((s.hp_max && s.hp / s.hp_max < 0.35) || (s.warp_pct != null && s.warp_pct > 85)) u.self = 2;
    return u;
  }
  function hordeIn(v) {
    const S = v.spawns || {};
    if (S.horde && S.horde.next && typeof S.horde.next.s === 'number') return S.horde.next.s;
    const C = S.client && S.client.horde; if (C) return C.inPess != null ? C.inPess : C.inExpect;
    return null;
  }

  // ---------------------------------------------------------------- rotation
  const allPanels = () => [...document.querySelectorAll('#pack > fieldset[data-panel]')];
  const userHidden = (el) => el.hidden; // View menu choice wins
  function setRot(el, on) { el.classList.toggle('rot-off', !on); if (on) { el.classList.remove('rot-in'); void el.offsetWidth; el.classList.add('rot-in'); } }

  function step(now) {
    const P = window.QIQPack; if (!P || !P.fits || P.fits([]) === null) return; // Mission page not on screen
    // wait 3 s after the page appears so the tables have content, then measure every panel once at its natural
    // height (a hidden panel cannot be measured later; pack.js keeps the last measurement)
    if (state.firstAt == null) state.firstAt = now;
    if (now - state.firstAt < 3) return;
    if (!state.measured) { state.measured = true; P.layout(true); }
    const els = allPanels(); const by = {}; for (const el of els) by[el.dataset.panel] = el;
    const rotating = els.filter((el) => !PINNED.has(el.dataset.panel) && !userHidden(el) && ROT[el.dataset.panel]);
    if (!state.on) { // rotation off: everything visible, the packer shrinks or scrolls as before
      let changed = false; for (const el of rotating) if (el.classList.contains('rot-off')) { setRot(el, true); changed = true; }
      if (changed) P.schedule(true); return;
    }
    const U = state.urgency;
    const score = (name) => (U[name] || 0) * 100 + TIER[ROT[name]].base + Math.min(60, now - (state.lastShown.get(name) ?? -999)) * 0.5;
    // keep: shown panels still inside their dwell time, or still urgent
    const keep = [];
    for (const [name, since] of state.shown) {
      if (!by[name] || userHidden(by[name])) { state.shown.delete(name); continue; }
      if (U[name] || now - since < TIER[ROT[name]].dwell) keep.push(name);
    }
    const pinned = els.filter((el) => PINNED.has(el.dataset.panel) && !userHidden(el)).map((el) => el.dataset.panel);
    let set = [...keep];
    const cands = rotating.map((el) => el.dataset.panel).filter((n) => !set.includes(n)).sort((a, b) => score(b) - score(a));
    for (const n of cands) {
      const ok = P.fits([...pinned, ...set, n]);
      if (ok) { set.push(n); continue; }
      if (!U[n]) continue;
      // urgent and no room: push out the lowest-scoring non-urgent panel that has been up long enough
      const out = set.filter((x) => !U[x] && now - (state.shown.get(x) ?? now) >= MIN_SHOWN_S).sort((a, b) => score(a) - score(b))[0];
      if (out && P.fits([...pinned, ...set.filter((x) => x !== out), n])) set = set.filter((x) => x !== out).concat(n);
    }
    const want = new Set(set); let changed = false;
    for (const el of rotating) {
      const n = el.dataset.panel; const on = want.has(n); const was = !el.classList.contains('rot-off');
      if (on !== was) { setRot(el, on); changed = true; }
      if (on && !state.shown.has(n)) state.shown.set(n, now);
      if (!on && state.shown.has(n)) { state.shown.delete(n); state.lastShown.set(n, now); }
      if (on) state.lastShown.set(n, now);
    }
    if (changed) { P.schedule(true); drawCharts(true); }
  }

  // ---------------------------------------------------------------- Vitals (dials) and Alerts (tiles)
  const C_OK = '#00d26a', C_WARN = '#ffd400', C_BAD = '#ff3b3b';
  function dial(label, frac, text, color, sub) {
    const r = 26, c = 2 * Math.PI * r, a = 0.75; // 270 degree arc
    const f = Math.max(0, Math.min(1, frac || 0));
    return `<div class="dial"><svg width="70" height="64" viewBox="0 0 70 64"><g transform="rotate(135 35 34)">`
      + `<circle cx="35" cy="34" r="${r}" fill="none" class="dial-bg" stroke-width="6" stroke-dasharray="${c * a} ${c}"/>`
      + `<circle cx="35" cy="34" r="${r}" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="butt" stroke-dasharray="${c * a * f} ${c}"/></g>`
      + `<text x="35" y="39" text-anchor="middle" class="dial-v">${esc(text)}</text></svg><b>${esc(label)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
  }
  function readyBar(label, q, key) {
    if (q[key + '_max'] == null) return '';
    const ready = q[key + '_charges'] > 0; const pct = ready ? 1 : (q[key + '_pct'] != null ? 1 - q[key + '_pct'] : 0);
    const txt = ready ? `READY ${fx(q[key + '_charges'])}/${fx(q[key + '_max'])}` : q[key + '_paused'] ? 'PAUSED' : `${fx(q[key + '_missing'], 0)}s`;
    const segs = 20; let s = ''; for (let i = 0; i < segs; i++) s += `<i class="${i < Math.round(pct * segs) ? 'on' : ''}${ready ? ' rdy' : ''}"></i>`;
    return `<div class="rbar"><span>${esc(label)}</span><span class="segs">${s}</span><em>${esc(txt)}</em></div>`;
  }
  function renderVitals(f, v) {
    const el = document.getElementById('vitals-body'); if (!el) return;
    const s = f.self || {}; const q = (f.slots || {})[v.mySlot] || {};
    const hp = s.hp_max ? s.hp / s.hp_max : null, tg = s.tg_max ? s.tg / s.tg_max : null;
    const col = (x, lo, hi) => (x == null ? C_WARN : x < lo ? C_BAD : x < hi ? C_WARN : C_OK);
    const peril = s.warp_pct != null ? s.warp_pct / 100 : null;
    const now = new Date();
    el.innerHTML = `<div class="dials">`
      + dial('HEALTH', hp, hp == null ? '-' : fx(hp * 100, 0), col(hp, 0.35, 0.6), s.hp != null ? `${fx(s.hp, 0)}/${fx(s.hp_max, 0)}` : '')
      + dial('TOUGH', tg, tg == null ? '-' : fx(tg * 100, 0), (s.tg_max && s.tg_vmax && s.tg > s.tg_vmax) ? '#ffcc33' : col(tg, 0.25, 0.5), s.tg != null ? `${fx(s.tg, 0)}/${fx(s.tg_max, 0)}` : '')
      + dial('PERIL', peril, peril == null ? '-' : fx(peril * 100, 0), peril == null ? C_OK : peril > 0.85 ? C_BAD : peril > 0.6 ? C_WARN : C_OK, '')
      + dial('STAMINA', s.stamina_frac, s.stamina_frac == null ? '-' : fx(s.stamina_frac * 100, 0), col(s.stamina_frac, 0.25, 0.5), '')
      + `</div><div class="rbars">${readyBar('ABILITY', q, 'abl')}${readyBar('BLITZ', q, 'blz')}${readyBar('STIMM', q, 'stm')}</div>`
      + `<div class="clock"><b>${esc(now.toLocaleTimeString('en-GB'))}</b><span>${esc(now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase())}</span><span>MISSION ${esc(mmssT(f.t))}</span>${s.fps != null ? `<span>${fx(s.fps, 0)} FPS</span>` : ''}</div>`;
  }
  const mmssT = (t) => (t == null ? '--:--' : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`);

  // tiles: [key, label, test(f, v) -> bool or string]
  const TILES = [
    ['horde', 'HORDE', (f, v) => { const h = hordeIn(v); return h != null && h < 15 ? `${fx(Math.max(0, h), 0)}s` : false; }],
    ['specials', 'SPECIALS', (f, v) => ((v.specials || []).length ? String(v.specials.length) : false)],
    ['disabler', 'DISABLER', (f, v) => (v.specials || []).some((s) => /trapper|hound|mutant/i.test(String(s.breed)))],
    ['boss', 'BOSS', (f, v) => ((v.bosses || []).length ? String(v.bosses.length) : false)],
    ['down', 'TEAM DOWN', (f) => (f.team || []).some((p) => p.state === 'DOWNED' || p.state === 'DEAD')],
    ['disabled', 'PINNED', (f) => (f.team || []).some((p) => /NETTED|POUNCED|GRABBED|CONSUMED|LEDGE|HOGTIED/.test(p.state || ''))],
    ['lowhp', 'LOW HP', (f) => (f.team || []).some((p) => p.hp_max && p.hp / p.hp_max < 0.3 && p.state !== 'DEAD') || (f.self && f.self.hp_max && f.self.hp / f.self.hp_max < 0.3)],
    ['coh', 'NO COHERENCY', (f) => (f.team || []).length > 0 && (f.team || []).every((p) => p.coherent === false)],
    ['peril', 'PERIL', (f) => f.self && f.self.warp_pct != null && f.self.warp_pct > 85],
    ['ammo', 'AMMO LOW', (f) => { const s = f.self || {}; const tot = (s.ammo_clip || 0) + (s.ammo_res || 0); return s.ammo_max ? tot / s.ammo_max < 0.2 : false; }],
    ['ability', 'ABILITY READY', (f, v) => { const q = (f.slots || {})[v.mySlot] || {}; return q.abl_charges > 0; }],
    ['event', 'EVENT', (f, v) => (v.countdowns || []).length > 0],
    ['hitch', 'HITCH', (f) => f.self && f.self.frame_worst_ms != null && f.self.frame_worst_ms > 50],
    ['replay', 'REPLAY', (f) => !!f.replay],
  ];
  function renderAlerts(f, v) {
    const el = document.getElementById('alerts-body'); if (!el) return;
    if (!el.firstChild) el.innerHTML = TILES.map(([k, label]) => `<div class="tile" id="tile-${k}"><b>${esc(label)}</b><small></small></div>`).join('');
    for (const [k, , test] of TILES) {
      let r = false; try { r = test(f, v); } catch (e) { r = false; }
      const t = document.getElementById('tile-' + k); if (!t) continue;
      const on = !!r; const was = state.lit[k];
      t.classList.toggle('on', on); t.lastChild.textContent = typeof r === 'string' ? r : '';
      if (on && !was) { t.classList.remove('flash'); void t.offsetWidth; t.classList.add('flash'); }
      state.lit[k] = on;
    }
  }

  // ---------------------------------------------------------------- live chart cards (from the live report)
  let chartAt = 0, chartBusy = false;
  async function drawCharts(force) {
    const boxes = [...document.querySelectorAll('#pack > fieldset[data-panel^="ch_"]:not(.rot-off) .ch-box')];
    if (!boxes.length || chartBusy || !window.QIQCharts) return;
    const now = Date.now(); if (!force && now - chartAt < 3000) return;
    chartBusy = true; chartAt = now;
    try {
      const R = await Q.reports.current(); const CH = window.QIQCharts;
      const T = (R && R.timeline) || []; const P = Object.values((R && R.players) || {}).sort((a, b) => Number(a.slot) - Number(b.slot));
      const col = (slot) => CH.SERIES[(Number(slot) - 1) % 4];
      const nm = (o) => `${o.name || 'slot ' + o.slot}${o.self ? ' (you)' : ''}`;
      const per = (i) => P.map((o) => ({ name: nm(o), color: col(o.slot), pts: T.map((smp) => { const e = (smp.p || []).find((x) => String(x[0]) === String(o.slot)); return [smp.t, e && e[i] != null ? e[i] : null]; }) }));
      const opt = { height: 130, empty: 'no live samples yet (one every 5 s in a mission)' };
      for (const box of boxes) {
        const k = box.parentElement.dataset.panel;
        if (k === 'ch_hp') CH.line(box, per(1), Object.assign({ yMax: 100, yFmt: (x) => CH.num(x) + '%' }, opt));
        if (k === 'ch_dmg') CH.line(box, per(4), opt);
        if (k === 'ch_dps') CH.line(box, [{ name: 'dps', color: CH.SERIES[0], pts: T.map((s) => [s.t, s.dps ?? null]) }], opt);
        if (k === 'ch_enemies') CH.line(box, [['horde', 'horde'], ['roamer', 'roamer'], ['elite', 'elite'], ['special', 'special'], ['boss', 'monster / captain']]
          .map(([key, label], i) => ({ name: label, color: CH.SERIES[i], pts: T.filter((s) => s.m).map((s) => [s.t, s.m[key]]) })), Object.assign({ stacked: true }, opt));
      }
    } catch (e) { /* charts are optional */ } finally { chartBusy = false; }
  }

  // ---------------------------------------------------------------- per frame
  function frame(f, v) {
    renderVitals(f, v); renderAlerts(f, v);
    state.urgency = urgency(f, v);
    const now = f.t != null ? f.t : Date.now() / 1000;
    if (now - state.lastStep >= STEP_S || now < state.lastStep) { state.lastStep = now; try { step(now); } catch (e) { window.__hudErr = String(e && e.stack || e); } }
    drawCharts(false);
  }
  function setOn(on) { state.on = !!on; state.lastStep = 0; state.firstAt = null; state.measured = false; }
  window.QIQHud = { frame, setOn, state, ROT, PINNED };
})();
