// My weak spots: scheduling, validation, export, opt-in storage and privacy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
const W = req('../../lab/weak-spots/weak.js'), C = req('../../lab/weak-spots/catalogue.js');
const D = '2026-12-19';
const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };

test('flag puts an item due today in the first box, and re-flagging resets it', () => {
  let l = W.flag([], { kind: 'drill', id: 'klein' }, D);
  assert.deepEqual(l, [{ kind: 'drill', id: 'klein', box: 0, due: D }]);
  l = W.review(l, l[0], true, D); assert.equal(l[0].box, 1);
  l = W.flag(l, { kind: 'drill', id: 'klein' }, D); assert.equal(l.length, 1); assert.equal(l[0].box, 0);
});

test('right answers step through 2, 4, 8, 16 days; a wrong one comes back tomorrow', () => {
  let l = W.flag([], { kind: 'tool', id: 'kocher' }, D), seen = [];
  for (let i = 0; i < 6; i++) { l = W.review(l, l[0], true, D); seen.push(l[0].due); }
  assert.deepEqual(seen, ['2026-12-21', '2026-12-23', '2026-12-27', '2027-01-04', '2027-01-04', '2027-01-04']);
  l = W.review(l, l[0], false, D); assert.equal(l[0].due, '2026-12-20'); assert.equal(l[0].box, 0);
});

test('due lists only items due by the day, oldest first', () => {
  const l = [{ kind: 'viva', id: 'scoliosis', box: 1, due: '2026-12-21' }, { kind: 'drill', id: 'cobb', box: 0, due: '2026-12-18' }, { kind: 'tool', id: 'mess', box: 2, due: D }];
  assert.deepEqual(W.due(l, D).map((e) => e.id), ['cobb', 'mess']);
});

test('clean drops malformed, free-text, duplicate and unknown-kind entries, and caps the list', () => {
  const bad = [{ kind: 'viva', id: 'Has Spaces', box: 0, due: D }, { kind: 'note', id: 'x', box: 0, due: D }, { kind: 'drill', id: 'klein', box: 9, due: D },
    { kind: 'drill', id: 'klein', box: 0, due: 'tomorrow' }, { kind: 'drill', id: 'cobb', box: 0, due: D, answer: 'secret' }, { kind: 'drill', id: 'cobb', box: 1, due: D }];
  assert.deepEqual(W.clean(bad), [{ kind: 'drill', id: 'cobb', box: 0, due: D }]);
  assert.deepEqual(W.clean('nope'), []);
  const many = Array.from({ length: 300 }, (_, i) => ({ kind: 'viva', id: 'v' + i, box: 0, due: D }));
  assert.equal(W.clean(many).length, W.MAX);
});

test('share parameter round-trips ids and rejects anything else', () => {
  const l = [{ kind: 'drill', id: 'klein', box: 0, due: D }, { kind: 'viva', id: 'clubfoot', box: 2, due: D }];
  assert.equal(W.toParam(l), 'drill:klein,viva:clubfoot');
  assert.deepEqual(W.fromParam('drill:klein,viva:clubfoot,drill:klein'), [{ kind: 'drill', id: 'klein' }, { kind: 'viva', id: 'clubfoot' }]);
  assert.deepEqual(W.fromParam('drill:<script>,name:Jane Doe,viva:,x'), []);
  assert.deepEqual(W.fromParam('a'.repeat(5000)), []);
});

test('Markdown plan names topics and carries no answers', () => {
  const md = W.toMarkdown([{ kind: 'drill', id: 'cobb', box: 0, due: D }, { kind: 'viva', id: 'zzz', box: 1, due: '2026-12-21' }], (r) => (C.get(r) || {}).label, D);
  assert.match(md, /- \[drill\] Cobb angle \(next review 2026-12-19\)/);
  assert.match(md, /- \[viva\] zzz/);
});

test('storage is untouched until opt-in, and forget clears both keys', () => {
  const ls = mem(), s = W.store(ls);
  assert.equal(s.optedIn(), false); assert.equal(s.save([{ kind: 'drill', id: 'klein', box: 0, due: D }]), false); assert.equal(ls.m.size, 0);
  s.optIn(); assert.equal(s.save([{ kind: 'drill', id: 'klein', box: 0, due: D, extra: 'x' }]), true);
  assert.deepEqual(JSON.parse(ls.getItem(W.KEY)), [{ kind: 'drill', id: 'klein', box: 0, due: D }]);
  ls.setItem(W.KEY, '{broken'); assert.deepEqual(s.load(), []);
  s.forget(); assert.equal(ls.m.size, 0);
  const blocked = W.store({ getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() { throw new Error('x'); } });
  assert.equal(blocked.optedIn(), false); blocked.optIn(); blocked.forget(); assert.deepEqual(blocked.load(), []);
});

test('catalogue: 26 viva cards, 7 calculators, 6 drills, 1 simulator, all valid and unique', () => {
  const n = (k) => C.items.filter((i) => i.kind === k).length;
  assert.deepEqual([n('viva'), n('tool'), n('drill'), n('sim')], [26, 7, 6, 1]);
  assert.ok(C.items.every((i) => W.validRef(i) && i.href.startsWith('/') && !i.href.startsWith('/fellowship')));
  assert.equal(new Set(C.items.map((i) => i.kind + ':' + i.id)).size, C.items.length);
});

test('page: banner, noindex, opt-in wording, no network, no innerHTML, no institution names, not in sitemap', () => {
  const html = readFileSync('lab/weak-spots/index.html', 'utf8');
  const js = ['weak.js', 'catalogue.js', 'ui.js'].map((f) => readFileSync('lab/weak-spots/' + f, 'utf8')).join('\n');
  assert.ok(html.includes('Educational simulation tool only. Not for clinical diagnosis or patient care. Do not enter identifiable patient data.'));
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.match(html, /Off until you turn it on/);
  assert.ok(!/<input|<textarea|<form/i.test(html));
  assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|innerHTML|document\.cookie|indexedDB/.test(js));
  assert.ok(!/KKH|SingHealth|Duke-NUS|\bNUS\b|NTU|Panopto|Elentra/i.test(html + js));
  assert.ok(!readFileSync('sitemap.xml', 'utf8').includes('/lab/'));
});
