// Mission floor plans. First choice: the map viewer's topdown.json (format qiangiq-topdown v1:
// flat verts xyz, tris index triples, edges index pairs, main_path, pois). Fallback: Strikemap's
// baked maps/<mission>.lua tdata ("x1,y1,x2,y2,x3,y3,z;..."), which both the installed old
// format (tdata + cells only) and format 4 carry.
'use strict';

const fs = require('fs');
const path = require('path');

const cache = new Map();

function fromTopdown(file, mission) {
  const d = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (d.format !== 'qiangiq-topdown') return null;
  const v = d.verts;
  const tris = new Float32Array(d.tris.length * 3);
  for (let i = 0; i < d.tris.length; i++) { const k = d.tris[i] * 3; tris[i * 3] = v[k]; tris[i * 3 + 1] = v[k + 1]; tris[i * 3 + 2] = v[k + 2]; }
  const edges = new Float32Array(d.edges.length * 3);
  for (let i = 0; i < d.edges.length; i++) { const k = d.edges[i] * 3; edges[i * 3] = v[k]; edges[i * 3 + 1] = v[k + 1]; edges[i * 3 + 2] = v[k + 2]; }
  return { ok: true, mission, source: 'topdown', tris, edges, path: d.main_path || [], pois: (d.pois || []).map((p) => ({ c: p.cat, p: p.pos })), labels: d.poi_labels || {}, bounds: d.bounds };
}

function fromStrikemap(file, mission) {
  const src = fs.readFileSync(file, 'utf8');
  const at = src.indexOf('tdata = {');
  if (at < 0) return null;
  const end = src.indexOf('}', at);
  const chunks = src.slice(at, end).match(/"([^"]*)"/g) || [];
  const nums = chunks.join(';').replace(/"/g, '').split(/[,;]/).filter((s) => s !== '').map(Number);
  const n = Math.floor(nums.length / 7);
  if (n < 1) return null;
  const tris = new Float32Array(n * 9);
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < n; i++) {
    const o = i * 7, z = nums[o + 6];
    for (let j = 0; j < 3; j++) {
      const x = nums[o + j * 2], y = nums[o + j * 2 + 1];
      tris[i * 9 + j * 3] = x; tris[i * 9 + j * 3 + 1] = y; tris[i * 9 + j * 3 + 2] = z;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    z0 = Math.min(z0, z); z1 = Math.max(z1, z);
  }
  return { ok: true, mission, source: 'strikemap', tris, edges: new Float32Array(0), path: [], pois: [], labels: {}, bounds: [[x0, y0, z0], [x1, y1, z1]] };
}

function loadMap(mission, dirs) {
  if (typeof mission !== 'string' || !/^[a-z0-9_]+$/.test(mission)) return { ok: false, reason: 'nomission' };
  if (cache.has(mission)) return cache.get(mission);
  let res = null;
  try {
    const td = dirs.mapViewerDir && path.join(dirs.mapViewerDir, 'packs', mission, 'topdown.json');
    if (td && fs.existsSync(td)) res = fromTopdown(td, mission);
    const sm = dirs.modsDir && path.join(dirs.modsDir, 'strikemap', 'maps', mission + '.lua');
    if (!res && sm && fs.existsSync(sm)) res = fromStrikemap(sm, mission);
  } catch (e) { return { ok: false, reason: 'format' }; }
  res = res || { ok: false, reason: 'nomap' };
  cache.clear(); cache.set(mission, res);
  return res;
}

// The lit floor around the player's feet (as the v2 preview).
const floorBand = (z) => [z - 2, z + 3];

module.exports = { loadMap, floorBand };
