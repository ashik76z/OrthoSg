// SCFE pinning simulator: geometry, scoring, the hidden-penetration teaching point, sources and privacy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
const P = createRequire(import.meta.url)('../../lab/scfe-pinning/pinning.js');

test('the centre-centre wire scores as a pass for every slip from 10 to 60 degrees', () => {
  for (let s = 10; s <= 60; s++) {
    const i = P.idealSettings(s), sc = P.score(P.wire(i), i.depth, s);
    assert.ok(sc.apCentre && sc.latCentre && sc.tipOk && !sc.penetrated, 'slip ' + s);
    assert.ok(Math.abs(sc.gap - P.TOL.tipTarget) <= 0.6 && sc.gap >= 5, 'tip at least 5 mm short at slip ' + s);
    assert.ok(sc.angleToPhysisNormal < 0.5);
  }
});

test('advancing 8 mm further goes through the joint', () => {
  for (const s of [10, 25, 40, 50, 60]) {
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
  assert.ok(Math.min(...a) >= 10 && Math.max(...a) <= 60 && new Set(a).size > 15);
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

test('page: banner, indexable, no draft notice, integer sliders only, no storage, no network, no institution names', () => {
  const html = readFileSync('lab/scfe-pinning/index.html', 'utf8');
  const js = ['pinning.js', 'ui.js', 'view3d.js'].map((f) => readFileSync('lab/scfe-pinning/' + f, 'utf8')).join('\n');
  assert.ok(html.includes('Educational simulation tool only. Not for clinical diagnosis or patient care. Do not enter identifiable patient data.'));
  assert.doesNotMatch(html, /<meta name="robots" content="noindex">/);
  assert.doesNotMatch(html, /Draft for clinician review/);
  const inputs = html.match(/<input[^>]*>/g) || [];
  assert.ok(inputs.length === 6 && inputs.every((t) => /type="range"/.test(t) && /step="\d+"/.test(t)));
  assert.ok(!/<textarea|<form/i.test(html));
  assert.ok(!/localStorage|sessionStorage|indexedDB|document\.cookie|fetch\(|XMLHttpRequest|sendBeacon|innerHTML/.test(js));
  assert.ok(!/KKH|SingHealth|Duke-NUS|\bNUS\b|NTU|Panopto|Elentra/i.test(html + js));
  assert.ok(readFileSync('sitemap.xml', 'utf8').includes('https://www.orthosg.org/lab/scfe-pinning/'));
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
  assert.match(html, /central third of the head in each view\), the 5 mm minimum and the 8 mm upper limit were approved by the site owner on 20 Dec 2026/);
  assert.match(html, /about 3 mm/);
  assert.match(ui, /No published target is used for images, passes or time; compare with your own previous attempts\./);
  assert.deepEqual(P.TOL, { centre: P.R / 3, tipMin: 5, tipMax: 8, tipTarget: 6 });
  assert.deepEqual([P.R, P.PHYSIS, P.NECK_R, P.ENTRY_X], [22, 8, 14, 45]);
  assert.ok(!/!/.test(html.replace(/<!doctype html>|<!--[\s\S]*?-->/gi, '').replace(/<[^>]*>/g, (t) => t.replace(/!/g, ''))), 'no exclamation marks in page text');
});

// ---- Round 2: wider case range, case selector, decorative outline, comparison with the centre-centre wire ----

const sliderRanges = () => {
  const html = readFileSync('lab/scfe-pinning/index.html', 'utf8'), out = {};
  for (const t of html.match(/<input[^>]*>/g)) {
    const id = /id="pn-(\w+)"/.exec(t)[1];
    out[id] = { min: +/min="(-?\d+)"/.exec(t)[1], max: +/max="(-?\d+)"/.exec(t)[1] };
  }
  return out;
};

test('every integer slip 10 to 60: the centre-centre settings sit inside the slider ranges, with room to overshoot', () => {
  const r = sliderRanges();
  assert.deepEqual(r.apY, { min: -60, max: 20 }); assert.deepEqual(r.apDeg, { min: -10, max: 60 }); assert.deepEqual(r.latDeg, { min: -60, max: 20 });
  for (let s = P.SLIP_MIN; s <= P.SLIP_MAX; s++) {
    const i = P.idealSettings(s);
    for (const k of ['apY', 'apDeg', 'latZ', 'latDeg', 'depth']) assert.ok(i[k] >= r[k].min && i[k] <= r[k].max, `${k} ${i[k]} at slip ${s}`);
    assert.ok(i.depth + 8 <= r.depth.max, 'the wire can still be pushed 8 mm through the joint at slip ' + s);
    assert.ok(i.latZ + 12 <= r.latZ.max, 'the aim can still be set 12 mm anterior at slip ' + s);
  }
  assert.deepEqual([P.SLIP_MIN, P.SLIP_MAX], [10, 60]);
});

test('the centre-centre wire at the centre-centre depth passes every criterion for every slip 10 to 60', () => {
  for (let s = 10; s <= 60; s++) {
    const i = P.idealSettings(s);
    assert.deepEqual(P.placementResult(P.score(P.wire(i), i.depth, s)), { ap: true, lat: true, tip: true, joint: true, all: true }, 'slip ' + s);
  }
});

test('case types: random covers 10 to 60 with all three grades; each band stays inside its Southwick range', () => {
  const rand = Array.from({ length: 400 }, (_, k) => P.makeCase(k + 1));
  assert.ok(rand.every((c) => c.slip >= 10 && c.slip <= 60 && Number.isInteger(c.slip) && c.band === 'random'));
  assert.deepEqual(new Set(rand.map((c) => c.grade)), new Set(['mild', 'moderate', 'severe']));
  assert.equal(Math.min(...rand.map((c) => c.slip)), 10); assert.equal(Math.max(...rand.map((c) => c.slip)), 60);
  const want = { mild: [10, 29], moderate: [30, 50], severe: [51, 60] };
  for (const [band, [lo, hi]] of Object.entries(want)) {
    const cs = Array.from({ length: 300 }, (_, k) => P.makeCase(k + 1, band));
    assert.ok(cs.every((c) => c.grade === band && c.slip >= lo && c.slip <= hi && c.band === band), band);
    assert.equal(Math.min(...cs.map((c) => c.slip)), lo, band + ' reaches its lower edge');
    assert.equal(Math.max(...cs.map((c) => c.slip)), hi, band + ' reaches its upper edge');
  }
  assert.deepEqual(P.makeCase(5, 'severe'), P.makeCase(5, 'severe'), 'reproducible');
  assert.equal(P.makeCase(5, 'nonsense').band, 'random');
  assert.equal(P.makeCase(1).slip, P.makeCase(1, 'random').slip);
});

test('decorative femur outline: shaft joins the neck base, trochanters on the AP only, roof arc around the head away from the neck', () => {
  for (const s of [10, 35, 60]) for (const view of ['ap', 'lat', 0, 45, 90, 175]) {
    const o = P.femurOutline(s, view), a = P.neckAxis(s), b = P.project({ x: a.x * P.ENTRY_X / a.x, y: a.y * P.ENTRY_X / a.x, z: a.z * P.ENTRY_X / a.x }, view);
    assert.ok(Math.abs(o.base.u - b.u) < 1e-9 && Math.abs(o.base.w - b.w) < 1e-9, 'base at the reference plane');
    const m = { u: (o.shaft[0].u + o.shaft[3].u) / 2, w: (o.shaft[0].w + o.shaft[3].w) / 2 };
    assert.ok(Math.hypot(m.u - o.base.u, m.w - o.base.w) < 1e-9, 'shaft starts at the neck base');
    assert.ok(o.roof.r > P.R && o.roof.to - o.roof.from < 180, 'roof is outside the head and less than a half circle');
    assert.ok([...o.shaft, o.base].every((q) => Number.isFinite(q.u) && Number.isFinite(q.w)));
    assert.equal(!!o.gt, view === 'ap'); assert.equal(!!o.lt, view === 'ap');
  }
  const ap = P.femurOutline(20, 'ap');
  assert.ok(ap.gt.c.u > ap.base.u && ap.gt.c.w > ap.base.w, 'greater trochanter lateral to and above the neck base');
  assert.ok(ap.lt.c.u < ap.base.u && ap.lt.c.w < ap.base.w, 'lesser trochanter medial to and below the neck base');
  assert.ok(ap.shaft[1].w < ap.base.w - 50, 'shaft runs down the AP view');
  const mid = (ap.roof.from + ap.roof.to) / 2; assert.ok(mid > 45 && mid < 135, 'roof above the head on the AP');
  const lat = P.femurOutline(20, 'lat'), lmid = ((lat.roof.from + lat.roof.to) / 2) * Math.PI / 180;
  assert.ok(Math.cos(lmid) * lat.base.u + Math.sin(lmid) * lat.base.w < 0, 'roof on the side away from the neck on the lateral');
});

test('outline is decoration only: score() does not depend on it', () => {
  const src = readFileSync('lab/scfe-pinning/pinning.js', 'utf8');
  const body = src.slice(src.indexOf('function score('), src.indexOf('function looksInside('));
  assert.ok(!/femurOutline|roof|shaft/.test(body));
});

test('your wire vs the centre-centre wire, in words, per view', () => {
  const s = 30, i = P.idealSettings(s);
  const same = P.compareToIdeal(i, s);
  assert.deepEqual([same.ap.mm, same.ap.deg, same.lat.mm, same.lat.deg], [0, 0, 0, 0]);
  assert.equal(same.ap.text, 'On the AP your wire ends level with the centre-centre wire, at the same tilt.');
  assert.equal(same.lat.text, 'On the lateral your wire ends level with the centre-centre wire, at the same tilt.');
  const post = P.compareToIdeal({ ...i, latZ: i.latZ - 4 }, s);   // parallel shift: same distance at any depth
  assert.equal(post.lat.text, 'On the lateral your wire ends 4 mm posterior to the centre-centre wire, at the same tilt.');
  assert.equal(post.ap.mm, 0);
  const sup = P.compareToIdeal({ ...i, apY: i.apY + 3 }, s);
  assert.equal(sup.ap.text, 'On the AP your wire ends 3 mm superior to the centre-centre wire, at the same tilt.');
  assert.equal(P.compareToIdeal({ ...i, apY: i.apY - 6 }, s).ap.text, 'On the AP your wire ends 6 mm inferior to the centre-centre wire, at the same tilt.');
  const ant = P.compareToIdeal({ ...i, latZ: i.latZ + 7 }, s);
  assert.match(ant.lat.text, /7 mm anterior to the centre-centre wire/);
  const tilt = P.compareToIdeal({ ...i, apDeg: i.apDeg + 5, latDeg: i.latDeg - 3 }, s);
  assert.ok(tilt.ap.mm > 0 && tilt.ap.deg === 5); assert.match(tilt.ap.text, /tilted 5° more superiorly\.$/);
  assert.ok(tilt.lat.mm < 0 && tilt.lat.deg === -3); assert.match(tilt.lat.text, /posterior .*tilted 3° more posteriorly\.$/);
  // the AP offset is the vertical distance in the AP image from the tip to the drawn centre-centre line
  const set = { ...i, apY: i.apY + 2, apDeg: i.apDeg - 4, depth: i.depth - 10 };
  const w = P.wire(set), id = P.wire(i), tip = { x: w.entry.x + w.dir.x * set.depth, y: w.entry.y + w.dir.y * set.depth };
  const lineY = id.entry.y + (tip.x - id.entry.x) * id.dir.y / id.dir.x;
  assert.equal(P.compareToIdeal(set, s).ap.mm, Math.round(tip.y - lineY));
});

test('page: case selector, shared defs, schematic note, comparison shown after a Test check', () => {
  const html = readFileSync('lab/scfe-pinning/index.html', 'utf8'), ui = readFileSync('lab/scfe-pinning/ui.js', 'utf8');
  assert.match(html, /<select id="pn-band"/); assert.match(html, /<label class="pn-pick-l" for="pn-band">Case type<\/label>/);
  for (const v of ['random', 'mild', 'moderate', 'severe']) assert.ok(html.includes(`<option value="${v}"`), v);
  for (const label of ['Random', 'Mild', 'Moderate', 'Severe']) assert.match(html, new RegExp(`>${label} \\(`));
  assert.equal((html.match(/<defs>/g) || []).length, 1, 'one shared defs set');
  for (const id of ['pn-fov', 'pn-soft', 'pn-grain', 'pn-headg', 'pn-boneg', 'pn-fieldg']) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(html, /feTurbulence/); assert.match(html, /feGaussianBlur/);
  assert.match(html, /id="pn-defs"[^>]*aria-hidden="true"/);
  assert.match(html, /Simulated views of real adult bone shapes, not radiographs/); assert.match(html, /slip made by hand/);
  assert.ok(html.includes('BodyParts3D, &copy; The Database Center for Life Science licensed under') && html.includes('https://creativecommons.org/licenses/by/4.0/'), 'credit line is a licence condition');
  assert.match(html, /This is not a radiograph and not a patient image\./, 'limits wording kept');
  assert.match(ui, /P\.compareToIdeal\(/); assert.match(ui, /Your wire and the centre-centre wire/);
  assert.ok(!/\.png|\.jpe?g|\.webp/i.test(html + ui), 'no image files');
});

// ---------- the simulated views of real bone (film.js): drawn to match the scoring geometry, never part of it ----------
const F = createRequire(import.meta.url)(join(process.cwd(), 'lab/scfe-pinning/film.js'));
const bones = () => { const { parts } = JSON.parse(readFileSync('lab/scfe-pinning/bones.json', 'utf8')), b = gunzipSync(readFileSync('lab/scfe-pinning/bones.bin')); return Object.fromEntries(parts.map((p) => [p.n, F.decode(b, p)])); };
const each = (s, fn) => { for (let i = 0; i < s.pos.length; i += 3) fn(s.pos[i], s.pos[i + 1], s.pos[i + 2]); };

test('bones: the head fits the scoring sphere and is cut at the scoring growth plate', () => {
  const B = bones(), a = P.neckAxis(0), n = Math.hypot(a.x, a.y, a.z), along = (x, y, z) => (x * a.x + y * a.y + z * a.z) / n;
  let far = 0, onSphere = 0, count = 0, top = -99, low = 99;
  each(B.epi, (x, y, z) => { const r = Math.hypot(x, y, z); far = Math.max(far, r); count++; if (Math.abs(r - P.R) < 1) onSphere++; top = Math.max(top, along(x, y, z)); });
  each(B.femur, (x, y, z) => { low = Math.min(low, along(x, y, z)); });
  assert.ok(far < P.R + 1, `no bone more than 1 mm outside the joint surface that is scored: ${far}`); // a real head is not a perfect sphere
  assert.ok(onSphere / count > 0.5, `most of the head lies on the sphere: ${onSphere / count}`);
  assert.ok(Math.abs(top - P.PHYSIS) < 0.8 && Math.abs(low - P.PHYSIS) < 0.8, `${top} ${low}`);
});

test('views: a point of bone is drawn where the wire engine projects it, for AP, lateral and every beam angle', () => {
  const at = { x: 14, y: -9, z: 6 }, h = 1.5, pos = new Float32Array([h, 0, 0, -h, 0, 0, 0, h, 0, 0, -h, 0, 0, 0, h, 0, 0, -h].map((v, i) => v + [at.x, at.y, at.z][i % 3]));
  const idx = new Uint32Array([0, 2, 4, 2, 1, 4, 1, 3, 4, 3, 0, 4, 2, 0, 5, 1, 2, 5, 3, 1, 5, 0, 3, 5]), nor = new Float32Array(pos.length).fill(0.577), none = { pos: new Float32Array(0), nor: new Float32Array(0), idx: new Uint32Array(0) };
  for (const view of ['ap', 'lat', ...Array.from({ length: 36 }, (_, i) => i * 5)]) {
    const beam = view === 'ap' ? 0 : view === 'lat' ? -90 : view, v = F.view({ epi: { pos, idx, nor }, femur: none, socket: none }, { neckAxis: P.neckAxis, slip: 0, beam });
    let w = 0, u = 0, t = 0; v.alpha.forEach((a, i) => { w += a; u += a * (i % v.W + 0.5); t += a * (Math.floor(i / v.W) + 0.5); });
    const q = P.project(at, view); assert.ok(w > 0, String(view));
    assert.ok(Math.hypot(u / w / 4 - 48 - q.u, -(t / w / 4 - 56) - q.w) < 0.3, `${view}: ${u / w / 4 - 48},${-(t / w / 4 - 56)} against ${q.u},${q.w}`);
  }
});

test('slip: the head turns with the scoring growth plate and the femur slides without turning', () => {
  for (const s of [10, 35, 60]) {
    const p = F.place(P.neckAxis, s), a = P.neckAxis(s), b = P.neckAxis(0), t = p.turn * Math.PI / 180;
    assert.ok(Math.abs(b.x * Math.cos(t) - a.x) < 1e-9 && Math.abs(b.x * Math.sin(t) - a.z) < 1e-9 && Math.abs(a.y - b.y) < 1e-9, 'cut face follows neckAxis');
    assert.ok(p.shift[2] > 0, 'the femur moves forwards, so the head lies behind it');
  }
  const src = readFileSync('lab/scfe-pinning/pinning.js', 'utf8'); assert.ok(!/PINFILM|film\.js/.test(src), 'scoring does not read the picture');
});
