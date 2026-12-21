// Small SVG charts for the Charts and History tabs: line, stacked area, horizontal bars, columns.
// Marks follow the data-viz rules used here: one y-axis per chart, 2 px lines, recessive grid, a legend for 2+
// series plus direct end labels for up to 4, text in text colours (never the series colour), hover crosshair and
// tooltip on every plot. Colours are fixed per entity (player slot, enemy group), never by rank.
'use strict';
(function () {
  // categorical slots (validated on the white plot surface: adjacent CVD dE >= 9.1, normal >= 19.6; slots 3-5 are
  // under 3:1 contrast, so every chart carries a legend / direct labels and a tooltip with the numbers)
  const SERIES = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'];
  const TXT = '#000', TXT2 = '#404040', GRID = '#e6e6e6', AXIS = '#808080';
  const NS = 'http://www.w3.org/2000/svg';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (v, d = 0) => (v == null || !isFinite(v) ? '-' : Number(v).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: 0 }));
  const mmss = (s) => (s == null ? '-' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`);

  let tip = null;
  function tooltip() {
    if (!tip) { tip = document.createElement('div'); tip.className = 'ch-tip'; document.body.appendChild(tip); }
    return tip;
  }
  function showTip(e, html) { const t = tooltip(); t.innerHTML = html; t.style.display = 'block'; const w = t.offsetWidth, h = t.offsetHeight;
    t.style.left = Math.min(window.innerWidth - w - 6, e.clientX + 14) + 'px'; t.style.top = Math.min(window.innerHeight - h - 6, e.clientY + 12) + 'px'; }
  function hideTip() { if (tip) tip.style.display = 'none'; }

  function niceMax(v) { if (!(v > 0)) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))); for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p; return 10 * p; }
  function ticks(max, n = 4) { const out = []; for (let i = 0; i <= n; i++) out.push(max * i / n); return out; }

  function legend(series) {
    if (series.length < 2) return '';
    return `<div class="ch-legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>`;
  }
  function frame(el, opts) {
    const W = Math.max(200, (el.clientWidth || 600) - 10); const H = opts.height || 160;
    const pad = { l: opts.padL || 46, r: opts.padR || 104, t: 8, b: 20 };
    return { W, H, pad, iw: W - pad.l - pad.r, ih: H - pad.t - pad.b };
  }
  function yAxis(F, max, fmt) {
    const n = max <= 4 && Number.isInteger(max) ? max : 4; // whole-number axes keep whole ticks
    return ticks(max, n).map((v) => { const y = F.pad.t + F.ih - v / max * F.ih;
      return `<line x1="${F.pad.l}" x2="${F.pad.l + F.iw}" y1="${y}" y2="${y}" stroke="${GRID}"/><text x="${F.pad.l - 4}" y="${y + 3}" text-anchor="end" fill="${TXT2}" font-size="10">${esc(fmt(v))}</text>`; }).join('');
  }
  function xAxis(F, max, fmt, intX) {
    let n = Math.max(2, Math.min(8, Math.floor(F.iw / 90)));
    if (intX) { n = Math.max(1, Math.min(n, max)); while (max % n && n > 1) n--; }
    return ticks(max, n).map((v) => { const x = F.pad.l + v / max * F.iw;
      return `<text x="${x}" y="${F.H - 5}" text-anchor="middle" fill="${TXT2}" font-size="10">${esc(fmt(v))}</text>`; }).join('')
      + `<line x1="${F.pad.l}" x2="${F.pad.l + F.iw}" y1="${F.pad.t + F.ih}" y2="${F.pad.t + F.ih}" stroke="${AXIS}"/>`;
  }
  function empty(el, msg) { el.innerHTML = `<div class="ch-empty">${esc(msg)}</div>`; }

  // series: [{name, color, pts: [[x, y]]}]; opts: {height, yMax, yFmt, xFmt, marks: [{x, label}], area: stacked}
  function line(el, series, opts = {}) {
    series = series.filter((s) => s.pts && s.pts.some((p) => p[1] != null));
    if (!series.length) return empty(el, opts.empty || 'no data yet');
    const F = frame(el, opts);
    const xFmt = opts.xFmt || mmss, yFmt = opts.yFmt || ((v) => num(v));
    let xMax = 1, yMax = 0;
    const stacked = !!opts.stacked;
    const xs = [...new Set(series.flatMap((s) => s.pts.map((p) => p[0])))].sort((a, b) => a - b);
    const tot = {};
    if (stacked) for (const s of series) for (const [x, y] of s.pts) tot[x] = (tot[x] || 0) + (y || 0);
    for (const s of series) for (const [x, y] of s.pts) { if (x > xMax) xMax = x; if (!stacked && y != null && y > yMax) yMax = y; }
    if (stacked) for (const k in tot) yMax = Math.max(yMax, tot[k]);
    yMax = opts.yMax || niceMax(yMax);
    const X = (x) => F.pad.l + x / xMax * F.iw, Y = (y) => F.pad.t + F.ih - Math.max(0, Math.min(1, y / yMax)) * F.ih;
    let body = '';
    if (stacked) {
      const base = {}; xs.forEach((x) => { base[x] = 0; });
      for (const s of series) {
        const map = new Map(s.pts); const top = xs.map((x) => base[x] + (map.get(x) || 0));
        const d = xs.map((x, i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(top[i]).toFixed(1)}`).join('') + xs.slice().reverse().map((x) => `L${X(x).toFixed(1)},${Y(base[x]).toFixed(1)}`).join('') + 'Z';
        body += `<path d="${d}" fill="${s.color}" fill-opacity="0.85" stroke="#fff" stroke-width="1"/>`;
        xs.forEach((x, i) => { base[x] = top[i]; });
      }
    } else {
      for (const s of series) {
        let d = '', pen = false;
        for (const [x, y] of s.pts) { if (y == null) { pen = false; continue; } d += `${pen ? 'L' : 'M'}${X(x).toFixed(1)},${Y(y).toFixed(1)}`; pen = true; }
        body += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
      }
    }
    // direct end labels (up to 4 series), nudged apart
    let labels = '';
    if (series.length <= 4 && !stacked) {
      const ends = series.map((s) => { const p = [...s.pts].reverse().find((q) => q[1] != null); return { s, y: Y(p[1]), x: X(p[0]) }; }).sort((a, b) => a.y - b.y);
      for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 11) ends[i].y = ends[i - 1].y + 11;
      labels = ends.map((e) => `<circle cx="${e.x}" cy="${e.y}" r="3" fill="${e.s.color}" stroke="#fff" stroke-width="1.5"/><text x="${F.pad.l + F.iw + 6}" y="${e.y + 3}" fill="${TXT}" font-size="10">${esc(e.s.name)}</text>`).join('');
    }
    const marks = (opts.marks || []).map((m) => `<line x1="${X(m.x)}" x2="${X(m.x)}" y1="${F.pad.t}" y2="${F.pad.t + F.ih}" stroke="${AXIS}" stroke-dasharray="2,3"/>`
      + `<text x="${X(m.x) + 2}" y="${F.pad.t + 9}" fill="${TXT2}" font-size="9">${esc(m.label)}</text>`).join('');
    el.innerHTML = legend(series) + `<svg class="ch" width="${F.W}" height="${F.H}" viewBox="0 0 ${F.W} ${F.H}">${yAxis(F, yMax, yFmt)}${xAxis(F, xMax, xFmt, opts.intX)}${marks}${body}${labels}`
      + `<line class="ch-cross" x1="0" x2="0" y1="${F.pad.t}" y2="${F.pad.t + F.ih}" stroke="${TXT2}" visibility="hidden"/>`
      + `<rect x="${F.pad.l}" y="${F.pad.t}" width="${F.iw}" height="${F.ih}" fill="transparent"/></svg>`;
    const svg = el.querySelector('svg'); const cross = svg.querySelector('.ch-cross');
    svg.addEventListener('mousemove', (e) => {
      const r = svg.getBoundingClientRect(); const mx = (e.clientX - r.left - F.pad.l) / F.iw * xMax;
      if (mx < 0 || mx > xMax) { cross.setAttribute('visibility', 'hidden'); hideTip(); return; }
      let bx = xs[0]; for (const x of xs) if (Math.abs(x - mx) < Math.abs(bx - mx)) bx = x;
      cross.setAttribute('x1', X(bx)); cross.setAttribute('x2', X(bx)); cross.setAttribute('visibility', 'visible');
      const rows = series.map((s) => { const p = s.pts.find((q) => q[0] === bx); return `<div><i style="background:${s.color}"></i>${esc(s.name)} <b>${p && p[1] != null ? esc(yFmt(p[1])) : '-'}</b></div>`; });
      const total = stacked ? `<div>total <b>${esc(yFmt(tot[bx] || 0))}</b></div>` : '';
      showTip(e, `<div class="h">${esc(xFmt(bx))}</div>${rows.join('')}${total}`);
    });
    svg.addEventListener('mouseleave', () => { cross.setAttribute('visibility', 'hidden'); hideTip(); });
  }

  // items: [{label, value, color, note}] horizontal bars with the value at the end
  function bars(el, items, opts = {}) {
    items = items.filter((i) => i.value != null);
    if (!items.length) return empty(el, opts.empty || 'no data yet');
    const W = Math.max(200, (el.clientWidth || 400) - 10); const rowH = 18, gap = 4, labW = opts.labelW || 110, valW = 70;
    const H = items.length * (rowH + gap) + 4; const max = opts.max || Math.max(...items.map((i) => i.value), 1);
    const iw = W - labW - valW;
    const fmt = opts.fmt || ((v) => num(v));
    const rows = items.map((it, i) => { const y = 2 + i * (rowH + gap); const w = Math.max(2, it.value / max * iw);
      return `<g data-i="${i}"><text x="${labW - 6}" y="${y + 13}" text-anchor="end" fill="${TXT}" font-size="11">${esc(it.label)}</text>`
        + `<rect x="${labW}" y="${y + 2}" width="${w}" height="${rowH - 4}" rx="2" fill="${it.color || SERIES[0]}"/>`
        + `<text x="${labW + w + 5}" y="${y + 13}" fill="${TXT}" font-size="11">${esc(fmt(it.value))}</text>`
        + `<rect x="0" y="${y}" width="${W}" height="${rowH + gap}" fill="transparent"/></g>`; }).join('');
    el.innerHTML = `<svg class="ch" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${rows}</svg>`;
    el.querySelectorAll('g[data-i]').forEach((g) => { const it = items[+g.dataset.i];
      g.addEventListener('mousemove', (e) => showTip(e, `<div class="h">${esc(it.label)}</div><div><b>${esc(fmt(it.value))}</b>${it.note ? ' ' + esc(it.note) : ''}</div>`));
      g.addEventListener('mouseleave', hideTip); });
  }

  // labels: x categories; series: [{name, color, vals}] stacked columns (one per category)
  function columns(el, labels, series, opts = {}) {
    if (!labels.length) return empty(el, opts.empty || 'no data yet');
    const F = frame(el, Object.assign({ padR: 12 }, opts));
    const fmt = opts.yFmt || ((v) => num(v));
    const tot = labels.map((_, i) => series.reduce((a, s) => a + (s.vals[i] || 0), 0));
    const yMax = opts.yMax || niceMax(Math.max(...tot, 0));
    const slot = F.iw / labels.length; const bw = Math.max(2, Math.min(28, slot - 2));
    let body = '';
    labels.forEach((lab, i) => { let base = 0; const x = F.pad.l + i * slot + (slot - bw) / 2;
      for (const s of series) { const v = s.vals[i] || 0; if (!v) continue; const h = v / yMax * F.ih; const y = F.pad.t + F.ih - (base + v) / yMax * F.ih;
        body += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0, h - 1).toFixed(1)}" fill="${s.color}"/>`; base += v; }
      body += `<rect class="hit" data-i="${i}" x="${(F.pad.l + i * slot).toFixed(1)}" y="${F.pad.t}" width="${slot.toFixed(1)}" height="${F.ih}" fill="transparent"/>`; });
    const step = Math.ceil(labels.length / Math.max(1, Math.floor(F.iw / 60)));
    const xl = labels.map((l, i) => (i % step ? '' : `<text x="${(F.pad.l + i * slot + slot / 2).toFixed(1)}" y="${F.H - 5}" text-anchor="middle" fill="${TXT2}" font-size="10">${esc(l)}</text>`)).join('');
    el.innerHTML = legend(series) + `<svg class="ch" width="${F.W}" height="${F.H}" viewBox="0 0 ${F.W} ${F.H}">${yAxis(F, yMax, fmt)}<line x1="${F.pad.l}" x2="${F.pad.l + F.iw}" y1="${F.pad.t + F.ih}" y2="${F.pad.t + F.ih}" stroke="${AXIS}"/>${body}${xl}</svg>`;
    el.querySelectorAll('rect.hit').forEach((r) => { const i = +r.dataset.i;
      r.addEventListener('mousemove', (e) => showTip(e, `<div class="h">${esc((opts.tipLabel || ((j) => labels[j]))(i))}</div>` + series.map((s) => `<div><i style="background:${s.color}"></i>${esc(s.name)} <b>${esc(fmt(s.vals[i] || 0))}</b></div>`).join('')));
      r.addEventListener('mouseleave', hideTip); });
  }

  window.QIQCharts = { SERIES, line, bars, columns, mmss, num };
})();
