// Direct-link-only fellowship: no indexing, public discovery or offline copy. Also: the selector's content, the FAQ and what stays off the page.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const page = readFileSync('fellowship/index.html', 'utf8');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok', name); };
ok('noindex, with its own canonical', () => {
  assert.match(page, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(page, /<link rel="canonical" href="https:\/\/www\.orthosg\.org\/fellowship">/);
});
ok('programme banner present, with the no-patient-details line', () => assert.ok(page.includes('Programme information for prospective Clinical Fellows, not an offer of a place. Do not include patient details in your enquiry.')));
ok('one bar on top, the programme notice: the simulation-tool banner is for the teaching pages (owner, 30 Dec 2026)', () => { assert.equal(page.match(/<p class="safety">/g).length, 1); assert.doesNotMatch(page, /Educational simulation tool only/); });
ok('OrthoSG self-hosted fonts, no third-party font host', () => { assert.ok(!/fonts\.googleapis|fonts\.gstatic|Manrope/i.test(page)); assert.equal(page.split('/fonts/ibm-plex-sans-latin-wght-normal.woff2').length, 3); assert.match(page, /--sans:"IBM Plex Sans"/); });
ok('registry hidden, absent from sitemap and search data', () => {
  const reg = JSON.parse(readFileSync('content/site/registry.json', 'utf8'));
  assert.equal(reg.resources.find(r => r.id === 'fellowship')?.visible, false);
  assert.doesNotMatch(readFileSync('sitemap.xml', 'utf8'), /\/fellowships?\b/i);
  assert.doesNotMatch(readFileSync('site-data.js', 'utf8'), /\/fellowships?\b|Clinical Fellowship/i);
});
ok('no public discovery links, no offline copy or alternate route', () => {
  assert.ok(!existsSync('fellowships'));
  const skip = new Set(['.git', '.github', 'node_modules', 'tools', 'content', 'fellowship', 'img', 'fonts']);
  function walk(dir = '.') {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory() && !skip.has(entry.name) && !entry.name.startsWith('.')) walk(path);
      else if (entry.isFile() && /\.html$/i.test(entry.name)) {
        assert.doesNotMatch(readFileSync(path, 'utf8'), /href\s*=\s*["'](?:https?:\/\/(?:www\.)?orthosg\.org)?(?:\.\.?\/)*\/?fellowships?(?:[\/#?"']|$)/i, path + ': fellowship discovery link');
      }
    }
  }
  walk();
  const sw = readFileSync('sw.js', 'utf8');
  assert.ok(JSON.parse(sw.match(/const NEVER = (\[.*\]);/)[1]).includes('/fellowship'));
  assert.ok(!JSON.parse(sw.match(/const PRECACHE = (\[.*\]);/)[1]).some(p => p.startsWith('/fellowship')));
});
ok('both lengths and both tracks stand in the page itself, so all four combinations can be read without scripts', () => {
  const table = (id) => { const t = page.match(new RegExp(`<table class="t" id="${id}">([^]*?)</table>`))[1]; return [...t.matchAll(/<tr><th scope="row">([^<]+)<\/th><td[^>]*>([^]*?)<\/td><td[^>]*>([^]*?)<\/td><\/tr>/g)].map((m) => m.slice(1)); };
  const len = table('t-len'), track = table('t-track');
  assert.deepEqual(len.map((r) => r[0]), ['What you build', 'In theatre', 'Formal reviews', 'Research']);
  assert.deepEqual(track.map((r) => r[0]), ['Focus', 'Clinics', 'Theatre']);
  for (const r of [...len, ...track]) assert.ok(r[1].length > 20 && r[2].length > 20 && r[1] !== r[2], r[0]);
  for (const v of ['6', '12', 'General', 'Subspecialty', 'Foot and Ankle / Lower Limb Deformity', 'Spine Surgery', 'Sports, Arthroscopy and Joint Preservation']) assert.ok(page.includes(`value="${v}"`), v);
});
ok('eleven answers, and old links still land', () => {
  assert.equal(page.match(/<details[^>]*><summary>/g).length, 11);
  for (const id of ['overview', 'choose', 'tracks', 'pathway', 'research', 'faq', 'apply']) assert.equal(page.split(`id="${id}"`).length, 2, id);
});
ok('no staff phone numbers, month tiles, on-call list or scenarios', () => {
  assert.doesNotMatch(page, /href="tel:|\+65|\b[3689]\d{3}[ -]?\d{4}\b/);
  assert.doesNotMatch(page, /data-m=|class="rail"|03:00|compartment syndrome|Readiness/i);
});
console.log(n + ' of 9 pass');
