// Offline copy: only live, indexed pages are cached; drafts and the fellowship page never are; sw.js is current.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
const sw = readFileSync('sw.js', 'utf8');
const PRE = JSON.parse(sw.match(/const PRECACHE = (\[.*\]);/)[1]);
const NEVER = JSON.parse(sw.match(/const NEVER = (\[.*\]);/)[1]);

test('sw.js matches its generator', () => { execFileSync('node', ['tools/pwa/build.mjs', '--check']); });
test('no draft, unlisted or analytics path is precached', () => {
  for (const u of PRE) assert.ok(!/fellowship|\/lab\/|\/tools|\/calc|\/viva|_vercel|\.html$/.test(u), u);
  for (const p of ['/fellowship', '/lab/', '/tools', '/calc/', '/viva', '/_vercel/', '/parallax', '/faculty', '/api/faculty', '/lesson/']) assert.ok(NEVER.includes(p), p);
  for (const u of PRE) assert.ok(!u.startsWith('/parallax'), u);
});
test('the fetch handler ignores draft pages and other sites, and serves the cache when offline', async () => {
  const handlers = {}, store = new Map(); let online = true;
  const cacheObj = { addAll: async () => {}, put: async (k, v) => { store.set(k, v); }, match: async (k) => store.get(k) };
  const ctx = { self: { addEventListener: (t, f) => (handlers[t] = f), skipWaiting() {}, clients: { claim() {} } }, location: { origin: 'https://www.orthosg.org' }, URL, Response: class { constructor(b) { this.body = b; this.ok = true; } clone() { return this; } },
    caches: { open: async () => cacheObj, match: async (k) => store.get(k), keys: async () => [], delete: async () => true },
    fetch: async (r) => { if (!online) throw new Error('offline'); return { ok: true, body: 'net:' + r.url, clone() { return this; } }; } };
  vm.runInNewContext(sw, ctx);
  const ev = (url, mode = 'navigate') => { let p = null; handlers.fetch({ request: { url, method: 'GET', mode }, respondWith: (x) => (p = x) }); return p; };
  assert.equal(ev('https://www.orthosg.org/fellowship'), null);
  for (const p of ['/faculty', '/api/faculty?action=view', '/lesson/scoliosis/tutor/']) assert.equal(ev('https://www.orthosg.org'+p),null);
  assert.equal(ev('https://www.orthosg.org/lab/draw-the-line/'), null);
  assert.equal(ev('https://example.com/finals'), null);
  assert.equal(ev('https://www.orthosg.org/games/cast-patrol.html', 'no-cors'), null);
  assert.match((await ev('https://www.orthosg.org/finals')).body, /^net:/);
  await new Promise((r) => setTimeout(r, 0));
  online = false;
  assert.match((await ev('https://www.orthosg.org/finals')).body, /^net:/, 'cached copy served offline');
  assert.match((await ev('https://www.orthosg.org/research')).body, /You are offline/);
});
test('offline page carries the safety banner; manifest starts at the homepage', () => {
  assert.ok(sw.includes('Educational simulation tool only. Not for clinical diagnosis or patient care. Do not enter identifiable patient data.'));
  const m = JSON.parse(readFileSync('manifest.webmanifest', 'utf8'));
  assert.equal(m.start_url, '/'); assert.ok(!JSON.stringify(m).includes('fellowship'));
});
