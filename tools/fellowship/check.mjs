// Direct-link-only fellowship: no indexing, public discovery or offline copy.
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
ok('the standard safety banner is present too, word for word', () => assert.ok(page.includes('Educational simulation tool only. Not for clinical diagnosis or patient care. Do not enter identifiable patient data.')));
ok('OrthoSG self-hosted fonts, no third-party font host', () => { assert.ok(!/fonts\.googleapis|fonts\.gstatic|IBM Plex/.test(page)); assert.match(page, /\/fonts\/manrope-latin-wght-normal\.woff2/); });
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
console.log(n + ' of 6 pass');
