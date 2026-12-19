// SCFE pinning simulator: geometry, scoring, the hidden-penetration teaching point, sources and privacy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const P = createRequire(import.meta.url)('../../lab/scfe-pinning/pinning.js');

test('the centre-centre wire scores as a pass for every slip from 10 to 40 degrees', () => {
  for (let s = 10; s <= 40; s++) {
    const i = P.idealSettings(s), sc = P.score(P.wire(i), i.depth, s);
    assert.ok(sc.apCentre && sc.latCentre && sc.tipOk && !sc.penetrated, 'slip ' + s);
    assert.ok(Math.abs(sc.gap - P.TOL.tipTarget) <= 0.6 && sc.gap >= 5, 'tip at least 5 mm short at slip ' + s);
    assert.ok(sc.angleToPhysisNormal < 0.5);
  }
});

test('advancing 8 mm further goes through the joint', () => {
  for (const s of [10, 25, 40]) {
    const i = P.idealSettings(s), sc = P.score(P.wire(i), i.depth + 8, s);
    assert.equal(sc.penetrated, true); assert.ok(sc.gap < 0); assert.equal(sc.tipOk, false);
    assert.ok(sc.revealedAt.length > 0, 'some beam angle shows it');
  }
});

test('a tip through the joint can look inside on both AP and lateral', () => {
  const t = Math.SQRT1_2 * (P.R + 1);
  const tip = { x: 0, y: t, z: t };
  assert.equal(P.looksInside(tip, 0), true);
  assert.equal(P.looksInside(tip, 90), true);
  assert.deepEqual(P.revealingAngles(tip).length > 0, true);
  assert.ok(P.revealingAngles(tip).every((d) => d > 90), 'only seen beyond lateral for this tip');
});

test('a tip inside the head looks inside from every angle', () => {
  for (let d = 0; d < 180; d += 5) assert.equal(P.looksInside({ x: -5, y: 10, z: -10 }, d), true);
});

test('a wire aimed anterior to the head fails the lateral centre check but can pass AP', () => {
  const i = P.idealSettings(20), w = P.wire({ ...i, latZ: i.latZ + 12 }), sc = P.score(w, i.depth, 20);
  assert.equal(sc.apCentre, true); assert.equal(sc.latCentre, false);
});

test('a short wire has not crossed the physis', () => {
  const i = P.idealSettings(20), sc = P.score(P.wire(i), 20, 20);
  assert.equal(sc.crossesPhysis, false); assert.equal(sc.tipOk, false);
});

test('cases are reproducible and spread across the range', () => {
  const a = Array.from({ length: 60 }, (_, k) => P.makeCase(k + 1).slip);
  assert.deepEqual(a, Array.from({ length: 60 }, (_, k) => P.makeCase(k + 1).slip));
  assert.ok(Math.min(...a) >= 10 && Math.max(...a) <= 40 && new Set(a).size > 15);
});

test('physis rim lies on the head surface and on the physis plane', () => {
  const a = P.neckAxis(25);
  for (const p of P.physisRim(25)) {
    assert.ok(Math.abs(Math.hypot(p.x, p.y, p.z) - P.R) < 1e-9);
    assert.ok(Math.abs(p.x * a.x + p.y * a.y + p.z * a.z - P.PHYSIS) < 1e-9);
  }
});

test('sources carry PMID, DOI and the fact the page uses', () => {
  const want = { chlebeck2016: ['30237921', '10.2106/JBJS.ST.O.00013'], gourineni2013: ['23389566', '10.1097/BPO.0b013e318277d02d'], merz2015: ['25526584', '10.1097/BPO.0000000000000379'] };
  assert.deepEqual(Object.keys(P.SOURCES).sort(), Object.keys(want).sort());
  for (const [k, [pmid, doi]] of Object.entries(want)) { assert.equal(P.SOURCES[k].pmid, pmid); assert.equal(P.SOURCES[k].doi, doi); assert.ok(P.SOURCES[k].fact.length > 40); }
  assert.match(P.SOURCES.chlebeck2016.fact, /about 3 mm/);
});

test('page: banner, noindex, draft notice, integer sliders only, no storage, no network, no institution names', () => {
  const html = readFileSync('lab/scfe-pinning/index.html', 'utf8');
  const js = ['pinning.js', 'ui.js', 'view3d.js'].map((f) => readFileSync('lab/scfe-pinning/' + f, 'utf8')).join('\n');
  assert.ok(html.includes('Educational simulation tool only. Not for clinical diagnosis or patient care. Do not enter identifiable patient data.'));
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.match(html, /Draft for clinician review/);
  const inputs = html.match(/<input[^>]*>/g) || [];
  assert.ok(inputs.length === 6 && inputs.every((t) => /type="range"/.test(t) && /step="\d+"/.test(t)));
  assert.ok(!/<textarea|<form/i.test(html));
  assert.ok(!/localStorage|sessionStorage|indexedDB|document\.cookie|fetch\(|XMLHttpRequest|sendBeacon|innerHTML/.test(js));
  assert.ok(!/KKH|SingHealth|Duke-NUS|\bNUS\b|NTU|Panopto|Elentra/i.test(html + js));
  assert.ok(!readFileSync('sitemap.xml', 'utf8').includes('/lab/'));
});

test('margin is at least 5 mm: a tip 3 mm short now fails, 5 to 8 mm passes', () => {
  assert.deepEqual([P.TOL.tipMin, P.TOL.tipMax], [5, 8]);
  for (const s of [10, 25, 40]) {
    const w = P.wire(P.idealSettings(s)), k = Math.hypot(w.entry.x, w.entry.y, w.entry.z);
    const at = (gap) => P.score(w, k + P.R - gap, s);   // the ideal wire runs through the head centre
    assert.equal(at(3).tipOk, false, '3 mm short fails at slip ' + s);
    assert.equal(at(5.2).tipOk, true, '5 mm short passes at slip ' + s);
    assert.equal(at(7.8).tipOk, true, '8 mm short passes at slip ' + s);
    assert.equal(at(10).tipOk, false, '10 mm short fails at slip ' + s);
  }
});
