// Developer check for the spectate relay: share the renderer fixtures on 127.0.0.1:<port> with a fixed key,
// so a second app started with QIQ_WATCH="127.0.0.1:<port> <key>" shows them. Stops after <seconds>.
// node tools/relay_share_fixture.js [port] [key] [seconds]
'use strict';
const path = require('path');
const fs = require('fs');
const Relay = require('../lib/relay');
const port = Number(process.argv[2] || 47611), key = process.argv[3] || 'devkey', secs = Number(process.argv[4] || 30);
const dir = path.join(__dirname, '..', 'renderer', 'fixtures');
const files = { fast: path.join(dir, 'fast.txt'), slow: path.join(dir, 'slow.json'), path: path.join(dir, 'path.json') };
const s = Relay.startShare({ port, key, files, host: '127.0.0.1' }, (e) => { console.error(e); process.exit(1); });
// touch the fast file's copy time so the watcher sees a fresh feed (mtime age < 3 s)
const touch = setInterval(() => { const t = new Date(); try { fs.utimesSync(files.fast, t, t); fs.utimesSync(files.slow, t, t); } catch (e) { /* ignore */ } }, 500);
console.log(`sharing fixtures on 127.0.0.1:${port} key ${key} for ${secs}s`);
setTimeout(() => { clearInterval(touch); s.close().then(() => process.exit(0)); }, secs * 1000);
