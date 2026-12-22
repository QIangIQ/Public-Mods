// QIQ Companion - window. Draws what main.js sends: the raw frame (f) and the computed view (v).
'use strict';

const Q = window.qiq;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fx = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v.toFixed(d) : '-');
const mmss = (s) => (typeof s === 'number' && isFinite(s) ? `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '--:--');
const brg = (b) => (typeof b === 'number' ? String(Math.round(b) % 360).padStart(3, '0') : '-');
const arr = (v) => (Array.isArray(v) ? v : []); // empty Lua tables arrive as {}
const sgn = (v, d = 1) => (typeof v === 'number' ? (v >= 0 ? '+' : '') + v.toFixed(d) : '-');

function table(id, cols, rows, opts = {}) {
  // cols: [label, width|null, numeric?]; rows: arrays of cell html (already escaped) or {cells, cls}
  const head = `<colgroup>${cols.map((c) => `<col${c[1] ? ` style="width:${c[1]}px"` : ''}>`).join('')}</colgroup>`
    + `<tr>${cols.map((c) => `<th${c[2] ? ' class="n"' : ''}>${c[0]}</th>`).join('')}</tr>`;
  const body = rows.map((r) => {
    const cells = Array.isArray(r) ? r : r.cells;
    return `<tr${r.cls ? ` class="${r.cls}"` : ''}>${cells.map((c, i) => `<td class="${cols[i][2] ? 'n ' : ''}${(r.tdcls && r.tdcls[i]) || ''}">${c}</td>`).join('')}</tr>`;
  }).join('');
  $(id).innerHTML = head + (body || (opts.empty ? `<tr><td colspan="${cols.length}" class="mu">${opts.empty}</td></tr>` : ''));
}
const kv = (id, pairs) => { $(id).innerHTML = pairs.map(([k, v, c]) => `<div>${esc(k)}<b class="${c || ''}">${esc(v)}</b></div>`).join(''); };

let slow = null, last = null, status = 'nofile', settings = {}, procNow = null;
const mapView = new window.QMap.MapView($('map'), $('floors'));
let mapMission = null;

// ------------------------------------------------------------------ panels & menu
const PANELS = [...document.querySelectorAll('[data-panel]')];
function applyPanels() {
  const hidden = (settings.options && settings.options.hiddenPanels) || [];
  for (const p of PANELS) p.hidden = hidden.includes(p.dataset.panel);
  if (window.QIQPack) setTimeout(() => QIQPack.schedule(true), 0);
  $('menu-view').innerHTML = PANELS.map((p) => `<div class="it${p.hidden ? '' : ' chk'}" data-p="${p.dataset.panel}">${esc(p.querySelector('legend').firstChild.textContent.trim())}</div>`).join('');
}
$('menu-view').addEventListener('click', (e) => {
  const id = e.target.dataset.p; if (!id) return;
  const h = new Set((settings.options && settings.options.hiddenPanels) || []);
  h.has(id) ? h.delete(id) : h.add(id);
  settings.options.hiddenPanels = [...h]; Q.setOption('hiddenPanels', settings.options.hiddenPanels); applyPanels();
});
document.querySelectorAll('.mi').forEach((m) => m.addEventListener('click', (e) => { if (e.target === m || e.target.tagName === 'U') { const o = m.classList.contains('open'); document.querySelectorAll('.mi').forEach((x) => x.classList.remove('open')); if (!o) m.classList.add('open'); } }));
document.addEventListener('mousedown', (e) => { if (!e.target.closest('.mi')) document.querySelectorAll('.mi').forEach((x) => x.classList.remove('open')); });
$('mi-reset').addEventListener('click', () => { settings.options.hiddenPanels = []; Q.setOption('hiddenPanels', []); applyPanels(); });
// dynamic HUD (hud.js): panel rotation and the HUD look are on unless switched off in the Window menu
function applyHud() {
  const o = settings.options || {}; const rot = o.rotate !== false, look = o.hudLook !== false;
  $('mi-rotate').classList.toggle('chk', rot); $('mi-hud').classList.toggle('chk', look);
  document.body.classList.toggle('hud', look);
  if (window.QIQHud) QIQHud.setOn(rot);
  if (!rot) for (const el of document.querySelectorAll('#pack > fieldset.rot-off')) el.classList.remove('rot-off');
  if (window.QIQPack) QIQPack.schedule(true);
}
$('mi-rotate').addEventListener('click', () => { settings.options.rotate = settings.options.rotate === false; Q.setOption('rotate', settings.options.rotate); applyHud(); });
$('mi-hud').addEventListener('click', () => { settings.options.hudLook = settings.options.hudLook === false; Q.setOption('hudLook', settings.options.hudLook); applyHud(); });
// Close with Darktide: main.js closes the app about 10 s after Darktide.exe exits (on unless unticked)
const closeShow = () => $('mi-closegame').classList.toggle('chk', (settings.options || {}).closeWithGame !== false);
$('mi-closegame').addEventListener('click', () => { settings.options.closeWithGame = settings.options.closeWithGame === false; Q.setOption('closeWithGame', settings.options.closeWithGame); closeShow(); });
const pin = async () => { const on = !$('btn-pin').classList.contains('on'); const r = await Q.alwaysOnTop(on); $('btn-pin').classList.toggle('on', !!r); };
$('btn-pin').addEventListener('click', pin); $('mi-top').addEventListener('click', pin);
$('btn-min').addEventListener('click', () => Q.minimize()); $('btn-max').addEventListener('click', () => Q.toggleMax()); $('btn-close').addEventListener('click', () => Q.close());
const zoomShow = () => { $('zoom-val').textContent = mapView.ppm.toFixed(1) + ' px/m'; };
const setZoom = (dir) => { mapView.zoom(dir); Q.setOption('mapPpm', mapView.ppm); zoomShow(); };
document.querySelectorAll('.zoom .btn[data-z]').forEach((b) => b.addEventListener('click', () => setZoom(+b.dataset.z)));
const rotShow = () => { $('btn-rot').textContent = mapView.rotate ? 'Turn with view' : 'North up'; $('btn-rot').classList.toggle('on', !!mapView.rotate); };
$('btn-rot').addEventListener('click', () => { mapView.setRotate(!mapView.rotate); Q.setOption('mapRotate', mapView.rotate); rotShow(); if (last) mapView.draw(last.f, last.v); });
$('mapwrap').addEventListener('wheel', (e) => { e.preventDefault(); setZoom(e.deltaY < 0 ? 1 : -1); }, { passive: false });

// ------------------------------------------------------------------ tabs
let tab = 'mission';
function showTab(t) {
  t = { lobby: 'report', mods: 'mission', dev: 'mission' }[t] || t; // tabs removed or merged on 2026-11-24
  tab = t; Q.setTab(t);
  for (const id of ['mission', 'charts', 'history', 'report']) $('view-' + id).hidden = id !== t;
  if (t === 'report') { renderReports(); renderLobby(); }
  if (t === 'charts') renderCharts(true);
  if (t === 'history') renderHistory();
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
  if (t === 'mission' && window.QIQPack) setTimeout(() => QIQPack.schedule(true), 0);
}
document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));

// ------------------------------------------------------------------ mission
const CLASS_SHORT = { veteran: 'VET', zealot: 'ZEA', psyker: 'PSY', ogryn: 'OGR', adamant: 'ARB', broker: 'HSC' };
function names() { const n = {}; for (const p of arr(slow && slow.team)) n[p.slot] = p.name; return n; }

function renderSquad(f, v) {
  const team = arr(slow && slow.team);
  const bySlot = {}; for (const p of f.team) bySlot[p.slot] = p;
  const bar = (val, max, color, text) => {
    const pct = typeof val === 'number' && max > 0 ? Math.max(0, Math.min(100, val / max * 100)) : 0;
    return `<span class="pb" style="--c:${color}"><i style="width:${pct.toFixed(1)}%"></i><b>${esc(text)}</b></span>`;
  };
  // Health bar like the vanilla panel: wound segments, corruption (permanent damage) as the dark end part
  const hpBar = (hp, max, q) => {
    if (!(max > 0)) return '-';
    const pct = Math.max(0, Math.min(100, (hp || 0) / max * 100));
    const cor = Math.max(0, Math.min(100, (q.corrupt || 0) / max * 100));
    const segs = q.wounds_max > 1 ? Array.from({ length: q.wounds_max - 1 }, (_, i) => `<u style="left:${((i + 1) / q.wounds_max * 100).toFixed(2)}%"></u>`).join('') : '';
    return `<span class="gb hp"><i style="width:${pct.toFixed(1)}%"></i><em style="width:${cor.toFixed(1)}%"></em>${segs}<b>${fx(hp)} <small>W${q.wounds ?? '-'}/${q.wounds_max ?? '-'} C${fx(q.corrupt)}</small></b></span>`;
  };
  const big = (frac, color, text, extra) => `<span class="gb${extra ? ' ' + extra : ''}" style="--c:${color}"><i style="width:${(Math.max(0, Math.min(1, frac || 0)) * 100).toFixed(1)}%"></i><b>${text}</b></span>`;
  // Toughness like the game's HUD (player_panel_base.lua:459-467): the bar is filled against the visual max;
  // toughness above it is gold (bonus toughness: max_toughness - max_toughness_visual), shown as a gold end part
  const tgBar = (tg, tgm, vmax, text) => {
    const vm = vmax > 0 ? vmax : tgm; const gold = vm && tg != null ? Math.max(0, tg - vm) : 0;
    const base = vm ? Math.min(tg || 0, vm) / vm : 0;
    return `<span class="gb tg" style="--c:#2a7fa8"><i style="width:${(Math.max(0, Math.min(1, base)) * 100).toFixed(1)}%"></i>${gold > 0 ? `<em style="width:${Math.min(100, gold / vm * 100).toFixed(1)}%"></em>` : ''}<b>${text}${gold > 0 ? ` <small>+${fx(gold)} gold</small>` : ''}</b></span>`;
  };
  const rows = team.map((p) => {
    const live = p.self ? null : bySlot[p.slot]; const q = f.slots[p.slot] || {};
    const hp = p.self ? f.self.hp : live && live.hp; const hpm = p.self ? f.self.hp_max : live && live.hp_max;
    const tg = p.self ? f.self.tg : live && live.tg; const tgm = p.self ? f.self.tg_max : live && live.tg_max;
    let st = p.self ? (f.self.state || 'YOU') : (live ? (live.state || (live.coherent ? 'COH' : 'OUT')) : 'DEAD');
    if (st === 'DOWNED' && v.bleed && v.bleed[p.slot] != null) st += ` ${fx(v.bleed[p.slot], 0)}s`;
    const d = !p.self && live && f.me ? Math.hypot(live.x - f.me.x, live.y - f.me.y, live.z - f.me.z) : null;
    const stc = /OUT|DEAD|DOWN|NET|POUNCE|GRAB|HOG|LEDGE|CONSUM/.test(st) ? 'w' : st === 'COH' ? 'ok' : '';
    const rate = v.slotTough && v.slotTough[p.slot];
    const tgText = `${fx(tg)}${rate != null ? ' ' + sgn(rate, 0) + '/s' : ''}`;
    let abl = '-';
    if (q.abl_max != null) {
      const ready = !(q.abl_missing > 0);
      const frac = ready ? 1 : (q.abl_pct != null ? 1 - q.abl_pct : 0);
      abl = big(frac, ready ? '#00a000' : (q.abl_paused ? '#808080' : '#0a246a'), ready ? `READY ${fx(q.abl_charges)}/${fx(q.abl_max)}` : `${fx(q.abl_missing, 0)}s${q.abl_paused ? ' PAUSED' : ''}`, ready ? 'rdy' : '');
      // the ability's own HUD icon beside its recharge bar (icons/abilities: tools/build_ability_icons.py), greyed while recharging
      const icf = q.abl_name && window.ABILITY_ICONS && window.ABILITY_ICONS[q.abl_name];
      if (icf) abl = `<span class="abl-wrap"><img class="abl-ic${ready ? '' : ' cd'}" src="icons/abilities/${esc(icf)}" title="${esc(q.abl_loc || q.abl_name)}">${abl}</span>`;
    }
    let blz = '-';
    if (q.blz_max) blz = big(q.blz_charges / q.blz_max, '#a07000', `${fx(q.blz_charges)}/${fx(q.blz_max)}${q.blz_missing > 0 ? ' ' + fx(q.blz_missing, 0) + 's' : ''}`);
    return { cls: p.self ? 'sel' : '', tdcls: { 7: stc },
      cells: [`<b class="nm">${esc(p.name)}</b><small>${esc(CLASS_SHORT[p.archetype] || p.archetype || '?')}${(p.true_level ?? q.true_level) ? ' L' + fx(p.true_level ?? q.true_level) : ''}${(p.prestige ?? q.prestige) ? ' P' + fx(p.prestige ?? q.prestige) : ''} ${d == null ? '' : fx(d) + 'm'}${(p.title || q.title) ? '<br><i>' + esc(p.title || q.title) + '</i>' : ''}${p.account ? '<br>' + esc(p.account) : ''}</small>`, hpBar(hp, hpm, q), tgBar(tg, tgm, p.self ? f.self.tg_vmax : q.tg_vmax, tgText), abl, blz,
        `<span class="st">${esc(st)}</span><small>${q.ammo_max ? fx(q.ammo) + '/' + fx(q.ammo_max) : ''}${q.warp_pct ? ' ' + fx(q.warp_pct) + '% peril' : ''}</small>`] };
  });
  table('t-squad', [['name', 76], ['hp  W wounds  C corruption', 150], ['toughness', 118], ['ability', 118], ['blitz', 70], ['state', null]], rows, { empty: 'no team data' });
}

function renderLoadout(f) {
  const short = (n) => (n ? String(n).replace(/^(veteran|zealot|psyker|ogryn|adamant|broker|cryptic)_/, '') : '-');
  // carrying: pocketable slot (crate, tome, grimoire) and stimm slot, as RingHud; stimm cd: Broker stimm ability, as StimmCountdown
  const stimmCd = (q) => (q.stm_max == null ? '' : q.stm_charges > 0 ? `ready ${fx(q.stm_charges)}/${fx(q.stm_max)}` : q.stm_paused ? 'paused' : `${fx(q.stm_missing, 0)}s`);
  table('t-loadout', [['#', 14], ['name', 62], ['ability', 96], ['blitz', 80], ['melee', 84], ['ranged', 84], ['carrying', 92], ['stimm cd', null]],
    arr(slow && slow.team).map((p) => { const q = f.slots[p.slot] || {}; return { cls: p.self ? 'sel' : '', cells: [fx(p.slot), esc(p.name), esc(q.abl_loc || short(q.abl_name)), esc(q.blz_loc || short(q.blz_name)), esc(q.melee_loc || q.melee || '-'), esc(q.ranged_loc || q.ranged || '-'),
      esc([pocketName(q.pocket_loc || q.pocket), pocketName(q.stimm_loc || q.stimm)].filter(Boolean).join(', ') || '-'), esc(stimmCd(q) || '-')] }; }), { empty: 'no team data' }); // in-game names from the Link (QCL_names.lua), raw ids only when the game has none
}
function renderStats(f) {
  const rows = Object.keys(f.stats).sort().map((k) => [esc(k), fx(f.stats[k], Math.abs(f.stats[k]) < 10 ? 3 : 1)]);
  table('t-stats', [['stat', null], ['value', 70, 1]], rows, { empty: 'all default' });
}

function renderSelf(f, v) {
  const s = f.self; const pairs = [];
  const speed = s.vel_x != null ? Math.hypot(s.vel_x, s.vel_y) : null;
  pairs.push(['hp', `${fx(s.hp)}/${fx(s.hp_max)}`], ['tgh', `${fx(s.tg)}/${fx(s.tg_max)}`], ['speed m/s', fx(speed, 2)], ['dps 5s', fx(v.dps.cur5)]);
  // accuracy as show_accuracy: shots with valid hit data (game stat hook_ranged_attack_concluded / hook_projectile_hit)
  // quell: the Link's own quell-to-0 numbers (QCL_mods.lua, QIangIQsAutoQuell sums), or QIangIQsAutoQuell's readout when loaded
  if (s.quell_counting != null) {
    const auto = s.quell_src === 'autoquell';
    pairs.push([auto ? 'auto quell' : 'quell to 0', s.quell_counting ? `venting, ${fx(s.quell_s, 1)}s -> ${fx(s.quell_landing * 100, 0)}%` : (auto ? 'idle' : `${fx(s.quell_s, 1)}s`)]);
    if (auto) pairs.push(['quell overload ok', s.quell_overload_ok ? 'yes' : 'no']);
  }
  // range to the crosshair hit (range_finder method), ping (PingReporter method), toughness overflow (game proc data)
  if (s.range_m != null) pairs.push(['range m', fx(s.range_m, 1)]);
  pairs.push(['ping ms', s.ping_ms != null ? fx(s.ping_ms, 0) : 'host / -']);
  if (s.ovf_generated != null) pairs.push(['tgh generated', fx(s.ovf_generated, 0)], ['tgh overflowed', fx(s.ovf_overflowed, 0)], ['tgh shared', `${fx(s.ovf_shared_total, 0)} (${fx(s.ovf_shared, 0)}/ally)${s.ovf_host ? '' : ' client'}`], ['tgh received shared', fx(s.ovf_received, 0)]);
  { const c = f.counters || {}; const me = arr(slow && slow.team).find((p) => p.self); const ms = me ? String(me.slot) : null; let out = 0, inc = 0;
    for (const [k, v] of Object.entries(c)) { const m = /^ff:(\d+)>(\d+)$/.exec(k); if (!m || !ms) continue; if (m[1] === ms) out += v; if (m[2] === ms) inc += v; }
    pairs.push(['friendly fire', `dealt ${fx(out, 0)} / taken ${fx(inc, 0)}`]); }
  // frame time from the Link (as QIangIQsPerformanceMonitor / FpsDoctor); Darktide CPU / memory read by the app
  if (s.fps != null) pairs.push(['fps', fx(s.fps, 0)], ['frame ms (worst)', `${fx(s.frame_ms, 1)} (${fx(s.frame_worst_ms, 0)})`], ['hitches this mission', fx((f.counters || {}).hitch || 0)]);
  if (procNow) pairs.push(['Darktide CPU %', fx(procNow.cpu_pct, 1)], ['Darktide RAM MB', fx(procNow.ws_mb)], ['system RAM used %', fx(procNow.sys_used_pct, 1)]);
  { const c = f.counters || {}; const n = c.acc_shots || 0; pairs.push(['accuracy', n ? `${fx(c.acc_hits / n * 100, 1)}% of ${fx(n)}` : '-'], ['weakspot acc', n ? `${fx(c.acc_weak / n * 100, 1)}%` : '-']); }
  if (v.tough) pairs.push(['tgh +/s', sgn(v.tough.gain_s)], ['tgh -/s', sgn(-v.tough.loss_s)], ['tgh net/s', sgn(v.tough.net_s), v.tough.net_s >= 0 ? 'ok' : 'w'], ['dps 60s', fx(v.dps.m60)]);
  pairs.push(['dmg run', fx(f.counters.dmg)], ['hits', fx(f.counters.hits)], ['crits', fx(f.counters.crits)], ['kills', fx(f.counters.kills)]);
  if (v.critNext != null) pairs.push(['crit next %', fx(v.critNext * 100, 1)], ['prd state', fx(s.prd_state)], ['', ''], ['', '']);
  if (v.dodge) pairs.push(['dodge', `${v.dodge.current}/${v.dodge.efficient}`, v.dodge.current > v.dodge.efficient ? 'w' : ''], ['dodge limit', String(v.dodge.limit)], ['dodge dist', fx(v.dodge.distance, 2)], ['', '']);
  const skip = new Set(['hp', 'hp_max', 'tg', 'tg_max', 'vel_x', 'vel_y', 'vel_z', 'state', 'dodges', 'dodge_cd_left', 'is_dodging', 'sliding', 'slide_was_cd', 'dodge_dr_start', 'dodge_dr_limit', 'dodge_dr_dist', 'prd_state']);
  for (const k of Object.keys(s).sort()) if (!skip.has(k)) pairs.push([k, typeof s[k] === 'number' ? fx(s[k], Math.abs(s[k]) < 10 && s[k] % 1 ? 2 : 0) : String(s[k])]);
  while (pairs.length % 4) pairs.push(['', '']);
  kv('kv-self', pairs);
}

// Timed buffs first (soonest to expire on top), then permanent buffs that stack (talent counters), then one
// collapsed row for the always-on rest (weapon blessings, curio perks, passive talents).
function renderBuffs(f) {
  if (f.replay && !f.buffs.length) { table('t-buffs', [['buff', null]], [], { empty: 'replay: buffs are not in the recording' }); return; }
  const timed = f.buffs.filter((b) => b.left != null).sort((a, b) => a.left - b.left);
  const stacking = f.buffs.filter((b) => b.left == null && (b.stacks || 1) > 1).sort((a, b) => (b.stacks || 0) - (a.stacks || 0));
  const rest = f.buffs.filter((b) => b.left == null && (b.stacks || 1) <= 1);
  const rows = timed.concat(stacking).map((b) => ({ tdcls: { 2: b.left != null && b.left < 1.5 ? 'w' : '' }, cells: [esc(b.loc || b.name), fx(b.stacks), b.left == null ? '∞' : fx(b.left, 1)] }));
  if (rest.length) rows.push({ cls: 'mu', cells: [`<span title="${esc(rest.map((b) => b.loc || b.name).join(' | '))}">+${rest.length} permanent (blessings, curios, passives)</span>`, '', '∞'] });
  table('t-buffs', [['buff', null], ['stacks', 50, 1], ['left s', 60, 1]], rows, { empty: 'no buffs' });
}

function renderBreeds(v) {
  // brg / dz restored (cut for space before the panels took turns)
  table('t-breeds', [['breed', null], ['class', 54], ['n', 28, 1], ['near m', 46, 1], ['brg', 36, 1], ['dz', 40, 1], ['died', 34, 1], ['rem', 30, 1], ['spawn', 40, 1]],
    v.breeds.map((b) => ({ tdcls: { 1: b.cls === 'monster' || b.cls === 'captain' ? 'w' : b.cls === 'elite' || b.cls === 'ogryn' || b.cls === 'special' ? 'am' : 'mu' },
      cells: [esc(b.breed), esc(b.cls), fx(b.n), fx(b.near, 1), brg(b.brg), sgn(b.dz), fx(b.died), fx(b.removed), fx(b.spawned)] })), { empty: 'no minions' });
}
function renderSpecials(v) {
  table('t-specials', [['id', 40, 1], ['breed', 170], ['m', 50, 1], ['brg', 40, 1], ['dz', 50, 1], ['hp', null, 1]],
    v.specials.map((s, i) => ({ cls: i === 0 && s.d < 25 ? 'sel' : '', cells: [fx(s.id), esc(s.breed), fx(s.d, 1), brg(s.brg), sgn(s.dz), s.hp == null ? '-' : fx(s.hp * 100) + '%'] })), { empty: 'none alive' });
  // eta: time to 0 % (falling) or 100 % (rising) health at the rate of the last 8 s (as ritual_timer)
  table('t-bosses', [['id', 40, 1], ['breed', 170], ['m', 50, 1], ['hp', 60, 1], ['at this rate', null, 1]],
    v.bosses.map((s) => ({ tdcls: { 4: s.eta != null && s.eta < 15 ? 'w' : '' }, cells: [fx(s.id), esc(s.breed) + (s.ritual ? ' <small>(ritual)</small>' : ''), fx(s.d, 1), s.hp == null ? '-' : fx(s.hp * 100, 1) + '%',
      s.eta == null ? '-' : `${s.dir === 'down' ? '0%' : '100%'} in ${fx(s.eta, 0)}s`] })), { empty: 'none' });
}
function renderCap(v) {
  const c = v.counts, K = v.caps;
  if (K) {
    const bar = (frac, txt) => `<span class="pb" style="--c:${frac >= 1 ? '#c00000' : frac >= 0.8 ? '#c07000' : '#008000'}"><i style="width:${(Math.min(1, frac || 0) * 100).toFixed(1)}%"></i><b>${txt}</b></span>`;
    const gateCls = (g) => (g === 'ok' ? 'ok' : g && g !== '-' ? 'w' : 'mu');
    const gates = K.gates.map((r) => ({ tdcls: { 3: gateCls(r.gate) }, cells: [esc(r.type.replace('_', ' ')), r.thr == null ? '-' : fx(r.thr, 0), r.fill == null ? '-' : bar(r.fill, `${fx(r.cr, 0)} / ${fx(r.thr, 0)}`),
      esc(r.gate ?? (K.host ? '-' : (K.allowAll ? 'states never block' : 'host only'))), (r.ramp == null ? '-' : 'x' + fx(r.ramp, 2)) + (r.rampMax ? `/${fx(r.rampMax, 2)}` : '')] }));
    table('t-caps', [['spawn type', 90], ['cap', 40, 1], [K.crExact ? 'challenge rating (aggroed)' : 'challenge rating (all alive, upper bound)', null], ['gate', 150], ['ramp now/max', 90, 1]], gates);
    const S = v.spawns || {}; const nx = [];
    const when = (e) => (!e ? '-' : e.state === 'running' ? `${e.approx ? '~' : ''}${fx(e.s, 0)}s` : e.state === 'coordinated' ? 'strike' : e.state === 'due' ? 'due' : e.state === 'paused' ? 'paused' : e.state === 'alive' ? 'alive' : e.state === 'measuring' ? '...' : '-');
    const wcls = (e) => (e && e.state === 'running' && e.s < 15 ? 'w' : e && (e.state === 'paused' || e.state === 'alive') ? 'mu' : '');
    if (S.horde) {
      const H = S.horde;
      const waveTxt = H.wave > 0 && H.waves ? ` wave ${fx(H.wave + 1)}/${fx(H.waves)}` : (H.waves ? ` x${fx(H.waves)} waves` : '');
      nx.push({ tdcls: { 2: wcls(H.next) }, cells: [H.wave > 0 ? 'horde wave' : 'horde', esc((H.type || '').replace(/_/g, ' ')) + waveTxt + (H.next.approx ? ' (at current pace)' : ''), when(H.next),
        H.stinger ? when(H.stinger) : '-', esc(H.breeds.map((b) => `${b.lo === b.hi ? fx(b.lo) : `${fx(b.lo)}-${fx(b.hi)}`} ${b.loc}`).join(', ')) || '-'] });
    }
    for (const k of S.strikes || []) nx.push({ tdcls: { 2: wcls(k.next) }, cells: ['strike', esc((k.type || '').replace(/_/g, ' ')) + ` wave ${fx(k.wave)}/${fx(k.waves)}`, when(k.next), '-', 'coordinated horde strike'] });
    for (const s of S.specials || []) nx.push({ tdcls: { 2: wcls(s.next) }, cells: [`special ${fx(s.slot)}`, esc(s.loc || '-') + (s.injected ? ' (injected)' : '') + (s.coordinated ? ' (coordinated)' : ''), when(s.next), s.stinger ? when(s.stinger) : '-', s.spawned ? 'slot filled until it dies' : ''] });
    const CP = S.client;
    if (!S.host && CP && (CP.horde || CP.specials)) {
      // client estimate (clientpacing.js): earliest = fastest the source allows (or measured 15th percentile),
      // typical = template midpoint at mid ramp (or measured median), expect = halfway between
      const sec = (x) => (x == null ? '-' : x <= 0 ? 'due' : `${fx(x, 0)}s`);
      const rows = [];
      if (CP.horde) {
        const H = CP.horde; const st = [];
        if (H.travel.state === 'blocked') st.push(`waits for travel (+${fx(Math.max(0, H.travel.needM.min), 0)}-${fx(Math.max(0, H.travel.needM.max), 0)} m)`);
        else if (H.travel.state === 'maybe') st.push('travel rule: maybe held');
        if (H.lateJoin) st.push('app joined mid-mission: time before it is not counted'); if (H.minionsFull) st.push('minion cap full'); if (H.crHeld) st.push('CR gate maybe held');
        rows.push({ tdcls: { 1: H.inPess != null && H.inPess < 15 ? 'w' : '', 2: H.inExpect != null && H.inExpect < 15 ? 'w' : '' },
          cells: [H.first ? 'first horde' : 'next horde', sec(H.inPess), sec(H.inExpect), sec(H.inAvg), esc(`${H.src}; ${H.hordes} seen` + (st.length ? '; ' + st.join(', ') : ''))] });
      }
      if (CP.specials) {
        const P = CP.specials;
        P.pending.slice(0, 6).forEach((p, i) => rows.push({ tdcls: { 1: p.inPess < 10 ? 'w' : '' }, cells: [i === 0 ? 'special refill' : '', sec(p.inPess), sec(p.inExpect), sec(p.inAvg), i === 0 ? esc(`${P.src}; a kill opens a slot, breed rolls on refill; coordinated strikes not modelled`) : ''] }));
        if (!P.pending.length) rows.push({ cells: ['special refill', '-', '-', '-', esc(`${P.src}; no open slot seen (a kill opens one: ${fx(P.pessT, 0)}-${fx(P.avgT, 0)} s)`)] });
      }
      if (CP.assumed) rows.push({ tdcls: { 4: 'am' }, cells: ['replay', '', '', '', 'replay: Havoc 40 rules assumed (the replay session has no Havoc mutators); a seek restarts the estimate'] });
      if (CP.ramp) rows.push({ tdcls: { 4: 'mu' }, cells: ['speed-up', '', '', '', esc(`modelled ramp ${fx(CP.ramp.pct * 100, 0)}% (hordes x${fx(CP.ramp.hordes, 2)}, specials x${fx(CP.ramp.specials, 2)})${CP.ramp.waiting ? ', held until a player dies or 120-200 s' : ''}; upper bound, the game only ramps in build-up states`)] });
      if (CP.eventActive || CP.eventBursts) rows.push({ tdcls: { 4: 'w' }, cells: ['event', '', '', '', esc(`mid-mission event${CP.eventActive ? ' active' : ''}: its spawns are not counted (${fx(CP.eventBursts)} bursts skipped); horde estimate less reliable`)] });
      table('t-next', [['client est.', 84], ['earliest', 56, 1], ['expect', 56, 1], ['typical', 56, 1], ['basis / state', null]], rows);
    } else table('t-next', [['next spawn', 74], ['type', 170], ['in', 54, 1], ['stinger', 54, 1], ['enemies', null]], nx,
      { empty: S.host ? 'no pacing data yet' : 'no Havoc horde ruleset in this mission: next horde / special timers need the host' });
    table('t-caps2', [['cap', 110], ['now / cap', null], ['source', 60], ['rule', 260]],
      K.rows.map((r) => ({ tdcls: { 2: r.exact ? 'ok' : 'mu' }, cells: [esc(r.label), bar(r.fill, `${fx(r.cur)} / ${fx(r.cap)}`), r.exact ? 'game' : 'estimate', esc(r.note)] })));
    const H = K.horde;
    const mods = (K.modifiers || []).map((m) => `${m.name}${m.level != null ? ' ' + m.level : ''}`).join(', ');
    kv('kv-director', [
      ['difficulty', `c${fx(K.c)} r${fx(K.r)} ${K.havoc ? 'Havoc' : ''}`], ['pacing state', K.host ? `${K.state || '-'} ${fx(K.stateS, 0)}s` : 'host only'],
      ['tension', K.host ? `${fx(K.tension, 0)} / ${fx(K.maxTension, 0)}` : `max ${fx(K.maxTension, 0)} (host only)`], ['tension gain', K.tensionMod === 1 ? 'x1' : 'x0.5 (auric tension)'],
      ['death maxes tension', K.deathMaxes ? `yes (${K.aliveForTension} alive)` : `no (${K.aliveForTension} alive)`], ['all spawn types', K.allowAll ? 'every state' : 'by state'],
      ['horde timer', K.host && H.timer != null ? `${fx(H.timer, 0)} / ${fx(H.nextAt, 0)}${H.timeBased ? ' s' : ' m'}` : (H.timeBased ? 'time-based' : 'travel-based')],
      ['horde mode', H.override ? `override max ${H.override.max}, waves ${H.override.waves_s}s, timer ${H.override.timer.join('-')}s` : (H.timeBased ? 'time-based' : `travel; still ${H.stillS}s -> seconds`)],
      ['hordes triggered', K.host ? `${fx(H.triggered)} (1 per ${fx(H.reqM, 0)} m) wave ${fx(H.wave)}` : 'host only'], ['still timer', H.sinceFwd != null ? `${fx(H.sinceFwd, 0)} / ${H.stillS}s` : 'host only'],
      ['horde rate', H.rate ? `x${fx(1 + H.rate, 2)} (Havoc)` : 'x1'], ['next special', K.host && K.specialsNext != null ? `${fx(K.specialsNext, 0)}` : 'host only'],
      ['ramp waiting', K.host ? (K.rampWait ? 'yes (death/down clears)' : 'no') : 'host only'], ['terror points', `x${fx(K.terror.pointScale, 2)}${K.terror.pointMod ? ` x${fx(1 + K.terror.pointMod, 2)}` : ''}, cap ${fx(K.terror.maxPoints, 0)}`],
      ['terror delays', `x${fx(K.terror.delayScale, 2)}`], ['Havoc modifiers', mods || '-'],
    ]);
    $('dir-muts').textContent = (K.mutators || []).length ? 'mutators: ' + K.mutators.join(', ') : '';
    $('cap-src').textContent = K.host ? '[host: game values]' : '[client: template values; counts are estimates]';
  }
  kv('kv-cap', [['minions', fx(c.total)], ['horde', fx(c.horde || 0)], ['roamer', fx(c.roamer || 0)], ['elite', fx(c.elite || 0)],
    ['ogryn', fx(c.ogryn || 0)], ['special', fx((c.special || 0) + (c.armored || 0))], ['monster', fx(c.monster || 0)], ['captain', fx(c.captain || 0)],
    ['aggroed', K && K.host ? fx(K.rows.find((r) => r.key === 'terror_aggro').cur) : 'host only'], ['other', fx(c.other || 0)], ['', ''], ['', '']]);
}
function renderCounters(f) {
  const pairs = Object.keys(f.counters).filter((k) => !/^(spawn|death|removed):/.test(k)).sort().map((k) => [k, fx(f.counters[k])]);
  while (pairs.length % 4) pairs.push(['', '']);
  kv('kv-counters', pairs.length ? pairs : [['-', '-'], ['', ''], ['', ''], ['', '']]);
}
const SCORE_COLS = [['kills', 'total_kills'], ['dmg', '_total_damage'], ['spec', 'specials_killed'], ['elite', 'elites_killed'], ['aggro', 'enemies_aggroed'], ['crits', 'critical_hits'], ['heads', 'headshots'], ['dmg taken', 'damage_taken'], ['downs', 'downs'], ['revives', 'revives_and_rescues']];
function renderScore() {
  const sb = slow && slow.scoreboard;
  if (!sb || Array.isArray(sb)) { table('t-score', [['', null]], [], { empty: 'QIangIQsAnotherScoreboard not loaded or no data yet' }); return; }
  table('t-score', [['name', 70]].concat(SCORE_COLS.map((c) => [c[0], null, 1])),
    arr(slow.team).map((p) => ({ cls: p.self ? 'sel' : '', cells: [esc(p.name)].concat(SCORE_COLS.map((c) => { const v = sb[c[1]] && sb[c[1]][String(p.slot)]; return v == null ? '-' : fx(v); })) })));
}
const BREED_NAME = (id) => { const f = last && last.f; if (!f || !f.breeds) return id; const i = f.breeds.indexOf(id); return (i >= 0 && f.loc && f.loc[i]) || id; };
const SPARK = '▁▂▃▄▅▆▇█';
function spark(vals) {
  const xs = vals.filter((x) => typeof x === 'number'); if (!xs.length) return '';
  const lo = Math.min(...xs), hi = Math.max(...xs);
  return vals.slice(-60).map((x) => (typeof x !== 'number' ? ' ' : SPARK[hi > lo ? Math.min(7, Math.floor((x - lo) / (hi - lo) * 8)) : 3])).join('');
}
function renderDirector(f, v) {
  const d = f.dir || {}; const m = (slow && slow.mission) || {};
  kv('kv-dir', [['pacing state', d.pacing_state ?? 'n/a (not host)'], ['state for s', fx(d.pacing_state_s, 1)], ['tension', fx(d.tension, 1)], ['progress m', fx(d.mission_progress_m, 0)],
    ['lead m', fx(d.path_lead_m, 1)], ['path %', d.path_pct != null ? fx(d.path_pct * 100, 1) : '-'], ['fwd stall s', fx(d.fwd_stall_s, 1)], ['back stall s', fx(d.back_stall_s, 1)],
    ['circumstance', m.circumstance || '-'], ['cr alive', fx(v.crTotal, 1)], ['havoc', m.havoc_rank ? String(m.havoc_rank) : '-'], ['faction', m.faction || '-']]);
  const lead = d.path_lead_m;
  table('t-path', [['#', 14], ['name', 80], ['path m', 60, 1], ['behind lead', 80, 1], ['', null]],
    arr(slow && slow.team).map((p) => { const q = f.slots[p.slot] || {}; const gap = lead != null && q.path_d != null ? lead - q.path_d : null;
      return { tdcls: { 3: gap > 25 ? 'w' : '' }, cells: [fx(p.slot), esc(p.name), fx(q.path_d, 1), fx(gap, 1), ''] }; }), { empty: 'no path data' });
}
function renderTrends(v) {
  const h = v.hist; const last = h[h.length - 1] || {};
  const row = (label, key, d, mul = 1) => [esc(label), fx(last[key] != null ? last[key] * mul : null, d), spark(h.map((s) => s[key]))];
  table('t-trends', [['series', 70], ['now', 50, 1], ['last 60 s', null]].map((c, i) => i === 2 ? c : c),
    [row('minions', 'minions', 0), row('cr alive', 'cr', 1), row('my tgh %', 'tg', 0, 100), row('team tgh %', 'team_tg', 0, 100), row('dps 5s', 'dps', 0), row('tension', 'tension', 1), row('lead m', 'lead', 0)]
      .map((r) => ({ tdcls: { 2: 'spark' }, cells: r })));
  const by = {}; for (const e of v.feed) { const k = e.breed; by[k] = by[k] || { s: 0, d: 0 }; by[k][e.kind === 'spawn' ? 's' : 'd']++; }
  table('t-rates', [['breed (non-horde)', null], ['spawned 60s', 76, 1], ['died 60s', 60, 1]],
    Object.keys(by).sort((a, b) => by[b].s - by[a].s).map((k) => [esc(BREED_NAME(k)), fx(by[k].s), fx(by[k].d)]), { empty: 'no non-horde spawns in 60 s' });
}
// map POIs (topdown.json) projected onto the map's main path polyline, as distances along it
let poiPath = null;
function projectPois(map) {
  poiPath = null;
  if (!map || !map.ok || !map.path || !map.path.length) return;
  const pts = map.path.flat(); const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  const proj = (x, y, z) => { let best = 1e18, at = 0; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; const vx = b[0] - a[0], vy = b[1] - a[1], vz = b[2] - a[2]; const L2 = vx * vx + vy * vy + vz * vz || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (y - a[1]) * vy + (z - a[2]) * vz) / L2)); const px = a[0] + vx * t, py = a[1] + vy * t, pz = a[2] + vz * t; const d = (x - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2; if (d < best) { best = d; at = cum[i - 1] + Math.sqrt(L2) * t; } } return at; };
  poiPath = { total: cum[cum.length - 1], proj, pois: (map.pois || []).filter((p) => /objective|luggable|side_mission|medicae|grimoire|scripture|martyr_skull/.test(p.c)).map((p) => ({ c: p.c, s: proj(p.p[0], p.p[1], p.p[2]) })) };
}
const POI_COL = { objective: '#0a5ad8', luggable: '#0a5ad8', side_mission: '#a07000', medicae: '#008000', grimoire: '#800080', scripture: '#a07000', martyr_skull: '#555' };
function renderProgress(f, v) {
  const P = v.path; const r = $('route'); const W = r.clientWidth || 700;
  // game values when present, else the map polyline
  const total = P.total || (poiPath && poiPath.total) || null;
  const meMap = poiPath && f.me ? poiPath.proj(f.me.x, f.me.y, f.me.z) : null;
  const me = P.me ?? meMap; const lead = P.lead ?? me;
  if (!total || me == null) { r.innerHTML = '<span class="lbl">no main path data yet</span>'; }
  else {
    const X = (s) => Math.max(0, Math.min(W - 2, s / total * W));
    let h = `<div class="rail"></div><div class="done" style="width:${X(lead)}px"></div>`;
    // POIs use the map polyline scale; shift by (me_game - me_map) so they line up with game distances
    const shift = P.me != null && meMap != null ? P.me - meMap : 0;
    if (poiPath) for (const p of poiPath.pois) h += `<div class="mk low" style="left:${X(p.s + shift)}px;color:${POI_COL[p.c] || '#555'}" title="${esc(p.c)}">${p.c === 'medicae' ? '+' : p.c === 'grimoire' ? 'G' : p.c === 'scripture' ? 'S' : p.c === 'martyr_skull' ? 'k' : 'o'}</div>`;
    for (const b of P.beacons || []) h += `<div class="mk low" style="left:${X(b)}px;color:#606060" title="respawn beacon">R</div>`;
    for (const m of v.medicae) if (m.path_d != null) h += `<div class="mk low" style="left:${X(m.path_d)}px;color:#008000">${fx(m.charges)}</div>`;
    for (const p of arr(slow && slow.team)) { const q = f.slots[p.slot] || {}; const d = p.self ? me : q.path_d; if (d == null) continue; h += `<div class="mk" style="left:${X(d)}px;color:${p.self ? '#c00000' : '#1e6fd9'}"><i></i>${esc(p.self ? 'you' : p.name)}</div>`; }
    h += `<span class="lbl">you ${fx(me)} / ${fx(total)} m (${fx(me / total * 100, 1)}%)  lead ${fx(lead)} m  left ${fx(total - lead)} m${P.nextBeacon != null ? `  respawn moves on in ${fx(P.nextBeacon - 25 - lead)} m` : ''}</span>`;
    r.innerHTML = h;
  }
  table('t-obj', [['objective', null], ['type', 66], ['stage', 40, 1], ['%', 40, 1], ['count', 44, 1], ['t left', 44, 1], ['fills in', 54, 1]],
    v.objectives.map((o) => [esc(o.name), esc(o.type), o.stages ? `${fx(o.stage)}/${fx(o.stages)}` : '-', o.p == null ? '-' : fx(o.p * 100), o.inc_max ? `${fx(o.inc)}/${fx(o.inc_max)}` : '-', o.time_left == null ? '-' : fx(o.time_left, 0) + 's', o.eta == null ? '-' : fx(o.eta, 0) + 's']), { empty: 'no active objective' });
  const span = (c) => c.lo == null ? '-' : c.hi == null ? `>= ${fx(c.lo, 0)}s (gate)` : Math.abs(c.hi - c.lo) < 0.5 ? `${fx(c.lo, 0)}s` : `${fx(c.lo, 0)}-${fx(c.hi, 0)}s`;
  const evEmpty = v.host ? 'no active event' : 'no timed objective (terror event steps: host only)';
  table('t-ev', [['event', null], ['countdown', 110], ['in', 92, 1], ['step', 76]],
    v.countdowns.map((c) => ({ tdcls: { 2: c.lo != null && c.lo < 10 ? 'w' : c.est ? 'mu' : '' }, cells: [esc(c.name.replace(/_/g, ' ')), esc(c.what), span(c), esc(c.step || '')] })), { empty: evEmpty });
  table('t-med', [['medicae', null], ['charges', 52, 1], ['ahead m', 56, 1], ['direct m', 56, 1]],
    v.medicae.slice(0, 6).map((m, i) => ({ cls: i === 0 && m.ahead != null && m.ahead >= -5 ? 'sel' : '', tdcls: { 1: m.charges === 0 ? 'w' : 'ok' }, cells: [i === 0 ? 'next' : '', `${fx(m.charges)}/${fx(m.max)}`, m.ahead == null ? '-' : sgn(m.ahead, 0), fx(m.d, 0)] })), { empty: 'no medicae data' });
}
function renderPlan(v) {
  const rows = [];
  for (const g of v.plan) rows.push({ tdcls: { 4: 'w' }, cells: [esc(g.kind), esc(BREED_NAME(g.breed) || '-'), fx(g.trigger, 0), g.ahead == null ? '-' : sgn(g.ahead, 0), '100%'] });
  for (const t of v.twins) if (t.p > 0 || !t.passed) rows.push({ tdcls: { 4: t.p > 0.5 ? 'w' : t.p > 0 ? 'am' : 'mu' }, cells: ['twins cand.', `section ${fx(t.section)}`, fx(t.trigger, 0), v.path.lead == null ? '-' : sgn(t.trigger - v.path.lead, 0), fx(t.p * 100, 1) + '%'] });
  const head = v.host ? `plan${v.gate === 0 ? ' HELD' : ''}` : 'spawns (host only)';
  table('t-plan', [[`${head}${v.twinsActive ? ' (twins)' : ''}`, 84], ['breed / section', null], ['trigger', 48, 1], ['ahead', 44, 1], ['chance', 50, 1]], rows, { empty: v.twinsActive ? 'no candidates read' : 'nothing planned or readable' });
}
function renderNear(v) {
  // id / class restored (cut for space before the panels took turns)
  table('t-near', [['id', 40, 1], ['breed', null], ['class', 54], ['cr', 30, 1], ['m', 40, 1], ['brg', 32, 1], ['dz', 36, 1], ['hp', 38, 1]],
    v.near.map((u) => ({ tdcls: { 1: u.cls === 'monster' || u.cls === 'captain' || u.cls === 'special' ? 'w' : u.cls === 'elite' || u.cls === 'ogryn' ? 'am' : 'mu' },
      cells: [fx(u.id), esc(u.breed), esc(u.cls), u.cr == null ? '-' : fx(u.cr, 1), fx(u.d, 1), brg(u.brg), sgn(u.dz), u.hp == null ? '-' : fx(u.hp * 100) + '%'] })), { empty: 'no minions' });
}
const pocketName = (n) => (n ? String(n).replace(/_pocketable(_small)?$/, '').replace(/^syringe_/, '').replace(/_/g, ' ') : '');
function renderKills(v) {
  const N = names();
  table('t-kills', [['t', 48, 1], ['player', 110], ['killed', null], ['group', 70]],
    (v.kills || []).slice().reverse().map((k) => ({ tdcls: { 3: k.group === 'boss' ? 'w' : '' }, cells: [mmss(k.t), esc(N[k.slot] || 'slot ' + k.slot), esc(k.breed), esc(k.group)] })), { empty: 'no elite, special or boss kills yet' });
}
function renderLog(v) {
  table('t-log', [['t', 48, 1], ['kind', 44], ['event', null]], v.log.slice(0, 60).map((e) => ({ tdcls: { 1: e.src === 'warn' ? 'w' : '' }, cells: [mmss(e.t), esc(e.src), esc(String(e.text).split(' ').map((w) => BREED_NAME(w)).join(' '))] })), { empty: 'nothing yet' });
}

function renderTool(f, v) {
  $('f-time').textContent = mmss(f.t);
  const m = (slow && slow.mission) || {};
  $('f-mission').textContent = m.id || '-'; $('f-havoc').textContent = m.havoc_rank ? `${m.havoc_rank} ${m.faction || ''}` : '-';
  $('f-minions').textContent = String(v.counts.total);
  { const hz = v.caps && v.caps.gates.find((r) => r.type === 'hordes'); $('f-cap').textContent = hz && hz.thr ? `${fx(hz.cr, 0)}/${fx(hz.thr, 0)} horde CR` : '-'; }
  $('f-dps').textContent = fx(v.dps.cur5);
  $('f-replay').hidden = !f.replay;
  $('f-private').hidden = !(slow && slow.mission && slow.mission.private);
  $('title-text').textContent = `${relay && relay.watching ? 'WATCHING FRIEND - ' : ''}QIQ Companion - ${m.id || f.screen} - ${status}`;
  $('s-seq').textContent = `seq ${f.seq}`; $('s-cost').textContent = `link ${fx(f.cost_ms, 2)} ms/tick`; $('s-units').textContent = `units ${f.units.length}`;
  $('s-err').textContent = `errors ${slow && slow.errors ? Object.keys(slow.errors).length : 0}`;
}

function onFrame({ f, v }) {
  last = { f, v };
  v.names = names();
  v.breedName = BREED_NAME;
  { const mine = arr(slow && slow.team).find((p) => p.self); v.mySlot = mine ? mine.slot : null; }
  const m = slow && slow.mission && slow.mission.id;
  if (m && m !== mapMission) { mapMission = m; if (window.QIQPack) setTimeout(() => QIQPack.schedule(true), 3000); Q.getMap(m).then((d) => { mapView.setMap(d); projectPois(d); $('map-src').textContent = d && d.ok ? `[${d.source}: ${m}; positions: U]` : `[no floor plan: ${d && d.reason}]`; }); }
  renderTool(f, v);
  if (tab === 'mission') {
    renderSquad(f, v); renderLoadout(f); renderStats(f); renderSelf(f, v); renderBuffs(f); renderBreeds(v); renderSpecials(v); renderCap(v); renderScore(); renderKills(v); renderLog(v); renderDirector(f, v); renderTrends(v); renderNear(v); renderProgress(f, v); renderPlan(v);
    if (window.QIQHud) QIQHud.frame(f, v);
    if (window.QIQPack) QIQPack.schedule();
    mapView.draw(f, v);
    $('map-info').textContent = f.me ? `x ${fx(f.me.x, 1)} y ${fx(f.me.y, 1)} z ${fx(f.me.z, 1)} hdg ${brg(f.me.h)}  zoom ${fx(mapView.ppm, 1)} px/m\nminions ${v.counts.total}  band ${mapView.band ? mapView.band.join('..') : '-'} m` : '';
  }
}

// ------------------------------------------------------------------ lobby / mods / dev
// ------------------------------------------------------------------ report (lib/report.js)
let repSel = null;
const hms = (s) => (s == null ? '-' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`);
async function renderReports() {
  const names = await Q.reports.list(); const live = await Q.reports.current();
  const rows = (live ? [{ name: '', label: `in progress: ${live.mission}` }] : []).concat(names.map((n) => ({ name: n, label: n.replace(/\.json$/, '').replace(/^(\d{4}-\d\d-\d\d)T(\d\d)-(\d\d).*?_/, '$1 $2:$3  ') })));
  table('t-reports', [['mission', null]], rows.map((r) => ({ cls: (r.name || null) === repSel ? 'sel' : '', cells: [`<span class="rep-pick" data-n="${esc(r.name)}" style="cursor:pointer">${esc(r.label)}</span>`] })), { empty: 'no missions recorded yet' });
  for (const el of document.querySelectorAll('.rep-pick')) el.onclick = () => { repSel = el.dataset.n || null; renderReports(); };
  const R = repSel ? await Q.reports.read(repSel) : (live || (names[0] ? await Q.reports.read(names[0]) : null));
  if (!R) return;
  $('rep-src').textContent = R.live ? '[in progress]' : `[${R.started_at || ''}]`;
  kv('kv-rep', [['mission', esc(R.mission)], ['duration', hms(R.duration_s)], ['havoc', R.havoc_rank ?? '-'], ['circumstance', esc(R.circumstance || '-')],
    ['replay', R.replay ? 'yes' : 'no'], ['modifiers', (R.havoc_modifiers || []).length], ['outcome', esc(R.outcome || '-')], ['session', R.private == null ? '-' : R.private ? 'private' : 'public']]);
  const P = Object.values(R.players || {}).sort((a, b) => Number(a.slot) - Number(b.slot));
  const rowsDef = [['alive', (o) => hms(o.alive_s)], ['downed time', (o) => hms(o.downed_s)], ['downs', (o) => o.downs], ['deaths', (o) => o.deaths],
    ['disabled time', (o) => hms(o.disabled_s)], ['disabled by', (o) => Object.entries(o.disables || {}).map(([k, n]) => `${k.toLowerCase()} ${n}`).join(', ') || '-'],
    ['out of coherency', (o) => hms(o.out_of_coherency_s)], ['toughness breaks', (o) => o.toughness_breaks], ['lowest health %', (o) => (o.min_hp_pct == null ? '-' : Math.round(o.min_hp_pct))],
    ['distance m', (o) => o.distance_m], ['ability uses', (o) => o.ability_uses], ['blitz uses', (o) => o.blitz_uses], ['peak peril %', (o) => fx(o.peak_peril, 0)],
    ['damage dealt', (o) => fx(o.damage, 0)], ['hits', (o) => fx(o.hits)], ['crits', (o) => fx(o.crits)], ['weakspot hits', (o) => fx(o.weakspots)], ['kills (killing blows)', (o) => fx(o.kills)], ['damage taken', (o) => fx(o.damage_taken, 0)],
    ['crit rate %', (o) => (o.hits ? fx(o.crits / o.hits * 100, 1) : '-')], ['weakspot rate %', (o) => (o.hits ? fx(o.weakspots / o.hits * 100, 1) : '-')],
    ['damage / min', (o) => (o.damage != null && o.alive_s ? fx(o.damage / (o.alive_s / 60), 0) : '-')],
    ['friendly fire dealt', (o) => fx(o.ff_dealt, 0)], ['friendly fire taken', (o) => fx(o.ff_taken, 0)],
    ['damage melee / ranged / other', (o) => (o.dmg_melee == null && o.dmg_ranged == null ? '-' : `${fx(o.dmg_melee, 0)} / ${fx(o.dmg_ranged, 0)} / ${fx(o.dmg_other, 0)}`)],
    ['damage to bosses', (o) => fx(o.dmg_boss, 0)], ['biggest hit', (o) => fx(o.biggest_hit, 0)],
    ['kills boss / elite / special / lesser', (o) => (o.kills_elite == null && o.kills_lesser == null ? '-' : `${fx(o.kills_boss || 0)} / ${fx(o.kills_elite || 0)} / ${fx(o.kills_special || 0)} / ${fx(o.kills_lesser || 0)}`)],
    ['best kill streak (no down)', (o) => o.best_streak], ['dodges / slides', (o) => (o.dodge_rolls == null ? '-' : `${fx(o.dodge_rolls)} / ${fx(o.slides || 0)}`)], ['attacks dodged', (o) => fx(o.dodges)],
    ['damage received boss / elite / special / lesser', (o) => (o.taken_lesser == null && o.taken_elite == null ? '-' : `${fx(o.taken_boss || 0, 0)} / ${fx(o.taken_elite || 0, 0)} / ${fx(o.taken_special || 0, 0)} / ${fx(o.taken_lesser || 0, 0)}`)],
    ['damage received melee / ranged / other', (o) => (o.taken_melee == null && o.taken_ranged == null ? '-' : `${fx(o.taken_melee || 0, 0)} / ${fx(o.taken_ranged || 0, 0)} / ${fx(o.taken_other || 0, 0)}`)],
    ['blocks boss / elite / special / lesser', (o) => (o.blocks_lesser == null && o.blocks_elite == null ? '-' : `${fx(o.blocks_boss || 0)} / ${fx(o.blocks_elite || 0)} / ${fx(o.blocks_special || 0)} / ${fx(o.blocks_lesser || 0)}`)], ['toughness damage taken', (o) => fx(o.toughness_taken, 0)], ['blocks (broken)', (o) => (o.blocks == null ? '-' : `${fx(o.blocks)} (${fx(o.blocks_broken || 0)})`)],
    ['clutch (last standing)', (o) => (o.clutches ? `${o.clutches}x, ${hms(o.clutch_s)}` : '-')],
    ['loadout', (o) => (o.loadout ? [o.loadout.ability, o.loadout.blitz, o.loadout.melee, o.loadout.ranged].filter(Boolean).join(', ') : '-')],
    ['account', (o) => o.account || '-'], ['true level / prestige', (o) => (o.true_level ? `${o.true_level} / ${o.prestige ?? '-'}` : '-')]];
  const head = [['', 140]].concat(P.map((o) => [esc(`${o.name || 'slot ' + o.slot}${o.self ? ' (you)' : ''}`), null, 1]));
  table('t-rep-players', head, rowsDef.map(([k, fn]) => [esc(k), ...P.map((o) => esc(String(fn(o) ?? '-')))]), { empty: 'no players' });
  const SB = R.scoreboard || {}; const stats = Object.keys(SB).sort();
  table('t-rep-score', [['stat', 180]].concat(P.map((o) => [esc(o.name || 'slot ' + o.slot), null, 1])),
    stats.map((k) => [esc(k.replace(/^_/, '').replace(/_/g, ' ')), ...P.map((o) => fx((SB[k] || {})[o.slot]))]), { empty: 'no scoreboard data (QIangIQsAnotherScoreboard not loaded)' });
  const S = R.self || {}; const n = S.shots || 0;
  kv('kv-rep-self', [['damage', fx(S.damage)], ['kills', fx(S.kills)], ['hits', fx(S.hits)], ['crits', fx(S.crits)], ['weakspots', fx(S.weakspots)], ['shots', fx(S.shots)],
    ['accuracy', n ? fx(S.shots_hit / n * 100, 1) + '%' : '-'], ['weakspot acc', n ? fx(S.shots_weakspot / n * 100, 1) + '%' : '-']]);
  // account lifetime stats (GlobalStat's list, Managers.stats:read_user_stat), with this mission's change
  const G1 = R.global_stats_end || {}; const G0 = R.global_stats_start || {}; const gk = Object.keys(G1).filter((k) => G1[k]).sort();
  // downs / deaths with their cause, and joins / leaves / bot takeovers (Information Overload lethality and departures)
  if (!$('t-rep-causes')) { const fs = document.createElement('fieldset'); fs.style.flex = '0 0 auto'; fs.innerHTML = '<legend>Downs and deaths <span class="src">[last minion hit within 3 s]</span></legend><div class="lv"><table id="t-rep-causes"></table></div>'; $('rep-timeline').parentElement.before(fs); }
  const pname = (slot) => { const o = (R.players || {})[String(slot)]; return o ? o.name || 'slot ' + slot : 'slot ' + slot; };
  table('t-rep-causes', [['time', 60, 1], ['player', 160], ['what', 80], ['cause', null]],
    [...(R.causes || []).map((c) => [hms(c.t), esc(pname(c.slot)), c.state === 'DEAD' ? 'died' : 'downed', esc(c.cause)]),
     ...(R.roster_events || []).map((e) => [hms(e.t), esc(e.from || e.to || ''), e.to == null ? 'left' : e.from == null ? 'joined' : 'replaced', esc(e.to || '')])].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })),
    { empty: 'no downs, deaths or roster changes recorded' });
  if (!$('t-rep-global')) { const fs = document.createElement('fieldset'); fs.style.flex = '0 0 auto'; fs.innerHTML = '<legend>Account lifetime <span class="src">[GlobalStat list, Managers.stats]</span></legend><div class="lv"><table id="t-rep-global"></table></div>'; $('rep-timeline').parentElement.before(fs); }
  table('t-rep-global', [['stat', null], ['total', 110, 1], ['this mission', 100, 1]], gk.map((k) => [esc(k.replace(/^total_/, '').replace(/_/g, ' ')), fx(G1[k]), G0[k] != null ? fx(G1[k] - G0[k]) : '-']), { empty: 'no account stats (read off the main menu every 30 s)' });
  // buff uptime, you only (as the uptime mod: local buffs), top 25 by time active
  const UP = Object.entries(R.uptime || {}).map(([k, e]) => ({ k, ...e, pct: e.pct ?? null })).sort((a, b) => b.s - a.s).slice(0, 25);
  if (!$('t-rep-uptime')) { const fs = document.createElement('fieldset'); fs.style.flex = '0 0 auto'; fs.innerHTML = '<legend>Buff uptime (you) <span class="src">[F lines, time active / mission]</span></legend><div class="lv"><table id="t-rep-uptime"></table></div>'; $('rep-timeline').parentElement.before(fs); }
  table('t-rep-uptime', [['buff', null], ['active', 70, 1], ['uptime %', 70, 1], ['max stacks', 70, 1], ['timed', 50]], UP.map((e) => [esc(e.k), hms(e.s), e.pct == null ? '-' : fx(e.pct, 1), fx(e.max_stacks), e.timed ? 'yes' : '']), { empty: 'no buffs recorded' });
  // timeline: one row per player, health (red) and toughness (blue), 0..100 %
  const T = R.timeline || []; const end = (T.length && T[T.length - 1].t) || 1; const W = 900, H = 46;
  const line = (o, i) => T.map((smp) => { const e = smp.p.find((x) => String(x[0]) === String(o.slot)); return e && e[i] != null ? `${(smp.t / end * W).toFixed(1)},${(H - e[i] / 100 * H).toFixed(1)}` : null; }).filter(Boolean).join(' ');
  $('rep-timeline').innerHTML = P.map((o) => `<div style="display:flex;align-items:center;gap:6px"><span style="width:130px">${esc(o.name || 'slot ' + o.slot)}</span>`
    + `<svg width="${W}" height="${H}" style="background:#fff;border:1px solid #808080"><polyline fill="none" stroke="#c00000" stroke-width="1.2" points="${line(o, 1)}"/>`
    + `<polyline fill="none" stroke="#1e6fd9" stroke-width="1.2" points="${line(o, 2)}"/></svg></div>`).join('')
    + `<div class="mu" style="margin-top:2px">red: health %, blue: toughness %, ${hms(end)} total</div>`;
}

