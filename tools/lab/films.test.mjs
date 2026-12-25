// Checks the open-licence film list: allowed licences only, nothing approved by default, credit and DOI present,
// and no page loads a film that is not approved.
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
const f = JSON.parse(readFileSync('content/lab/film-candidates.json', 'utf8'));
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok', name); };
ok('every licence is CC BY or CC0', () => f.candidates.forEach(c => assert.match(c.licence, /^(CC BY \d\.\d|CC0)$/, c.id)));
ok('each candidate has credit, DOI or PMCID, figure and drills', () => f.candidates.forEach(c => {
  assert.ok(c.credit && c.figure && c.drills.length && (c.doi || c.pmcid), c.id);
}));
ok('ids are unique', () => assert.equal(new Set(f.candidates.map(c => c.id)).size, f.candidates.length));
ok('nothing is approved until the reviewer says so', () => f.candidates.forEach(c => assert.equal(c.approved, false, c.id)));
ok('no film files and no film links in the drills page yet', () => {
  const files = readdirSync('lab/draw-the-line', { withFileTypes: true }).filter(x => x.isFile()).map(x => x.name);
  assert.ok(!files.some(x => /\.(png|jpe?g|webp|dcm)$/i.test(x)));
  // the bones folder holds only the pictures and shapes worked out from the open bone models by tools/atlas3d/lab.build.mjs
  for (const x of readdirSync('lab/draw-the-line/bones')) assert.match(x, /^((hip|ahl|baumann|critoe|cobb)-(bone|film)\.webp|bones\.(bin|json))$/);
  for (const x of files) assert.ok(!/pmc\.ncbi|film-candidates/.test(readFileSync('lab/draw-the-line/' + x, 'utf8')), x);
});
console.log(n + ' of 5 pass');
