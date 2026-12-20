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

// ---- Learn and Test modes: pure tallies and wording ----

test('wire passes: first advance counts, re-aiming in the bone counts once per run of aim changes', () => {
  let st = P.passStart(P.PASS_DEPTH);
  assert.equal(st.passes, 0);
  st = P.passStep(st, { type: 'aim', depth: P.PASS_DEPTH });          // aiming with the wire at the neck base is free
  assert.equal(st.passes, 0);
  st = P.passStep(st, { type: 'depth', from: 20, to: 21 });           // first pass
  assert.equal(st.passes, 1);
  st = P.passStep(st, { type: 'depth', from: 21, to: 60 });
  assert.equal(st.passes, 1);
  st = P.passStep(st, { type: 'aim', depth: 60 });                    // re-aim in the bone: withdraw and re-pass
  assert.equal(st.passes, 2);
  st = P.passStep(st, { type: 'aim', depth: 60 });                    // same re-aim run (e.g. a slider drag)
  st = P.passStep(st, { type: 'aim', depth: 60 });
  assert.equal(st.passes, 2);
  st = P.passStep(st, { type: 'image' });                             // an image commits the aim
  st = P.passStep(st, { type: 'aim', depth: 60 });
  assert.equal(st.passes, 3);
  st = P.passStep(st, { type: 'depth', from: 60, to: 62 });           // moving the wire commits the aim too
  st = P.passStep(st, { type: 'aim', depth: 62 });
  assert.equal(st.passes, 4);
});

test('wire passes: withdraw and re-advance on the same aim is the same pass; re-aim while withdrawn counts on the next advance', () => {
  let st = P.passStep(P.passStart(20), { type: 'depth', from: 20, to: 50 });
  assert.equal(st.passes, 1);
  st = P.passStep(st, { type: 'depth', from: 50, to: 20 });
  st = P.passStep(st, { type: 'depth', from: 20, to: 50 });
  assert.equal(st.passes, 1, 'same track');
  st = P.passStep(st, { type: 'depth', from: 50, to: 20 });
  st = P.passStep(st, { type: 'aim', depth: 20 });
  st = P.passStep(st, { type: 'aim', depth: 20 });
  assert.equal(st.passes, 1, 'aiming while withdrawn is free');
  st = P.passStep(st, { type: 'depth', from: 20, to: 30 });
  assert.equal(st.passes, 2, 'advancing on a new aim is a new pass');
  st = P.passStep(st, { type: 'aim', depth: 30 });
  assert.equal(st.passes, 3);
  st = P.passStep(st, { type: 'depth', from: 30, to: 20 });
  st = P.passStep(st, { type: 'depth', from: 20, to: 30 });
  assert.equal(st.passes, 3, 'the re-aim in the bone was already counted');
  assert.equal(P.passStart(40).passes, 1, 'a wire already in counts as the first pass');
  assert.deepEqual(P.passStep(st, null), st);
  assert.deepEqual(P.AIM_KEYS, ['apY', 'apDeg', 'latZ', 'latDeg']);
});

test('passStep does not change the state it is given', () => {
  const st = Object.freeze(P.passStart(20));
  assert.doesNotThrow(() => P.passStep(st, { type: 'depth', from: 20, to: 40 }));
  assert.equal(st.passes, 0);
});

test('formatTime gives mm:ss', () => {
  assert.equal(P.formatTime(0), '00:00');
  assert.equal(P.formatTime(59999), '00:59');
  assert.equal(P.formatTime(61000), '01:01');
  assert.equal(P.formatTime(75 * 60000 + 3000), '75:03');
  assert.equal(P.formatTime(-5), '00:00');
  assert.equal(P.formatTime(NaN), '00:00');
});

test('placement result: four criteria from score(), all must pass', () => {
  const i = P.idealSettings(20);
  const good = P.placementResult(P.score(P.wire(i), i.depth, 20));
  assert.deepEqual(good, { ap: true, lat: true, tip: true, joint: true, all: true });
  const through = P.placementResult(P.score(P.wire(i), i.depth + 8, 20));
  assert.equal(through.joint, false); assert.equal(through.tip, false); assert.equal(through.all, false);
  const off = P.placementResult(P.score(P.wire({ ...i, latZ: i.latZ + 12 }), i.depth, 20));
  assert.equal(off.ap, true); assert.equal(off.lat, false); assert.equal(off.all, false);
  assert.deepEqual(P.placementResult({ valid: false }), { ap: false, lat: false, tip: false, joint: false, all: false });
  assert.deepEqual(P.CRITERIA.map((c) => c.key), ['ap', 'lat', 'tip', 'joint']);
  assert.equal(P.CRITERIA[2].label, `Tip ${P.TOL.tipMin} to ${P.TOL.tipMax} mm short`);
});

test('attempt summary carries case, criteria, images, passes and time', () => {
  const cas = P.makeCase(7), i = P.idealSettings(cas.slip), sc = P.score(P.wire(i), i.depth, cas.slip);
  const r = P.attemptSummary({ cas, sc, images: 6, passes: 2, ms: 95000 });
  assert.equal(r.seed, 7); assert.equal(r.slip, cas.slip); assert.equal(r.all, true);
  assert.equal(r.images, 6); assert.equal(r.passes, 2); assert.equal(r.time, '01:35'); assert.equal(r.ms, 95000);
});