function renderLobby() {
  const p = arr(slow && slow.party && slow.party.members);
  table('t-party', [['name', 160], ['account', 160], ['class', 70], ['lv', 40, 1], ['true lv', 60, 1], ['prestige', 60, 1], ['havoc hi', 60, 1], ['where', 120], ['ready', 60], ['havoc block', null]],
    p.map((m) => ({ cls: m.self ? 'sel' : '', cells: [esc(m.name), esc(m.account), esc(m.class_key), esc(m.level), esc(m.true_level), esc(m.prestige), esc(m.havoc_high), esc(m.where), m.not_ready ? 'NO' : (slow.party.voting ? 'yes' : '-'), esc(m.havoc_block)] })), { empty: 'no party data' });
  const rows = arr(slow && slow.lobby && slow.lobby.rows);
  table('t-orders', [['name', 160], ['rank', 50, 1], ['charges', 60, 1], ['location', 220], ['circumstances', null]],
    rows.map((r) => [esc(r.name), esc(r.order && r.order.rank), esc(r.order && r.order.charges), esc(r.order && r.order.location), esc(r.order && arr(r.order.circs).map((c) => c.name).join(', '))]), { empty: slow && slow.lobby && slow.lobby.available === false ? 'Havoc Auspex not loaded' : 'no orders' });
}
// ------------------------------------------------------------------ charts (one mission) and history (all saved)
// Data: the live or saved report (lib/report.js): 5 s timeline samples, per-player totals, events, buff uptime.
const CH = window.QIQCharts;
const slotColor = (slot) => CH.SERIES[(Number(slot) - 1) % 4] || CH.SERIES[7]; // a player keeps its colour by slot
const GROUPS = [['horde', 'horde'], ['roamer', 'roamer'], ['elite', 'elite'], ['special', 'special'], ['boss', 'monster / captain']];
let chSel = '', chList = null, chBusy = false;
async function renderCharts(rebuildList) {
  if (chBusy) return; chBusy = true;
  try {
    if (rebuildList || !chList) {
      const names = await Q.reports.list(); chList = names;
      const sel = $('ch-pick');
      sel.innerHTML = '<option value="">current mission (live)</option>' + names.map((n) => `<option value="${esc(n)}">${esc(n.replace(/\.json$/, '').replace(/^(\d{4}-\d\d-\d\d)T(\d\d)-(\d\d).*?_/, '$1 $2:$3  '))}</option>`).join('');
      sel.value = chSel; sel.onchange = () => { chSel = sel.value; renderCharts(false); };
    }
    if (chSel && !rebuildList && renderCharts.shown === chSel) return; // a saved report does not change
    let R = chSel ? await Q.reports.read(chSel) : await Q.reports.current();
    if (!R && !chSel && chList && chList[0]) { R = await Q.reports.read(chList[0]); $('ch-src').textContent = 'no mission running: showing the last saved one'; }
    else $('ch-src').textContent = R ? `${R.mission}${R.havoc_rank ? ', Havoc ' + R.havoc_rank : ''}${R.replay ? ', replay' : ''}${R.live ? ', live (updates every 2 s)' : ''}` : '';
    renderCharts.shown = chSel;
    drawMissionCharts(R);
  } finally { chBusy = false; }
}
function drawMissionCharts(R) {
  const T = (R && R.timeline) || [];
  const P = Object.values((R && R.players) || {}).sort((a, b) => Number(a.slot) - Number(b.slot));
  const name = (o) => `${o.name || 'slot ' + o.slot}${o.self ? ' (you)' : ''}`;
  const perPlayer = (idx) => P.map((o) => ({ name: name(o), color: slotColor(o.slot), pts: T.map((smp) => { const e = (smp.p || []).find((x) => String(x[0]) === String(o.slot)); return [smp.t, e && e[idx] != null ? e[idx] : null]; }) }));
  const ev = (R && R.events) || [];
  const marks = ev.filter((e) => e.kind === 'DOWNED' || e.kind === 'DEAD').slice(0, 30).map((e) => { const o = P.find((q) => String(q.slot) === String(e.slot)); return { x: e.t, label: `${e.kind === 'DEAD' ? 'x' : '|'} ${o ? (o.name || '').slice(0, 8) : e.slot}` }; });
  const pct = (v) => `${CH.num(v)}%`;
  const none = 'no samples yet (a mission writes one every 5 s)';
  CH.line($('ch-hp'), perPlayer(1), { yMax: 100, yFmt: pct, marks, empty: none });
  CH.line($('ch-tg'), perPlayer(2), { yMax: 100, yFmt: pct, empty: none });
  CH.line($('ch-dmg'), perPlayer(4), { empty: 'no per-player damage in this report (Link 0.2.0 counters)' });
  CH.line($('ch-kills'), perPlayer(5), { empty: 'no per-player kills in this report' });
  CH.line($('ch-tgtaken'), perPlayer(7), { empty: 'no toughness damage in this report (Link from 2026-11-25)' });
  CH.line($('ch-dodges'), perPlayer(8), { empty: 'no attacks dodged in this report (Link from 2026-11-25)' });
  CH.line($('ch-rolls'), perPlayer(9), { empty: 'no dodge counts in this report (Link from 2026-11-25)' });
  // per minute: change of a running total over each 60 s
  const perMin = (idx) => P.map((o) => { const pts = []; let prev = null;
    for (const smp of T) { if (smp.t % 60 >= 5 && smp !== T[T.length - 1]) continue; const e = (smp.p || []).find((x) => String(x[0]) === String(o.slot)); const v = e && e[idx] != null ? e[idx] : null;
      if (v != null && prev && smp.t > prev.t) pts.push([smp.t, Math.round((v - prev.v) / ((smp.t - prev.t) / 60))]); if (v != null) prev = { t: smp.t, v }; }
    return { name: name(o), color: slotColor(o.slot), pts }; });
  CH.line($('ch-dodgepm'), perMin(9), { empty: 'needs at least two minutes of dodge counts' });
  CH.line($('ch-tgpm'), perMin(7), { empty: 'needs at least two minutes of toughness damage' });
  CH.line($('ch-enemies'), GROUPS.map(([k, label], i) => ({ name: label, color: CH.SERIES[i], pts: T.filter((s) => s.m).map((s) => [s.t, s.m[k]]) })), { stacked: true, empty: 'no enemy counts in this report (recorded from 2026-11-24)' });
  CH.line($('ch-dps'), [{ name: 'dps', color: CH.SERIES[0], pts: T.map((s) => [s.t, s.dps ?? null]) }], { empty: 'no dps samples in this report' });
  CH.line($('ch-peril'), [{ name: 'peril', color: CH.SERIES[1], pts: T.map((s) => [s.t, s.peril ?? null]) }], { yMax: 100, yFmt: pct, empty: 'no peril samples' });
  CH.line($('ch-tension'), [{ name: 'tension', color: CH.SERIES[6], pts: T.map((s) => [s.t, s.tension ?? null]) }], { empty: 'no tension (host only)' });
  const total = (k) => P.map((o) => ({ label: name(o), value: o[k] ?? null, color: slotColor(o.slot) }));
  CH.bars($('ch-dmg-bars'), total('damage'), { labelW: 150 });
  CH.bars($('ch-taken-bars'), total('damage_taken'), { labelW: 150 });
  CH.bars($('ch-ff'), total('ff_dealt').filter((i) => i.value), { labelW: 150, empty: 'no friendly fire' });
  // damage per minute: change of each player's running damage over each 60 s
  CH.line($('ch-dpm'), P.map((o) => { const pts = []; let prev = null;
    for (const smp of T) { if (smp.t % 60 >= 5 && smp !== T[T.length - 1]) continue; const e = (smp.p || []).find((x) => String(x[0]) === String(o.slot)); const v = e && e[4] != null ? e[4] : null;
      if (v != null && prev && smp.t > prev.t) pts.push([smp.t, Math.round((v - prev.v) / ((smp.t - prev.t) / 60))]); if (v != null) prev = { t: smp.t, v }; }
    return { name: name(o), color: slotColor(o.slot), pts }; }), { empty: 'needs at least two minutes of per-player damage' });
  const lab = P.map((o) => (o.name || 'slot ' + o.slot) + (o.self ? ' (you)' : ''));
  const anyType = P.some((o) => o.dmg_melee != null || o.dmg_ranged != null);
  CH.columns($('ch-dtype'), anyType ? lab : [], [['melee', 'dmg_melee'], ['ranged', 'dmg_ranged'], ['other (explosions, DoT, ...)', 'dmg_other']].map(([n, k], i) => ({ name: n, color: CH.SERIES[i], vals: P.map((o) => o[k] || 0) })),
    { padR: 12, empty: 'no attack-type split in this report (Link from 2026-11-24)' });
  const anyKill = P.some((o) => o.kills_lesser != null || o.kills_elite != null);
  CH.columns($('ch-kgroup'), anyKill ? lab : [], [['monster / captain', 'kills_boss'], ['elite', 'kills_elite'], ['special', 'kills_special'], ['horde / roamer', 'kills_lesser']].map(([n, k], i) => ({ name: n, color: CH.SERIES[i], vals: P.map((o) => o[k] || 0) })),
    { padR: 12, empty: 'no kill groups in this report (Link from 2026-11-24)' });
  const GRP4 = [['monster / captain', 'boss'], ['elite', 'elite'], ['special', 'special'], ['horde / roamer', 'lesser']];
  const has = (k) => P.some((o) => o[k] != null);
  CH.columns($('ch-recv'), has('taken_lesser') || has('taken_elite') ? lab : [], GRP4.map(([n, k], i) => ({ name: n, color: CH.SERIES[i], vals: P.map((o) => o['taken_' + k] || 0) })), { padR: 12, empty: 'no defense data in this report (Link from 2026-11-25)' });
  CH.columns($('ch-recvtype'), has('taken_melee') || has('taken_ranged') ? lab : [], [['melee', 'taken_melee'], ['ranged', 'taken_ranged'], ['other', 'taken_other']].map(([n, k], i) => ({ name: n, color: CH.SERIES[i], vals: P.map((o) => o[k] || 0) })), { padR: 12, empty: 'no defense data in this report' });
  CH.columns($('ch-blocks'), has('blocks_lesser') || has('blocks_elite') ? lab : [], GRP4.map(([n, k], i) => ({ name: n, color: CH.SERIES[i], vals: P.map((o) => o['blocks_' + k] || 0) })), { padR: 12, empty: 'no block groups in this report' });
  const cz = {}; for (const c of (R && R.causes) || []) cz[c.cause] = (cz[c.cause] || 0) + 1;
  CH.line($('ch-fps'), [{ name: 'fps', color: CH.SERIES[0], pts: T.map((s) => [s.t, s.fps ?? null]) }], { empty: 'no frame data in this report (Link from 2026-11-24)' });
  CH.line($('ch-worst'), [{ name: 'worst frame', color: CH.SERIES[1], pts: T.map((s) => [s.t, s.worst_ms ?? null]) }], { yFmt: (v) => CH.num(v) + ' ms', empty: 'no frame data in this report' });
  CH.line($('ch-cpu'), [{ name: 'CPU', color: CH.SERIES[2], pts: T.map((s) => [s.t, s.cpu ?? null]) }], { yFmt: (v) => CH.num(v, 1) + '%', empty: 'no CPU samples (Darktide was not running)' });
  CH.line($('ch-ram'), [{ name: 'memory', color: CH.SERIES[6], pts: T.map((s) => [s.t, s.ram_mb ?? null]) }], { empty: 'no memory samples' });
  CH.bars($('ch-causes'), Object.entries(cz).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, n]) => ({ label: k, value: n, color: CH.SERIES[1] })), { labelW: 170, empty: 'no downs or deaths with a cause' });
  const U = Object.entries((R && R.uptime) || {}).map(([k, e]) => ({ k, pct: e.pct != null ? e.pct : (R && R.t1 > R.t0 ? e.s / (R.t1 - R.t0) * 100 : null), e }))
    .filter((x) => x.pct != null && x.e.timed).sort((a, b) => b.pct - a.pct).slice(0, 12);
  CH.bars($('ch-uptime'), U.map((x) => ({ label: x.k, value: Math.round(x.pct * 10) / 10, color: CH.SERIES[0], note: `max stacks ${x.e.max_stacks}` })), { labelW: 190, max: 100, fmt: (v) => v + '%', empty: 'no timed buffs recorded' });
}
async function renderHistory() {
  const rows = ((await Q.reports.summaries()) || []).slice().reverse(); // oldest first
  const lab = rows.map((r, i) => String(i + 1));
  const tip = (i) => { const r = rows[i]; return `${(r.ended_at || '').slice(0, 16).replace('T', ' ')}  ${r.mission}${r.havoc ? ' H' + r.havoc : ''}`; };
  const mins = rows.reduce((a, r) => a + r.duration_s, 0) / 60;
  const dpm = rows.filter((r) => r.my_damage != null && r.duration_s > 0).map((r) => r.my_damage / (r.duration_s / 60));
  const shots = rows.reduce((a, r) => a + (r.shots || 0), 0), hits = rows.reduce((a, r) => a + (r.shots_hit || 0), 0);
  $('hi-hero').innerHTML = [[rows.length, 'missions recorded'], [CH.num(mins / 60, 1) + ' h', 'time in missions'], [dpm.length ? CH.num(dpm.reduce((a, b) => a + b, 0) / dpm.length) : '-', 'your average damage / min'],
    [shots ? CH.num(hits / shots * 100, 1) + '%' : '-', 'your accuracy, all missions'], [rows.reduce((a, r) => a + r.my_downs, 0), 'times you went down'], [rows.reduce((a, r) => a + r.my_deaths, 0), 'times you died'],
    [(() => { const k = rows.filter((r) => r.outcome); return k.length ? CH.num(k.filter((r) => r.outcome === 'won').length / k.length * 100) + '%' : '-'; })(), 'missions won (with an outcome)'], [rows.reduce((a, r) => a + (r.my_clutches || 0), 0), 'clutches (last standing)']]
    .map(([v, l]) => `<div><b>${esc(String(v))}</b><span>${esc(l)}</span></div>`).join('');
  const o = { tipLabel: tip, empty: 'no saved missions yet (one is saved when a mission ends)' };
  CH.columns($('hi-dpm'), lab, [{ name: 'damage / min', color: CH.SERIES[0], vals: rows.map((r) => (r.my_damage != null && r.duration_s ? Math.round(r.my_damage / (r.duration_s / 60)) : 0)) }], o);
  CH.line($('hi-acc'), [{ name: 'accuracy', color: CH.SERIES[0], pts: rows.map((r, i) => [i + 1, r.shots ? Math.round(r.shots_hit / r.shots * 1000) / 10 : null]) },
    { name: 'weakspot', color: CH.SERIES[1], pts: rows.map((r, i) => [i + 1, r.shots ? Math.round(r.shots_weak / r.shots * 1000) / 10 : null]) }], { yMax: 100, yFmt: (v) => CH.num(v, 1) + '%', xFmt: (v) => `#${Math.round(v)}`, intX: true, empty: 'no ranged shots recorded' });
  CH.columns($('hi-downs'), lab, [{ name: 'downs', color: CH.SERIES[1], vals: rows.map((r) => r.downs) }, { name: 'deaths', color: CH.SERIES[6], vals: rows.map((r) => r.deaths) }], o);
  CH.columns($('hi-len'), lab, [{ name: 'minutes', color: CH.SERIES[2], vals: rows.map((r) => Math.round(r.duration_s / 6) / 10) }], Object.assign({ yFmt: (v) => CH.num(v, 1) }, o));
  CH.columns($('hi-share'), lab, [{ name: 'your share', color: CH.SERIES[0], vals: rows.map((r) => (r.team_damage && r.my_damage != null ? Math.round(r.my_damage / r.team_damage * 100) : 0)) }], Object.assign({ yMax: 100, yFmt: (v) => CH.num(v) + '%' }, o));
  const cz = {}; for (const r of rows) for (const c of r.causes || []) if (c.me) cz[c.cause] = (cz[c.cause] || 0) + 1;
  CH.bars($('hi-causes'), Object.entries(cz).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, n]) => ({ label: k, value: n, color: CH.SERIES[1] })), { labelW: 170, empty: 'no recorded downs of yours with a cause' });
  const byc = {}; for (const r of rows) if (r.my_archetype && r.my_damage != null && r.duration_s > 0) { const e = (byc[r.my_archetype] = byc[r.my_archetype] || { s: 0, n: 0 }); e.s += r.my_damage / (r.duration_s / 60); e.n++; }
  CH.bars($('hi-class'), Object.entries(byc).sort((a, b) => b[1].s / b[1].n - a[1].s / a[1].n).map(([k, e]) => ({ label: k, value: Math.round(e.s / e.n), color: CH.SERIES[0], note: `${e.n} missions` })), { labelW: 110, empty: 'no class recorded yet' });
  const fast = {}; for (const r of rows) if (r.outcome === 'won' && r.duration_s > 0 && (!fast[r.mission] || r.duration_s < fast[r.mission])) fast[r.mission] = r.duration_s;
  CH.bars($('hi-fast'), Object.entries(fast).sort((a, b) => a[1] - b[1]).map(([k, d]) => ({ label: k, value: Math.round(d / 6) / 10, color: CH.SERIES[2] })), { labelW: 140, fmt: (v) => CH.num(v, 1) + ' min', empty: 'no won missions with an outcome yet (recorded from 2026-11-24)' });
  CH.columns($('hi-dodge'), lab, [{ name: 'dodges / min', color: CH.SERIES[2], vals: rows.map((r) => { const d = r.my_dodge_rolls ?? r.my_dodges; return d != null && r.duration_s ? Math.round(d / (r.duration_s / 60) * 10) / 10 : 0; }) }], Object.assign({ yFmt: (v) => CH.num(v, 1) }, o));
  CH.columns($('hi-tg'), lab, [{ name: 'toughness taken / min', color: CH.SERIES[1], vals: rows.map((r) => (r.my_tg_taken != null && r.duration_s ? Math.round(r.my_tg_taken / (r.duration_s / 60)) : 0)) }], o);
  const maps = {}; for (const r of rows) maps[r.mission] = (maps[r.mission] || 0) + 1;
  CH.bars($('hi-maps'), Object.entries(maps).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, n]) => ({ label: k, value: n, color: CH.SERIES[0] })), { labelW: 140, empty: o.empty });
}


