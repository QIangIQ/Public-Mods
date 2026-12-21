// Parser for the Link's files (format: link/FORMAT.md).
// Every fast write is self-contained (snapshot file), so nothing here keeps state.
'use strict';

const num = (v) => { if (v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };

function parseFast(text) {
  if (typeof text !== 'string' || !text) return null;
  const lines = text.split(/\r?\n/);
  const h = lines[0] ? lines[0].split(',') : [];
  if (h[0] !== 'H' || h.length < 6) return null;
  const out = {
    seq: num(h[1]), t: num(h[2]), screen: h[3], replay: h[4] === '1', cost_ms: num(h[5]),
    breeds: null, tags: null, me: null, team: [], units: [], self: {}, buffs: [], counters: {}, events: [], slots: {}, fields: [], stats: {}, dir: {}, medicae: [], objectives: [], terror: [], trickle: null, horde: null, sslots: [], strikes: [], beacons: [], plan: [], twins: [],
  };
  for (let i = 1; i < lines.length; i++) {
    const f = lines[i].split(',');
    switch (f[0]) {
      case 'B': out.breeds = []; out.tags = []; out.cr = []; out.loc = []; for (const e of f.slice(1)) { const [n, t, c, l] = e.split(':'); out.breeds.push(n); out.tags.push(t ? t.split('+') : []); out.cr.push(num(c)); out.loc.push(l || null); } break;
      case 'M': out.me = { x: num(f[1]), y: num(f[2]), z: num(f[3]), h: num(f[4]) }; break;
      case 'P': out.team.push({ slot: num(f[1]), x: num(f[2]), y: num(f[3]), z: num(f[4]), h: num(f[5]), hp: num(f[6]), hp_max: num(f[7]), tg: num(f[8]), tg_max: num(f[9]), state: f[10] || '', coherent: f[11] === '' || f[11] == null ? null : f[11] === '1' }); break;
      case 'U': out.units.push({ id: num(f[1]), b: num(f[2]), x: num(f[3]), y: num(f[4]), z: num(f[5]), hp: num(f[6]) }); break;
      case 'S': out.self[f[1]] = num(f[2]) ?? f[2]; break;
      case 'Q': { const s = num(f[1]); (out.slots[s] = out.slots[s] || {})[f[2]] = num(f[3]) ?? f[3]; break; }
      case 'F': out.buffs.push({ name: f[1], stacks: num(f[2]), left: num(f[3]), loc: f[4] || null }); break;
      case 'A': out.fields.push({ kind: f[1], slot: num(f[2]), x: num(f[3]), y: num(f[4]), z: num(f[5]), h: num(f[6]), left: num(f[7]) }); break;
      case 'G': out.plan.push({ kind: f[1], breed: f[2], trigger: num(f[3]), x: num(f[4]), y: num(f[5]), z: num(f[6]), section: num(f[7]), spawn_td: num(f[8]) }); break;
      case 'W': out.twins.push({ section: num(f[1]), trigger: num(f[2]), x: num(f[3]), y: num(f[4]), z: num(f[5]) }); break;
      case 'R': out.beacons.push(num(f[1])); break;
      case 'K': out.medicae.push({ x: num(f[1]), y: num(f[2]), z: num(f[3]), charges: num(f[4]), max: num(f[5]), path_d: num(f[6]) }); break;
      case 'O': out.objectives.push({ name: f[1], type: f[2], stage: num(f[3]), stages: num(f[4]), prog: num(f[5]), total: num(f[6]), second: num(f[7]), inc: num(f[8]), inc_max: num(f[9]), time_left: num(f[10]), ui: f[11] || '' }); break;
      case 'V': out.terror.push({ name: f[1], node: num(f[2]), nodes: num(f[3]), type: f[4], left: num(f[5]), next_type: f[6] || null, next_lo: num(f[7]), next_hi: num(f[8]), end_lo: num(f[9]), end_hi: num(f[10]), loops: f[11] === '1' }); break;
      case 'Y': out.trickle = { timer: num(f[1]), wave: num(f[2]), waves: num(f[3]) }; break;
      case 'Z': out.horde = { type: f[1] || null, pre_at: num(f[2]), waves: num(f[3]), coordinated: f[4] === '1', breeds: (f[5] || '').split('+').filter(Boolean).map((e) => { const [n, r] = e.split(':'); const [lo, hi] = (r || '').split('-'); return { name: n, lo: num(lo), hi: num(hi) }; }) }; break;
      case 'J': out.strikes.push({ type: f[1] || null, left: num(f[2]), wave: num(f[3]), waves: num(f[4]) }); break;
      case 'X': out.sslots.push({ slot: num(f[1]), breed: f[2] || null, spawned: f[3] === '1', timer: num(f[4]), foreshadow: num(f[5]), injected: f[6] === '1', coordinated: f[7] === '1' }); break;
      case 'D': out.dir[f[1]] = num(f[2]) ?? f[2]; break;
      case 'T': out.stats[f[1]] = num(f[2]); break;
      case 'C': out.counters[f[1]] = num(f[2]); break;
      case 'E': out.events.push({ eseq: num(f[1]), t: num(f[2]), kind: f[3], a: f[4], b: f[5], c: f[6] || '' }); break;
      default: break; // unknown tags are ignored (newer Link)
    }
  }
  if (out.breeds) for (const u of out.units) { u.breed = out.breeds[u.b] || null; u.tags = out.tags[u.b] || []; u.cr = out.cr[u.b]; u.loc = out.loc[u.b] || null; }
  return out;
}

function parseSlow(text) {
  if (typeof text !== 'string' || !text) return null;
  let v; try { v = JSON.parse(text); } catch (e) { return null; }
  if (!v || typeof v !== 'object') return null;
  // the Link's JSON writer cannot tell an empty Lua table from an empty list: an empty list arrives as {}
  // (seen 2026-11-24 in a replay: mission.mutators = {} threw in director.js and blanked every counter)
  const list = (o, k) => { if (o && o[k] != null && !Array.isArray(o[k])) o[k] = Object.values(o[k]); };
  list(v.mission, 'mutators'); list(v.mission, 'havoc_modifiers'); list(v.mission, 'havoc_circumstances');
  list(v, 'team'); list(v.party, 'members'); list(v.lobby, 'rows');
  return v;
}

module.exports = { parseFast, parseSlow };
