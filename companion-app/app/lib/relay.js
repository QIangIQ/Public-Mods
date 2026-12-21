// Spectate relay (2026-12-01). Near-live watching of a friend's game in the companion app.
// Share: this PC serves its own Companion Link files (fast / slow / path) read-only over HTTP; every request
//   needs the share key. Nothing else on the PC is reachable.
// Watch: the app reads a friend's three files from their share instead of the local %APPDATA% files, so
//   every panel (map, squad, spawns, director, charts) shows the friend's game.
// Latency = the friend's Link write rate (10/s default) + one HTTP round trip. Needs a network path
// between the two PCs (same LAN, a VPN such as Tailscale/ZeroTier, or a forwarded TCP port).
'use strict';

const http = require('http');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');

const KINDS = ['fast', 'slow', 'path'];
const DEFAULT_PORT = 47610;

const newKey = () => crypto.randomBytes(9).toString('base64url');

function sameKey(a, b) {
  const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || ''));
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
}

function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  }
  return out;
}

// files: { fast, slow, path } absolute paths. Returns { port, close(), clients() }.
function startShare({ port = DEFAULT_PORT, key, files, host = '0.0.0.0' }, onError) {
  const seen = new Map(); // remote address -> last request time (shown as "watchers")
  const server = http.createServer((req, res) => {
    if (req.method !== 'GET') { res.writeHead(405); res.end(); return; }
    let u; try { u = new URL(req.url, 'http://relay'); } catch (e) { res.writeHead(400); res.end(); return; }
    const kind = u.pathname.replace(/^\/+/, '');
    if (!KINDS.includes(kind)) { res.writeHead(404); res.end(); return; }
    if (!sameKey(u.searchParams.get('k'), key)) { res.writeHead(403); res.end(); return; }
    seen.set(req.socket.remoteAddress, Date.now());
    fs.stat(files[kind], (err, st) => {
      if (err) { res.writeHead(404, { 'X-Relay': 'nofile' }); res.end(); return; }
      const m = String(st.mtimeMs);
      const age = String(Math.max(0, Math.round(Date.now() - st.mtimeMs)));
      const head = { 'X-Mtime': m, 'X-Age': age, 'Cache-Control': 'no-store' };
      if (u.searchParams.get('m') === m) { res.writeHead(304, head); res.end(); return; }
      fs.readFile(files[kind], (e2, buf) => {
        if (e2) { res.writeHead(503); res.end(); return; }
        res.writeHead(200, Object.assign({ 'Content-Type': 'text/plain; charset=utf-8' }, head));
        res.end(buf);
      });
    });
  });
  server.on('error', (e) => { if (onError) onError(e); });
  server.listen(port, host);
  return {
    port,
    close: () => new Promise((r) => server.close(() => r())),
    clients: () => [...seen.entries()].filter(([, t]) => Date.now() - t < 5000).map(([a]) => a),
    server,
  };
}

// "ip:port", "host", "http://ip:port" -> "http://ip:port"
function normalizeAddr(addr) {
  let s = String(addr || '').trim();
  if (!s) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s) && !/^http:\/\//i.test(s)) return null; // only plain http
  if (!/^http:\/\//i.test(s)) s = 'http://' + s;
  let u; try { u = new URL(s); } catch (e) { return null; }
  if (u.protocol !== 'http:') return null;
  return `http://${u.hostname}:${u.port || DEFAULT_PORT}`;
}

const agent = new http.Agent({ keepAlive: true, maxSockets: 4 });

// Same callback shape as main.js readIf: cb(err, text|null, mtime, st) with st.mtimeMs on the local clock.
function fetchRemote(base, key, kind, last, cb) {
  const url = `${base}/${kind}?k=${encodeURIComponent(key)}&m=${encodeURIComponent(String(last))}`;
  const req = http.get(url, { agent, timeout: 2000 }, (res) => {
    const m = Number(res.headers['x-mtime']);
    const age = Number(res.headers['x-age']) || 0;
    const st = { mtimeMs: Date.now() - age };
    if (res.statusCode === 304) { res.resume(); return cb(null, null, last, st); }
    if (res.statusCode !== 200) { res.resume(); return cb(Object.assign(new Error('http ' + res.statusCode), { code: res.statusCode }), null, last); }
    const chunks = [];
    res.on('data', (c) => chunks.push(c));
    res.on('end', () => cb(null, Buffer.concat(chunks).toString('utf8'), m, st));
    res.on('error', (e) => cb(e, null, last));
  });
  req.on('timeout', () => req.destroy(new Error('timeout')));
  req.on('error', (e) => cb(e, null, last));
}

module.exports = { KINDS, DEFAULT_PORT, newKey, lanAddresses, startShare, normalizeAddr, fetchRemote, sameKey };