// ------------------------------------------------------------------ input panel (NohBoard-style)
// [label, uiohook key name, x, y, w] in 26 px grid units; mouse buttons M1..M5, wheel
const KEYS = [['Esc', 'Escape', 0, 0, 1], ['1', '1', 1.2, 0, 1], ['2', '2', 2.2, 0, 1], ['3', '3', 3.2, 0, 1], ['4', '4', 4.2, 0, 1], ['5', '5', 5.2, 0, 1], ['6', '6', 6.2, 0, 1],
  ['Tab', 'Tab', 0, 1, 1.4], ['Q', 'Q', 1.4, 1, 1], ['W', 'W', 2.4, 1, 1], ['E', 'E', 3.4, 1, 1], ['R', 'R', 4.4, 1, 1], ['T', 'T', 5.4, 1, 1], ['G', 'G', 6.4, 1, 1],
  ['Caps', 'CapsLock', 0, 2, 1.7], ['A', 'A', 1.7, 2, 1], ['S', 'S', 2.7, 2, 1], ['D', 'D', 3.7, 2, 1], ['F', 'F', 4.7, 2, 1], ['V', 'V', 5.7, 2, 1], ['B', 'B', 6.7, 2, 1],
  ['Shift', 'Shift', 0, 3, 2.2], ['Z', 'Z', 2.2, 3, 1], ['X', 'X', 3.2, 3, 1], ['C', 'C', 4.2, 3, 1], ['Ctrl', 'Ctrl', 0, 4, 1.4], ['Alt', 'Alt', 1.4, 4, 1.2], ['Space', 'Space', 2.6, 4, 4.4],
  ['LMB', 'M1', 8.2, 0, 1.4], ['RMB', 'M2', 9.6, 0, 1.4], ['MMB', 'M3', 8.9, 1, 1.4], ['M4', 'M4', 8.2, 2, 1.4], ['M5', 'M5', 9.6, 2, 1.4], ['Whl ^', 'WheelUp', 8.2, 3, 1.4], ['Whl v', 'WheelDown', 9.6, 3, 1.4],
  ['F1', 'F1', 11.4, 0, 1], ['F2', 'F2', 12.4, 0, 1], ['F3', 'F3', 13.4, 0, 1], ['F4', 'F4', 14.4, 0, 1], ['H', 'H', 11.4, 1, 1], ['X', 'X', 12.4, 1, 1], ['Y', 'Y', 13.4, 1, 1],
  ['Enter', 'Enter', 11.4, 2, 1.6], ['Num1', 'Numpad1', 11.4, 3, 1.2], ['Num2', 'Numpad2', 12.6, 3, 1.2], ['Num3', 'Numpad3', 13.8, 3, 1.2], ['Bksp', 'Backspace', 13, 2, 1.6]];
