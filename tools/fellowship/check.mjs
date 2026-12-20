// The fellowship page is listed: indexable with its own canonical, in the sitemap and search, linked from Home,
// on OrthoSG's own fonts, with the programme banner. Never cached offline. Never a /fellowships route.
import { readFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';
const page = readFileSync('fellowship/index.html', 'utf8');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok', name); };
ok('indexable, with its own canonical', () => { assert.doesNotMatch(page, /<meta name="robots" content="noindex">/); assert.match(page, /<link rel="canonical" href="https:\/\/www\.orthosg\.org\/fellowship">/); });
ok('programme banner present, with the no-patient-details line', () => assert.ok(page.includes('Programme information for prospective Clinical Fellows, not an offer of a place. Do not include patient details in your enquiry.')));
ok('OrthoSG self-hosted fonts, no third-party font host', () => { assert.ok(!/fonts\.googleapis|fonts\.gstatic|IBM Plex/.test(page)); assert.match(page, /\/fonts\/manrope-latin-wght-normal\.woff2/); });
ok('in the sitemap and the search data', () => {
  assert.ok(readFileSync('sitemap.xml', 'utf8').includes('<loc>https://www.orthosg.org/fellowship</loc>'));
  assert.match(readFileSync('site-data.js', 'utf8'), /"href":"\/fellowship"/);
});
ok('Home links it, it is never cached offline, and no /fellowships route exists', () => {
  assert.ok(!existsSync('fellowships'));
  assert.match(readFileSync('index.html', 'utf8'), /href="\/fellowship"/);
  assert.ok(JSON.parse(readFileSync('sw.js', 'utf8').match(/const NEVER = (\[.*\]);/)[1]).includes('/fellowship'));
});
console.log(n + ' of 5 pass');
