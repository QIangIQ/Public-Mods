'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const R = require('../lib/relay');

const get = (base, key, kind, last) => new Promise((res) => R.fetchRemote(base, key, kind, last, (err, text, m, st) => res({ err, text, m, st })));

test('relay serves the three files with the key and 304 when unchanged', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qiqrelay-'));
  const files = { fast: path.join(dir, 'fast.txt'), slow: path.join(dir, 'slow.json'), path: path.join(dir, 'path.json') };
  fs.writeFileSync(files.fast, 'H,1\nM,1,2,3,90\n'); fs.writeFileSync(files.slow, '{"a":1}');
  const key = R.newKey();
  const share = R.startShare({ port: 47699, key, files, host: '127.0.0.1' });
  await new Promise((r) => share.server.once('listening', r));
  const base = R.normalizeAddr('127.0.0.1:47699');
  try {
    const a = await get(base, key, 'fast', 0);
    assert.strictEqual(a.err, null); assert.strictEqual(a.text, 'H,1\nM,1,2,3,90\n'); assert.ok(a.m > 0);
    assert.ok(Math.abs(Date.now() - a.st.mtimeMs) < 60000);
    const b = await get(base, key, 'fast', a.m);
    assert.strictEqual(b.text, null); assert.strictEqual(b.err, null);
    const bad = await get(base, 'wrong', 'fast', 0);
    assert.strictEqual(bad.err.code, 403);
    const missing = await get(base, key, 'path', 0);
    assert.strictEqual(missing.err.code, 404);
    const other = await get(base, key, '../etc', 0);
    assert.ok(other.err);
    assert.deepStrictEqual(share.clients(), ['127.0.0.1']);
  } finally { await share.close(); }
});

test('normalizeAddr adds the default port and rejects junk', () => {
  assert.strictEqual(R.normalizeAddr('10.0.0.5'), 'http://10.0.0.5:47610');
  assert.strictEqual(R.normalizeAddr('http://host.example:9000'), 'http://host.example:9000');
  assert.strictEqual(R.normalizeAddr(''), null);
  assert.strictEqual(R.normalizeAddr('ftp://x'), null);
});

test('sameKey rejects empty keys', () => {
  assert.strictEqual(R.sameKey('', ''), false);
  assert.strictEqual(R.sameKey('abc', 'abc'), true);
  assert.strictEqual(R.sameKey('abc', 'abd'), false);
});