let kbdBuilt = false;
function onInput(s) {
  const el = $('kbd');
  if (s.error) { el.textContent = s.error; return; }
  if (!kbdBuilt) { el.innerHTML = KEYS.map((k, i) => `<div class="k" id="k${i}" style="left:${4 + k[2] * 26}px;top:${4 + k[3] * 28}px;width:${k[4] * 26 - 2}px">${esc(k[0])}<s>0</s></div>`).join(''); kbdBuilt = true; }
  const down = new Set(s.down);
  if (s.wheel === 'up') down.add('WheelUp'); if (s.wheel === 'down') down.add('WheelDown');
  KEYS.forEach((k, i) => { const d = document.getElementById('k' + i); if (!d) return; d.classList.toggle('on', down.has(k[1]) || (k[1] === 'Shift' && down.has('ShiftRight')) || (k[1] === 'Ctrl' && down.has('CtrlRight')) || (k[1] === 'Alt' && down.has('AltRight'))); d.lastChild.textContent = String(s.counts[k[1]] || 0); });
  $('in-rate').textContent = `[${s.per_min} presses/min]`;
}

// ------------------------------------------------------------------ spectate (main.js + lib/relay.js)
let relay = null;
function showRelay(r) {
  relay = r; if (!r) return;
  $('mi-share').classList.toggle('chk', !!r.sharing);
  $('mi-watch').classList.toggle('chk', !!r.watching);
  const parts = [];
  if (r.sharing) parts.push(`sharing: ${r.addrs.map((a) => a + ':' + r.port).join(' / ') || 'port ' + r.port}  key ${r.key}` + (r.watchers.length ? `  (${r.watchers.length} watching)` : ''));
  if (r.shareError) parts.push('share error: ' + r.shareError);
  if (r.watching) parts.push(`WATCHING ${r.watching}` + (r.remoteError ? ` - ${r.remoteError}` : ''));
  if (r.error) parts.push(r.error);
  $('s-relay').hidden = !parts.length; $('s-relay').textContent = parts.join('  |  ');
  $('titlebar').classList.toggle('spec', !!r.watching);
  if (r.watching) {
    $('spec-bar').hidden = false;
    if (!$('spec-addr').value) $('spec-addr').value = r.watchAddr || '';
    if (!$('spec-key').value) $('spec-key').value = r.watchKey || '';
  }
  $('s-file').textContent = r.watching ? `friend's feed: ${r.watching}/fast, /slow, /path` : (settings.fixture ? 'FIXTURE DATA  ' : '') + (settings.files || []).join('  ');
}
$('mi-share').addEventListener('click', async () => showRelay(await Q.relay.share(!(relay && relay.sharing))));
$('mi-watch').addEventListener('click', () => { $('spec-bar').hidden = !$('spec-bar').hidden; if (relay) { $('spec-addr').value = $('spec-addr').value || relay.watchAddr; $('spec-key').value = $('spec-key').value || relay.watchKey; } });
$('spec-go').addEventListener('click', async () => showRelay(await Q.relay.watch($('spec-addr').value.trim(), $('spec-key').value.trim())));
$('spec-stop').addEventListener('click', async () => { showRelay(await Q.relay.watch('', '')); $('spec-bar').hidden = true; });
$('s-relay').addEventListener('click', () => { if (relay && relay.sharing) { try { navigator.clipboard.writeText(`${relay.addrs[0] || ''}:${relay.port} ${relay.key}`); } catch (e) { /* no clipboard */ } } });