test('step guide ticks steps from score() and the arc screened since the wire moved', () => {
  const s = 25, i = P.idealSettings(s), sc = P.score(P.wire(i), i.depth, s);
  let g = P.guideSteps(sc, {});
  assert.deepEqual(g.done, [true, true, true, false, false]); assert.equal(g.current, 3); assert.equal(g.count, 3);
  let arc = P.arcVisit(null, 0); for (let d = 5; d <= P.ARC_MAX; d += 5) arc = P.arcVisit(arc, d);
  assert.deepEqual(arc, { lo: 0, hi: 175 });
  g = P.guideSteps(sc, { arc });
  assert.deepEqual(g.done, [true, true, true, true, false]);
  g = P.guideSteps(sc, { arc, checked: true });
  assert.equal(g.current, 5); assert.equal(g.count, 5);
  g = P.guideSteps(sc, { arc: { lo: 0, hi: 90 } });
  assert.equal(g.done[3], false, 'half the arc is not enough');
  const thr = P.score(P.wire(i), i.depth + 8, s);
  g = P.guideSteps(thr, { arc, checked: true });
  assert.equal(g.done[3], false, 'a tip through the joint never ticks screening'); assert.equal(g.done[4], false);
  const short = P.score(P.wire(i), 20, s);
  assert.equal(P.guideSteps(short, {}).current, 2, 'aim right, not advanced: step 3 is next');
  assert.equal(P.guideSteps({ valid: false }, {}).count, 0);
});

test('slider values in words with units', () => {
  assert.equal(P.sayNumber(-15, 'mm'), 'minus 15 millimetres');
  assert.equal(P.sayNumber(1, 'mm'), '1 millimetre');
  assert.equal(P.sayNumber(-1, 'deg'), 'minus 1 degree');
  assert.equal(P.sayNumber(0, 'deg'), '0 degrees');
  assert.equal(P.sayNumber(175, 'deg'), '175 degrees');
});

test('image descriptions come from the geometry', () => {
  const s = 20, i = P.idealSettings(s), w = P.wire(i);
  const ap = P.describeImage(w, i.depth, 'ap');
  assert.match(ap, /^AP image: tip /);
  assert.match(ap, /inside the head outline/);
  assert.match(ap, /wire line passes 0 mm from the head centre/);
  const lat = P.describeImage(P.wire({ ...i, latZ: i.latZ + 30 }), i.depth, 'lat');
  assert.match(lat, /^Lateral image: tip \d+ mm anterior to the head centre line/);
  const k = Math.hypot(w.entry.x, w.entry.y, w.entry.z);
  assert.match(P.describeImage(w, k, 'ap'), /tip on the head centre line, 22 mm inside the head outline/);
  assert.match(P.describeImage(w, 20, 'ap'), /outside the head outline/);
  const arc = P.describeImage(w, i.depth, 45);
  assert.match(arc, /^Image at beam 45°: tip /); assert.ok(!/wire line/.test(arc));
  // the numbered-angle projection matches looksInside(): 0 is AP, and inside means within R
  const p = { x: 3, y: 10, z: -7 };
  assert.deepEqual(P.project(p, 0), { u: 3, w: 10 });
  for (const d of [0, 30, 90, 135]) { const q = P.project(p, d); assert.equal(Math.hypot(q.u, q.w) <= P.R, P.looksInside(p, d)); }
});

test('page: modes, image buttons, honest tolerance note, no targets, tolerances unchanged', () => {
  const html = readFileSync('lab/scfe-pinning/index.html', 'utf8'), ui = readFileSync('lab/scfe-pinning/ui.js', 'utf8');
  for (const id of ['pn-mode-learn', 'pn-mode-test', 'pn-shot-ap', 'pn-shot-lat', 'pn-shot-arc', 'pn-steps', 'pn-sr', 'pn-hist-b', 'pn-retry']) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(html, /Take AP image/); assert.match(html, /Take lateral image/); assert.match(html, /Take image at this angle/);
  assert.match(html, /id="pn-sr"[^>]*aria-live="polite"|aria-live="polite"[^>]*id="pn-sr"/);
  assert.ok(html.includes(`${P.TOL.tipMin} to ${P.TOL.tipMax} mm short of the joint`));
  assert.match(html, /central third of the head in each view\) and the 8 mm upper limit are this site's draft choices/);
  assert.match(html, /The 5 mm minimum was set by the site owner/);
  assert.match(html, /about 3 mm/);
  assert.match(ui, /No published target is used for images, passes or time; compare with your own previous attempts\./);
  assert.deepEqual(P.TOL, { centre: P.R / 3, tipMin: 5, tipMax: 8, tipTarget: 6 });
  assert.deepEqual([P.R, P.PHYSIS, P.NECK_R, P.ENTRY_X], [22, 8, 14, 45]);
  assert.ok(!/!/.test(html.replace(/<!doctype html>|<!--[\s\S]*?-->/gi, '').replace(/<[^>]*>/g, (t) => t.replace(/!/g, ''))), 'no exclamation marks in page text');
});
