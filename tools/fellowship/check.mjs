// The fellowship page stays unlisted: noindex, out of the sitemap and search, linked from no other page,
// on OrthoSG's own fonts, with the safety banner. Never a /fellowships route.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const page = readFileSync('fellowship/index.html', 'utf8');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok', name); };
ok('noindex and its own canonical', () => { assert.match(page, /<meta name="robots" content="noindex">/); assert.match(page, /<link rel="canonical" href="https:\/\/www\.orthosg\.org\/fellowship">/); });
ok('programme banner present, with the no-patient-details line', () => assert.ok(page.includes('Programme information for prospective Clinical Fellows, not an offer of a place. Do not include patient details in your enquiry.')));
ok('OrthoSG self-hosted fonts, no third-party font host', () => { assert.ok(!/fonts\.googleapis|fonts\.gstatic|IBM Plex/.test(page)); assert.match(page, /\/fonts\/manrope-latin-wght-normal\.woff2/); });
ok('not in the sitemap or search index', () => {
  assert.ok(!readFileSync('sitemap.xml', 'utf8').includes('fellowship'));
  for (const f of ['search.js', 'site-data.js']) if (existsSync(f)) assert.ok(!/\/fellowship/.test(readFileSync(f, 'utf8')), f);
});
ok('no other page links to it, and no /fellowships route exists', () => {
  assert.ok(!existsSync('fellowships'));
  const skip = new Set(['.git', 'node_modules', 'fellowship', 'tools', '.github', 'content', 'sw.js']); // sw.js lists it only to never cache it
  const walk = (d) => readdirSync(d).flatMap((x) => { const p = join(d, x); if (skip.has(x)) return []; return statSync(p).isDirectory() ? walk(p) : /\.(html|js|json|xml)$/.test(x) ? [p] : []; });
  for (const f of walk('.')) assert.ok(!/["'(]\/fellowship/.test(readFileSync(f, 'utf8')), f + ' links the fellowship page');
});
console.log(n + ' of 5 pass');