// ------------------------------------------------------------------ start
function setStatus(s) {
  status = s; $('s-link').textContent = s === 'linked' ? 'linked' : s === 'stale' ? 'game not running (stale)' : relay && relay.watching ? 'friend not reachable' : 'no link file yet';
  $('titlebar').classList.toggle('stale', s !== 'linked');
}
(async function start() {
  settings = await Q.settings(); settings.options = settings.options || {};
  $('s-file').textContent = (settings.fixture ? 'FIXTURE DATA  ' : '') + (settings.files || []).join('  ');
  applyPanels(); showTab(settings.tab || 'mission'); setTimeout(applyHud, 0); closeShow();
  if (typeof settings.options.mapPpm === 'number') mapView.ppm = settings.options.mapPpm;
  mapView.setRotate(settings.options.mapRotate === true); rotShow(); zoomShow();
  Q.onSlow((s) => { slow = s; if (tab === 'report') renderLobby(); });
  if (Q.onProc) Q.onProc((p) => { procNow = p; });
  setInterval(() => { if (tab === 'charts') renderCharts(false); }, 2000);
  window.addEventListener('resize', () => { if (tab === 'charts') { renderCharts.shown = null; renderCharts(false); } if (tab === 'history') renderHistory(); });
  Q.onFrame(onFrame); Q.onStatus(setStatus); Q.onInput(onInput);
  if (Q.relay) { Q.onRelay(showRelay); showRelay(await Q.relay.get()); }
  Q.onPath((gp) => mapView.setGamePath(gp)); mapView.setGamePath(await Q.path());
  const showGame = (g) => { $('s-game').textContent = !g || !g.running ? 'game: not running' : `game: Darktide.exe pid ${g.pid} via ${g.via}`; };
  Q.onGame(showGame); showGame(await Q.game());
  onInput({ down: [], counts: {}, per_min: 0 });
  setStatus((await Q.status()) || 'nofile'); slow = (await Q.slow()) || slow;
  window.addEventListener('resize', () => { if (last && tab === 'mission') mapView.draw(last.f, last.v); });
  window.addEventListener('qiq-packed', () => { if (last && tab === 'mission') { mapView.draw(last.f, last.v); renderProgress(last.f, last.v); } });
})();
