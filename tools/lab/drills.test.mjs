// node --test tools/lab/drills.test.mjs : geometry, scenarios and page checks for /lab/draw-the-line
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const D = createRequire(import.meta.url)(join(ROOT, "lab/draw-the-line/drills.js"));
const page = readFileSync(join(ROOT, "lab/draw-the-line/index.html"), "utf8");
const js = readFileSync(join(ROOT, "lab/draw-the-line/ui.js"), "utf8") + readFileSync(join(ROOT, "lab/draw-the-line/drills.js"), "utf8");
const p = (x, y) => ({ x, y });
const SEEDS = Array.from({ length: 300 }, (_, i) => i + 1);

test("line direction and differences wrap at 180 degrees", () => {
  assert.equal(D.lineAngle(p(0, 0), p(10, 0)), 0);
  assert.equal(D.lineAngle(p(10, 0), p(0, 0)), 0); // direction of drawing does not matter
  assert.equal(D.lineAngle(p(0, 0), p(0, 10)), 90);
  assert.equal(D.angleDiff(179, 1), 2);
  assert.equal(D.angleDiff(0, 90), 90);
  assert.equal(Math.round(D.angleBetween([p(0, 0), p(10, 0)], [p(0, 0), p(10, 10)])), 45);
});

test("signed distance is positive to the right of a line running down the page (anterior on the lateral view)", () => {
  assert.ok(D.signedDist(p(10, 50), p(0, 0), p(0, 100)) > 0);
});

test("signed distance and the anterior humeral line thirds", () => {
  assert.equal(D.signedDist(p(0, 5), p(0, 0), p(10, 0)), -5);
  assert.equal(D.perpDist(p(0, 5), p(0, 0), p(10, 0)), 5);
  const r = 30;
  assert.equal(D.ahlThird(0, r), "middle");
  assert.equal(D.ahlThird(10, r), "middle"); // exactly a third is middle
  // centre anterior of the line: the line crosses the posterior part of the capitellum
  assert.equal(D.ahlThird(10.01, r), "posterior");
  assert.equal(D.ahlThird(-10.01, r), "anterior");
  assert.equal(D.ahlThird(30, r), "posterior");
  assert.equal(D.ahlThird(30.01, r), "misses");
});

test("scoreLine: tolerance boundaries at 5 degrees and 10 units", () => {
  const ref = [p(100, 200), p(300, 200)];
  assert.equal(D.scoreLine([p(100, 200), p(300, 200)], ref).pass, true);
  const tilt = (deg) => [p(200 - 100 * Math.cos(deg * Math.PI / 180), 200 - 100 * Math.sin(deg * Math.PI / 180)), p(200 + 100 * Math.cos(deg * Math.PI / 180), 200 + 100 * Math.sin(deg * Math.PI / 180))];
  assert.equal(D.scoreLine(tilt(4.9), ref).pass, true);
  assert.equal(D.scoreLine(tilt(5.1), ref).pass, false);
  assert.equal(D.scoreLine([p(100, 210), p(300, 210)], ref).pass, true);
  assert.equal(D.scoreLine([p(100, 210.5), p(300, 210.5)], ref).pass, false);
  assert.equal(D.scoreLine([p(100, 200), p(105, 200)], ref).valid, false); // too short to judge
});

test("scenarios are reproducible and their answers follow their own geometry", () => {
  for (const s of SEEDS) {
    assert.deepEqual(D.klein(s), D.klein(s));
    const k = D.klein(s);
    // the line meets the epiphysis when part of the drawn epiphysis lies on the far side of it from the centre; never a hair's breadth either way
    const side = Math.sign(D.signedDist(k.epiphysis.c, ...k.ref)), over = Math.max(...k.epiphysis.ring.map((q) => -side * D.signedDist(q, ...k.ref)));
    assert.equal(k.answer, over > 0 ? "intersects" : "misses"); assert.ok(Math.abs(over) > 4, `klein seed ${s}: ${over}`);
    const a = D.ahl(s);
    assert.equal(a.answer, D.ahlThird(D.signedDist(a.capitellum.c, ...a.ref), a.capitellum.r));
    const c = D.cobb(s);
    assert.ok(c.cobb > 0 && c.cobb <= 44, `cobb ${c.cobb}`);
    assert.equal(D.scoreCobb([c.refTop, c.refBottom], c).error, 0);
    const b = D.baumann(s);
    assert.ok(b.baumann >= 58 && b.baumann <= 88, `baumann ${b.baumann}`);
    assert.equal(D.scoreLine(b.shaft, b.shaft).pass, true);
  }
});

test("scenarios cover every answer, so no drill has a fixed answer", () => {
  const seen = (f, key = "answer") => new Set(SEEDS.map((s) => f(s)[key]));
  assert.deepEqual([...seen(D.klein)].sort(), ["intersects", "misses"]);
  assert.deepEqual([...seen(D.ahl)].sort(), ["anterior", "middle", "misses", "posterior"]);
  assert.deepEqual([...seen(D.shenton)].sort(), ["broken", "intact"]);
  assert.deepEqual([...seen(D.baumann, "within95")].sort(), [false, true]);
});

// rotate a segment about its midpoint by deg degrees
const rot = ([a, b], deg) => {
  const m = p((a.x + b.x) / 2, (a.y + b.y) / 2), t = deg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
  const r = (q) => p(m.x + (q.x - m.x) * c - (q.y - m.y) * s, m.y + (q.x - m.x) * s + (q.y - m.y) * c);
  return [r(a), r(b)];
};
const shiftBy = ([a, b], dx, dy) => [p(a.x + dx, a.y + dy), p(b.x + dx, b.y + dy)];

test("Cobb scenario: 11 to 13 vertebrae, end vertebrae inside the column and most tilted at each end", () => {
  const ups = new Set(), counts = new Set();
  for (const s of SEEDS) {
    const c = D.cobb(s), n = c.vertebrae.length;
    counts.add(n);
    assert.ok(n >= 11 && n <= 13, `n ${n}`);
    assert.ok(c.upper >= 1 && c.lower <= n - 2, `ends ${c.upper} ${c.lower} of ${n}`); // never first or last
    assert.deepEqual(D.endVertebrae(c.vertebrae), { upper: c.upper, lower: c.lower });
    const sign = Math.sign(c.vertebrae[c.upper].tilt);
    c.vertebrae.forEach((v, i) => { if (i !== c.upper) assert.ok(sign * v.tilt < sign * c.vertebrae[c.upper].tilt - 1, `seed ${s} v${i}`); });
    for (let i = 0; i < c.upper; i++) assert.ok(Math.abs(c.vertebrae[i].tilt) < Math.abs(c.vertebrae[i + 1].tilt), "tapers towards 0 above the curve");
    for (let i = c.lower + 1; i < n; i++) assert.ok(Math.abs(c.vertebrae[i].tilt) < Math.abs(c.vertebrae[i - 1].tilt), "tapers towards 0 below the curve");
    assert.deepEqual(c.refTop, D.endplate(c.vertebrae[c.upper], "sup"));
    assert.deepEqual(c.refBottom, D.endplate(c.vertebrae[c.lower], "inf"));
    for (const v of c.vertebrae) for (const q of D.vertebraCorners(v)) assert.ok(q.x > 0 && q.x < 400 && q.y > 0 && q.y < 400);
    ups.add(c.upper);
  }
  assert.deepEqual([...counts].sort(), [11, 12, 13]);
  assert.ok(ups.size >= 3, "upper end vertebra is not always in the same place");
});

test("Cobb scoring: reference lines pass and name the right vertebrae, either drawing order", () => {
  for (const s of SEEDS.slice(0, 60)) {
    const c = D.cobb(s);
    for (const lines of [[c.refTop, c.refBottom], [c.refBottom, c.refTop]]) {
      const r = D.scoreCobb(lines, c);
      assert.equal(r.valid, true); assert.equal(r.error, 0); assert.equal(r.pass, true);
      assert.equal(r.upper.chosen, c.upper); assert.equal(r.lower.chosen, c.lower);
      assert.equal(r.upper.edge, "sup"); assert.equal(r.lower.edge, "inf");
    }
  }
});

test("Cobb scoring: lines on the neighbouring vertebra fail even when the angle is close", () => {
  for (const s of SEEDS.slice(0, 60)) {
    const c = D.cobb(s), v = c.vertebrae;
    const wrongTop = D.endplate(v[c.upper - 1], "sup"); // one above the true upper end vertebra
    const r = D.scoreCobb([wrongTop, c.refBottom], c);
    assert.equal(r.upper.chosen, c.upper - 1); assert.equal(r.upper.ok, false); assert.equal(r.lower.ok, true);
    assert.equal(r.pass, false);
    const wrongBottom = D.endplate(v[c.lower - 1], "inf"); // one inside the curve
    const r2 = D.scoreCobb([c.refTop, wrongBottom], c);
    assert.equal(r2.lower.chosen, c.lower - 1); assert.equal(r2.lower.ok, false); assert.equal(r2.pass, false);
  }
});

test("Cobb scoring: small hand errors keep the vertebra; angle tolerance at 5 and 3 degrees", () => {
  const c = D.cobb(7);
  const near = D.scoreCobb([shiftBy(rot(c.refTop, 2), 3, 2), shiftBy(c.refBottom, -4, 1)], c);
  assert.equal(near.upper.ok, true); assert.equal(near.lower.ok, true);
  const at = (deg) => D.scoreCobb([rot(c.refTop, deg), c.refBottom], c);
  const sgn = Math.sign(c.vertebrae[c.upper].tilt); // rotate away from the lower line to widen the angle
  assert.equal(at(sgn * 4.9).pass, true);
  assert.equal(at(sgn * 5.2).pass, false);
  assert.equal(at(sgn * 5.2).upper.ok, true); // right vertebra, angle out
  assert.equal(D.scoreCobb([rot(c.refTop, sgn * 2.9), c.refBottom], c, D.tolFor("exam").cobb).pass, true);
  assert.equal(D.scoreCobb([rot(c.refTop, sgn * 3.2), c.refBottom], c, D.tolFor("exam").cobb).pass, false);
  assert.equal(D.scoreCobb([c.refTop], c).valid, false);
  assert.equal(D.scoreCobb([c.refTop, [p(0, 0), p(3, 0)]], c).valid, false);
});

test("Cobb: wrong endplate of the right vertebra is named but the vertebra still counts", () => {
  const c = D.cobb(11);
  const r = D.scoreCobb([D.endplate(c.vertebrae[c.upper], "inf"), c.refBottom], c);
  assert.equal(r.upper.ok, true); assert.equal(r.upper.edgeOk, false);
  assert.ok(D.cobbFeedback(r).some((x) => /upper endplate of the top vertebra/.test(x)));
});

test("ordinal and Cobb feedback name positions from the top and from the bottom", () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22].map(D.ordinal), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd"]);
  const c = D.cobb(3);
  const r = D.scoreCobb([D.endplate(c.vertebrae[c.upper - 1], "sup"), c.refBottom], c);
  const fb = D.cobbFeedback(r);
  assert.equal(fb[0], `Your upper line sits on the ${D.ordinal(c.upper)} vertebra from the top; the most tilted is the ${D.ordinal(c.upper + 1)}.`);
  assert.match(fb[1], new RegExp(`the ${D.ordinal(c.vertebrae.length - c.lower)} from the bottom`));
  assert.match(fb.at(-1), /^Not yet/);
  assert.deepEqual(D.cobbFeedback({ valid: false }), ["Draw both lines before checking."]);
  assert.match(D.cobbFeedback(D.scoreCobb([c.refTop, c.refBottom], c)).at(-1), /^Pass/);
});

test("levels: Standard keeps 5 degrees / 10 units, Exam is 3 degrees / 6 units, and the note is built from them", () => {
  assert.deepEqual({ ...D.tolFor("standard") }, { label: "Standard", angle: 5, offset: 10, cobb: 5, arc: 15 });
  assert.equal(D.tolFor("exam").angle, 3); assert.equal(D.tolFor("exam").offset, 6); assert.equal(D.tolFor("exam").cobb, 3);
  assert.equal(D.tolFor("nonsense"), D.LEVELS.standard);
  assert.equal(D.TOL.angle, D.LEVELS.standard.angle); assert.equal(D.TOL.offset, D.LEVELS.standard.offset);
  assert.match(D.tolNote("standard"), /within 5\u00b0 of the reference direction and 10 units/);
  assert.match(D.tolNote("exam"), /^Exam level\. .*within 3\u00b0 .* 6 units.*Cobb angle passes within 3\u00b0/);
  const ref = [p(100, 200), p(300, 200)];
  const tilt = (deg) => rot(ref, deg);
  assert.equal(D.scoreLine(tilt(4), ref, D.tolFor("standard")).pass, true);
  assert.equal(D.scoreLine(tilt(4), ref, D.tolFor("exam")).pass, false);
  assert.equal(D.scoreLine(shiftBy(ref, 0, 7), ref, D.tolFor("exam")).pass, false);
  assert.equal(D.scoreLine(shiftBy(ref, 0, 5.9), ref, D.tolFor("exam")).pass, true);
});

test("Shenton arc: the smooth reference passes, a short or displaced arc does not", () => {
  const ref = D.shentonRef();
  const [from, , ] = D.SHENTON.medial, to = D.SHENTON.lateral[2];
  assert.ok(samePt(ref[0], from) && samePt(ref.at(-1), to));
  // through-point control: the curve passes the middle handle at t = 0.5
  const a = p(0, 0), m = p(50, -20), b = p(100, 0);
  const at = D.quadPoint(a, D.controlThrough(a, m, b), b, 0.5);
  assert.ok(Math.abs(at.x - 50) < 1e-9 && Math.abs(at.y + 20) < 1e-9);
  const good = D.scoreArc([from, D.quadPoint(...D.SHENTON.lateral, 0), to], ref);
  assert.equal(good.valid, true); assert.ok(good.meanDist < 6, `mean ${good.meanDist}`); assert.equal(good.pass, true);
  const short = D.scoreArc([ref[0], ref[Math.round(ref.length / 6)], ref[Math.round(ref.length / 3)]], ref); // right place, a third of the arc
  assert.equal(short.pass, false);
  const mm = D.quadPoint(...D.SHENTON.lateral, 0);
  const low = D.scoreArc([p(from.x, from.y + 30), p(mm.x, mm.y + 30), p(to.x, to.y + 30)], ref); // whole arc 30 units too low
  assert.equal(low.pass, false);
  assert.equal(D.scoreArc([p(0, 0), p(5, 5), p(10, 0)], ref).valid, false);
  assert.ok(D.polyDist(p(0, 5), [p(0, 0), p(10, 0)]) === 5);
  assert.equal(D.segDist(p(20, 0), p(0, 0), p(10, 0)), 10);
});

test("Shenton scenario: geometry moves the femur up and out when broken", () => {
  for (const s of SEEDS) { const sh = D.shenton(s); assert.equal(sh.dy, -sh.shift); assert.equal(sh.dx, Math.round(sh.shift * 6) / 10); }
});

test("error arc: radius, angle and the side it sweeps", () => {
  const drawn = [p(100, 200), p(300, 200)];
  const ref = rot(drawn, 10); // clockwise on screen
  const e = D.errorArc(drawn, ref, 30);
  assert.equal(e.deg, 10); assert.equal(e.sweep, 1);
  assert.ok(Math.abs(Math.hypot(e.p1.x - e.v.x, e.p1.y - e.v.y) - 30) < 1e-9);
  assert.ok(Math.abs(Math.hypot(e.p2.x - e.v.x, e.p2.y - e.v.y) - 30) < 1e-9);
  assert.equal(D.errorArc(drawn, rot(drawn, -10), 30).sweep, 0);
  // a reference drawn the other way round still gives the acute angle
  assert.equal(D.errorArc(drawn, [ref[1], ref[0]], 30).deg, 10);
  assert.ok(Math.hypot(D.errorArc(drawn, [ref[1], ref[0]], 30).p2.x - 230, 0) < 1); // points the same way as the drawn line
  assert.match(e.d, /^M [\d.]+ [\d.]+ A 30 30 0 0 1 /);
});

test("session tally: passes, streaks, hinted and shown attempts, mean angle error", () => {
  let t = D.newTally();
  t = D.recordAttempt(t, "klein", { pass: true, angleError: 2 });
  t = D.recordAttempt(t, "klein", { pass: true, angleError: 4 });
  assert.deepEqual(D.tallyRow(t, "klein"), { attempts: 2, passes: 2, hinted: 0, shown: 0, streak: 2, best: 2, meanError: 3 });
  t = D.recordAttempt(t, "klein", { mode: "hinted", pass: true, angleError: 0 }); // counts, does not build the streak
  assert.equal(D.tallyRow(t, "klein").streak, 2); assert.equal(D.tallyRow(t, "klein").hinted, 1); assert.equal(D.tallyRow(t, "klein").passes, 3);
  t = D.recordAttempt(t, "klein", { mode: "shown" }); // does not count
  assert.equal(D.tallyRow(t, "klein").attempts, 3); assert.equal(D.tallyRow(t, "klein").shown, 1);
  t = D.recordAttempt(t, "klein", { pass: false, angleError: 9 });
  const r = D.tallyRow(t, "klein");
  assert.equal(r.streak, 0); assert.equal(r.best, 2); assert.equal(r.meanError, 3.8);
  t = D.recordAttempt(t, "critoe", { pass: true });
  assert.equal(D.tallyRow(t, "critoe").meanError, null);
  assert.deepEqual(D.tallyRow(t, "cobb"), { attempts: 0, passes: 0, hinted: 0, shown: 0, streak: 0, best: 0, meanError: null });
  const before = D.newTally(); D.recordAttempt(before, "ahl", { pass: true }); assert.deepEqual(before, {}); // pure
});

test("hints and demonstrations exist for every drill and restate the definitions", () => {
  const scs = { klein: D.klein(3), ahl: D.ahl(3), cobb: D.cobb(3), baumann: D.baumann(3), shenton: D.shenton(3), critoe: { id: "critoe" } };
  for (const [k, sc] of Object.entries(scs)) {
    assert.ok(D.hintText(k).length > 20, k);
    const glow = D.hintGlow(sc); assert.ok(glow.length >= 1, k);
    const steps = D.demoSteps(sc);
    assert.ok(steps.length >= 2 && steps.length <= 4, `${k} ${steps.length}`);
    for (const st of steps) { assert.ok(st.caption && !st.caption.includes("!"), k); }
  }
  assert.match(D.hintText("klein"), /superior border of the femoral neck/);
  assert.match(D.hintText("ahl"), /anterior cortex/);
  assert.match(D.hintText("shenton"), /top of the obturator foramen.*inferior femoral neck/);
  assert.deepEqual(D.demoSteps(scs.cobb)[1].draw[0], { type: "line", p: scs.cobb.refTop[0], q: scs.cobb.refTop[1] });
  assert.deepEqual(D.demoSteps(scs.cobb)[2].draw[0], { type: "line", p: scs.cobb.refBottom[0], q: scs.cobb.refBottom[1] });
  assert.match(D.demoSteps(scs.cobb).at(-1).caption, new RegExp(`${scs.cobb.cobb}`));
  assert.match(D.demoSteps(scs.baumann).at(-1).caption, new RegExp(`${scs.baumann.baumann}`));
  // the demonstration's CRITOE labels give an order that scoreCritoe accepts
  const order = D.demoSteps(scs.critoe).flatMap((s) => s.label.map(([key]) => key));
  assert.equal(D.scoreCritoe(order).pass, true);
});

test("CRITOE hint: next centre in the usual order, trochlea and olecranon together", () => {
  assert.deepEqual(D.critoeNext([]), ["capitellum"]);
  assert.deepEqual(D.critoeNext(["capitellum", "radialHead", "medialEpicondyle"]), ["trochlea", "olecranon"]);
  assert.deepEqual(D.critoeNext(["capitellum", "radialHead", "medialEpicondyle", "olecranon"]), ["trochlea"]);
  assert.deepEqual(D.critoeNext([...D.CRITOE]), []);
  assert.deepEqual(D.hintGlow({ id: "critoe" }, ["capitellum"]), [{ type: "centre", key: "radialHead" }]);
});

test("page: level switch, hint and show-me buttons, scoreboard and session table are wired", () => {
  for (const id of ["dl-hint", "dl-show", "dl-score", "dl-note", "dl-tally-body"]) assert.match(page, new RegExp(`id="${id}"`), id);
  assert.match(page, /data-level="standard" aria-pressed="true"/);
  assert.match(page, /data-level="exam" aria-pressed="false"/);
  assert.ok(!/Tolerance: a line passes within 5/.test(page), "static tolerance sentence replaced by tolNote");
  assert.match(js, /prefers-reduced-motion/);
  assert.match(page, /id="dl-out" aria-live="polite"/);
  assert.ok(!/!/.test(js.match(/caption: '[^']*'/g).join("")), "no exclamation marks in captions");
});

test("Baumann normal range is Williamson's 64 to 81 degrees", () => {
  assert.deepEqual(D.BAUMANN_NORMAL, { mean: 72, sd: 4, low: 64, high: 81 });
});

test("CRITOE: trochlea and olecranon either way round; medial epicondyle before trochlea", () => {
  const base = ["capitellum", "radialHead", "medialEpicondyle", "trochlea", "olecranon", "lateralEpicondyle"];
  assert.equal(D.scoreCritoe(base).pass, true);
  assert.equal(D.scoreCritoe(["capitellum", "radialHead", "medialEpicondyle", "olecranon", "trochlea", "lateralEpicondyle"]).pass, true);
  const wrong = ["capitellum", "radialHead", "trochlea", "medialEpicondyle", "olecranon", "lateralEpicondyle"];
  assert.equal(D.scoreCritoe(wrong).pass, false);
  assert.equal(D.scoreCritoe(wrong).medialBeforeTrochlea, false);
  assert.equal(D.scoreCritoe(base.slice(0, 5)).valid, false);
  assert.equal(D.scoreCritoe([...base.slice(0, 5), "capitellum"]).valid, false);
});

test("every source has a PMID, a DOI or an approved Atlas page", () => {
  const keys = page.match(/data-src="([^"]+)"/)[1].split(" ");
  assert.equal(keys.length, Object.keys(D.SOURCES).length);
  for (const k of keys) { const s = D.SOURCES[k]; assert.ok(s, k); assert.ok(s.pmid || s.doi || s.href, k); if (s.pmid) assert.match(s.pmid, /^\d+$/); }
});

test("page: banner, indexable, says how the figures are made, no storage or network, no institutional names", () => {
  assert.ok(page.includes("Educational simulation tool only. Not for clinical diagnosis or patient care. Do not enter identifiable patient data."));
  assert.doesNotMatch(page, /<meta name="robots" content="noindex">/);
  assert.match(page, /The bones are real adult shapes/); assert.match(page, /growth plates, ossification centres and fractures are placed by hand/);
  assert.match(page, /It is not a radiograph or a patient image\./);
  assert.ok(page.includes("BodyParts3D, &copy; The Database Center for Life Science licensed under") && page.includes("https://creativecommons.org/licenses/by/4.0/"), "credit line is a licence condition");
  assert.ok(!/<input|<textarea|<select/.test(page));
  assert.ok(!/localStorage|sessionStorage|indexedDB|fetch\(|XMLHttpRequest|sendBeacon|innerHTML/.test(js));
  assert.ok(!/\b(KKH|SingHealth|Duke-NUS|NUS|NUH|YLLSoM|NTU|Panopto|Elentra)\b/.test(page + js));
});

// ---------- round 2: Varied level, film look, explain the miss ----------
const SEEDS200 = Array.from({ length: 200 }, (_, i) => i + 1);
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const samePt = (a, b) => near(a.x, b.x, 1e-6) && near(a.y, b.y, 1e-6);
const sameSeg = (s, t) => (samePt(s[0], t[0]) && samePt(s[1], t[1])) || (samePt(s[0], t[1]) && samePt(s[1], t[0]));
const sameSet = (a, b) => a.length === b.length && a.every((q) => b.some((r) => samePt(q, r)));
const VARIANTS = [{ mirror: true, scale: 1 }, { mirror: true, scale: 0.85 }, { mirror: true, scale: 1.15 }, { mirror: false, scale: 0.85 }, { mirror: false, scale: 1.15 }];

test("variant: reproducible, mirrors both ways, scale between 85% and 115%", () => {
  const mirrors = new Set(), scales = [];
  for (const s of SEEDS200) {
    const v = D.variant(s);
    assert.deepEqual(v, D.variant(s));
    assert.ok(v.scale >= 0.85 && v.scale <= 1.15, `scale ${v.scale}`);
    mirrors.add(v.mirror); scales.push(v.scale);
  }
  assert.deepEqual([...mirrors].sort(), [false, true]);
  assert.ok(Math.min(...scales) < 0.9 && Math.max(...scales) > 1.1, "the whole range is used");
  assert.deepEqual(D.vpt(p(13.5, 77), D.IDENTITY), p(13.5, 77));
});

test("variant: the point transform matches the SVG matrix and keeps the centre fixed", () => {
  for (const v of [...VARIANTS, D.IDENTITY]) {
    const [a, b, c, d, e, f] = D.variantMatrix(v);
    for (const q of [p(0, 0), p(400, 400), p(37, 251), p(200, 200)]) {
      const t = D.vpt(q, v);
      assert.ok(samePt(t, p(a * q.x + c * q.y + e, b * q.x + d * q.y + f)), JSON.stringify(v));
    }
    assert.ok(samePt(D.vpt(p(200, 200), v), p(200, 200)));
  }
  assert.ok(D.vpt(p(100, 50), { mirror: true, scale: 1 }).x === 300);
});

test("Varied: Klein and AHL answers are unchanged by mirroring and scaling (200 seeds), and follow the drawn geometry", () => {
  let swapsIfNaive = 0;
  for (const s of SEEDS200) {
    const k = D.klein(s), a = D.ahl(s);
    for (const v of [D.variant(s), ...VARIANTS]) {
      const kv = D.applyVariant(k, v), av = D.applyVariant(a, v);
      assert.equal(kv.answer, k.answer); assert.equal(D.kleinReading(kv), k.answer, `klein seed ${s}`);
      assert.equal(av.answer, a.answer); assert.equal(D.ahlReading(av), a.answer, `ahl seed ${s} ${JSON.stringify(v)}`);
      // without the mirror correction the anterior and posterior thirds would swap
      const naive = D.ahlThird(D.signedDist(av.capitellum.c, ...av.ref), av.capitellum.r);
      if (v.mirror && (a.answer === "anterior" || a.answer === "posterior")) { assert.notEqual(naive, a.answer); swapsIfNaive++; }
    }
  }
  assert.ok(swapsIfNaive > 50);
});

test("Varied: the transformed reference line scores as a pass with the scaled tolerance (200 seeds)", () => {
  for (const s of SEEDS200) {
    const v = D.variant(s), t = D.scaledTol(D.tolFor("varied"), v.scale);
    for (const sc of [D.applyVariant(D.klein(s), v), D.applyVariant(D.ahl(s), v)]) {
      const r = D.scoreLine(sc.ref, sc.ref, t);
      assert.equal(r.pass, true); assert.equal(r.angleError, 0); assert.equal(r.offset, 0);
    }
    const b = D.applyVariant(D.baumann(s), v);
    assert.equal(D.scoreLine(b.shaft, b.shaft, t).pass, true); assert.equal(D.scoreLine(b.physis, b.physis, t).pass, true);
    assert.ok(near(D.angleBetween(b.shaft, b.physis), D.baumann(s).baumann, 0.051), "Baumann angle kept");
    const c = D.applyVariant(D.cobb(s), v), r = D.scoreCobb([c.refTop, c.refBottom], c, t.cobb);
    assert.equal(r.pass, true); assert.equal(r.error, 0); assert.equal(r.upper.chosen, c.upper); assert.equal(r.lower.chosen, c.lower);
    assert.equal(r.upper.edge, "sup"); assert.equal(r.lower.edge, "inf");
    assert.deepEqual(D.endVertebrae(c.vertebrae), { upper: c.upper, lower: c.lower });
    assert.ok(sameSeg(c.refTop, D.endplate(c.vertebrae[c.upper], "sup")) && sameSeg(c.refBottom, D.endplate(c.vertebrae[c.lower], "inf")));
    // a neighbouring vertebra still fails after mirroring
    assert.equal(D.scoreCobb([D.endplate(c.vertebrae[c.upper - 1], "sup"), c.refBottom], c, t.cobb).pass, false);
    // Shenton: the transformed smooth arc traced through three of its own points passes
    const sh = D.applyVariant(D.shenton(s), v), ov = D.shentonOverlay(sh);
    const arc = D.scoreArc([ov.medial[0], D.vpt(D.quadPoint(...D.SHENTON.lateral, 0), v), ov.lateral[2]], D.shentonRef(v), t.arc);
    assert.equal(arc.pass, true, `shenton ${s}`);
    // reference lines stay on the 400-unit stage, where a handle can reach them
    for (const q of [...D.applyVariant(D.klein(s), v).ref, ...D.applyVariant(D.ahl(s), v).ref, ...c.refTop, ...c.refBottom, ...b.shaft, ...b.physis])
      assert.ok(q.x >= 4 && q.x <= 396 && q.y >= 4 && q.y <= 396, `seed ${s} ${q.x},${q.y}`);
  }
});

test("Varied: unit limits scale with the figure; angle limits do not", () => {
  const t = D.scaledTol(D.tolFor("varied"), 1.15);
  assert.equal(t.angle, 5); assert.ok(near(t.offset, 11.5)); assert.ok(near(t.arc, 17.25)); assert.equal(t.cobb, 5);
  const ref = [p(100, 200), p(300, 200)];
  assert.equal(D.scoreLine(shiftBy(ref, 0, 11.4), ref, t).pass, true);
  assert.equal(D.scoreLine(shiftBy(ref, 0, 11.6), ref, t).pass, false);
  assert.equal(D.scoreLine(shiftBy(ref, 0, 8.4), ref, D.scaledTol(D.tolFor("varied"), 0.85)).pass, true);
  assert.equal(D.scoreLine(shiftBy(ref, 0, 8.6), ref, D.scaledTol(D.tolFor("varied"), 0.85)).pass, false);
  assert.match(D.tolNote("varied"), /^Varied level\. .*mirrored left to right at random and drawn at 85 to 115% of its size/);
  assert.ok(!/mirrored/.test(D.tolNote("standard")));
});

test("Varied: hints and Show me follow the figure", () => {
  for (const s of SEEDS.slice(0, 40)) {
    const v = { mirror: true, scale: 0.9 + (s % 5) * 0.05 };
    const c = D.applyVariant(D.cobb(s), v);
    const polys = D.hintGlow(c);
    assert.ok(sameSet(polys[0].pts, D.vertebraCorners(c.vertebrae[c.upper])) && sameSet(polys[1].pts, D.vertebraCorners(c.vertebrae[c.lower])));
    const steps = D.demoSteps(c);
    assert.ok(sameSeg([steps[1].draw[0].p, steps[1].draw[0].q], c.refTop) && sameSeg([steps[2].draw[0].p, steps[2].draw[0].q], c.refBottom));
    assert.equal(steps.at(-1).caption, D.demoSteps(D.cobb(s)).at(-1).caption);
    const k = D.applyVariant(D.klein(s), v);
    assert.ok(sameSeg([D.hintGlow(k)[0].p, D.hintGlow(k)[0].q], k.ref));
    assert.ok(sameSet(D.demoSteps(k)[2].glow[0].pts, k.epiphysis.ring));
    const b = D.applyVariant(D.baumann(s), v), bd = D.demoSteps(b);
    assert.ok(sameSeg([bd[0].draw[0].p, bd[0].draw[0].q], b.shaft) && sameSeg([bd[1].draw[0].p, bd[1].draw[0].q], b.physis));
    const sh = D.applyVariant(D.shenton(s), v), g = D.hintGlow(sh), ov = D.shentonOverlay(sh);
    assert.ok(sameSet(g[1].pts, ov.neck));
    assert.ok(sameSet(g[0].pts ?? [g[0].a, g[0].c, g[0].b], ov.medial));
  }
  const cr = D.applyVariant({ id: "critoe" }, { mirror: true, scale: 1.1 });
  assert.deepEqual(D.hintGlow(cr, ["capitellum"]), [{ type: "centre", key: "radialHead" }]);
  assert.equal(D.demoSteps(cr).length, 4);
  // the identity variant leaves Standard and Exam figures exactly as before
  const k = D.klein(5), ki = D.applyVariant(k, D.IDENTITY);
  assert.deepEqual(ki.ref, k.ref); assert.deepEqual(D.hintGlow(ki), D.hintGlow(k)); assert.deepEqual(D.demoSteps(ki), D.demoSteps(k));
});

test("figure labels: a mirrored figure swaps right and left, the marker and the direction label", () => {
  assert.deepEqual(D.figureLabel("klein", false), { view: "AP, left hip", axis: "MEDIAL \u2190  \u2192 LATERAL", side: "L", say: "AP, left hip, marker L; medial is on the left of the figure, lateral on the right." });
  const m = D.figureLabel("klein", true);
  assert.equal(m.view, "AP, right hip"); assert.equal(m.side, "R"); assert.equal(m.axis, "LATERAL \u2190  \u2192 MEDIAL");
  assert.equal(D.figureLabel("ahl", true).axis, "ANTERIOR \u2190  \u2192 POSTERIOR");
  assert.equal(D.figureLabel("ahl", false).axis, "POSTERIOR \u2190  \u2192 ANTERIOR");
  // a spine seen from the front always has the patient's left on the viewer's right, whichever way the curve goes
  assert.equal(D.figureLabel("cobb", false).side, "L"); assert.equal(D.figureLabel("cobb", true).side, "L"); assert.equal(D.figureLabel("cobb", true).axis, "");
  for (const id of ["klein", "ahl", "cobb", "baumann", "shenton", "critoe"]) {
    if (id !== "cobb") assert.notEqual(D.figureLabel(id, false).side, D.figureLabel(id, true).side, id);
    assert.ok(!/!/.test(JSON.stringify(D.figureLabel(id, true))));
  }
  assert.equal(D.figureLabel("nope"), null);
});

test("explain the miss: angle error versus parallel shift, with the numbers", () => {
  const ref = [p(100, 200), p(300, 200)], t = D.tolFor("standard");
  assert.equal(D.explainMiss(D.scoreLine(ref, ref, t), t), null); // a pass needs no explanation
  assert.equal(D.explainMiss({ valid: false }, t), null);
  const rotated = D.scoreLine(rot(ref, 9), ref, t); // turned about the reference midpoint: offset 0
  const a = D.explainMiss(rotated, t);
  assert.equal(a.kind, "angle"); assert.match(a.text, /^Mostly an angle error: 9\u00b0 off the reference direction \(limit 5\u00b0\), while it passes 0 units/);
  const shifted = D.scoreLine(shiftBy(ref, 0, 16), ref, t); // parallel, 16 units away
  const b = D.explainMiss(shifted, t);
  assert.equal(b.kind, "position"); assert.match(b.text, /^Mostly a position error \(parallel but shifted\): it passes 16 units from the reference midpoint \(limit 10\), with the direction only 0\u00b0 off/);
  const both = D.explainMiss(D.scoreLine(shiftBy(rot(ref, 6), 0, 30), ref, t), t); // 6/5 = 1.2 against 30/10 = 3: position leads
  assert.equal(both.kind, "position"); assert.match(both.text, /^Mostly a position error: it passes [\d.]+ units .* and the direction is also 6\u00b0 off \(limit 5\u00b0\)\.$/);
  const mostlyAngle = D.explainMiss(D.scoreLine(shiftBy(rot(ref, 12), 0, 11), ref, t), t); // 2.4 against about 1.1
  assert.equal(mostlyAngle.kind, "angle");
  assert.match(D.explainMiss(rotated, t, "shaft line").text, /^Mostly an angle error on the shaft line:/);
  const scaled = D.scaledTol(t, 1.15); assert.match(D.explainMiss(D.scoreLine(shiftBy(ref, 0, 20), ref, scaled), scaled).text, /\(limit 11\.5\)/);
  for (const r of [a, b, both, mostlyAngle]) assert.ok(!r.text.includes("!"));
});

test("page: Varied level and the film look switch are wired; the only pictures are the ones built from the bones", () => {
  assert.match(page, /data-level="varied" aria-pressed="false"/);
  assert.match(page, /data-look="bone" aria-pressed="true"/);
  assert.match(page, /data-look="film" aria-pressed="false"/);
  for (const k of ["feTurbulence", "feColorMatrix", "feGaussianBlur", "radialGradient", "dl-f-film", "dl-f-haze", "dl-marker"]) assert.ok(js.includes(k), k);
  assert.ok(!/\.png|\.jpe?g/.test(js + page)); assert.ok((js + page).split("\n").filter((l) => l.includes(".webp")).every((l) => l.includes("`/lab/draw-the-line/bones/")), "only the bone pictures");
  assert.ok(!/<animate|animation/.test(js.match(/feTurbulence[\s\S]{0,400}/)[0]), "texture is never animated");
  assert.match(js, /explainMiss/);
});

test("bone pictures: every piece a figure uses has a picture, a place on the sheet and a 3D shape, and the files stay small", () => {
  const FIG = createRequire(import.meta.url)(join(ROOT, "lab/draw-the-line/landmarks.js")), dir = join(ROOT, "lab/draw-the-line/bones/");
  const shapes = new Set(JSON.parse(readFileSync(dir + "bones.json", "utf8")).parts.map((q) => q.n));
  const sizeOf = (b) => { // width and height from a WebP header
    const kind = b.toString("latin1", 12, 16);
    if (kind === "VP8X") return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
    if (kind === "VP8L") { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >>> 14) & 0x3fff) + 1]; }
    return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  };
  let total = 0;
  for (const [id, F] of Object.entries(FIG)) {
    for (const look of ["bone", "film"]) { const b = readFileSync(dir + `${id}-${look}.webp`); total += b.length; assert.deepEqual(sizeOf(b), F.sheet, `${id} ${look}`); }
    for (const q of F.parts) assert.ok(q.at[0] >= 0 && q.at[1] >= 0 && q.at[0] < F.sheet[0] && q.at[1] < F.sheet[1], `${id} ${q.id}`);
  }
  assert.ok(total < 900e3, `pictures ${total}`); assert.ok(shapes.size > 20);
  const of = { klein: "hip", shenton: "hip", ahl: "ahl", baumann: "baumann", critoe: "critoe", cobb: "cobb" };
  for (const [id, fig] of Object.entries(of)) {
    const known = new Set(FIG[fig].parts.map((q) => q.id));
    for (const [part, m] of (id === "critoe" ? D.critoe() : D[id](7)).pose) { assert.ok(known.has(part), `${id} ${part}`); assert.ok(m.length === 6 && m.every(Number.isFinite)); }
  }
});

test("picture and score cannot drift apart: a piece and its landmark move by the same matrix", () => {
  const FIG = createRequire(import.meta.url)(join(ROOT, "lab/draw-the-line/landmarks.js")), by = (sc) => Object.fromEntries(sc.pose);
  for (const s of SEEDS) {
    const k = D.klein(s), kp = by(k); assert.ok(sameSeg(k.ref, FIG.hip.neckTop.map((q) => D.mpt(kp.neck, q)))); assert.ok(sameSet(k.epiphysis.ring, FIG.hip.epiphysis.map((q) => D.mpt(kp.epi, q))));
    const a = D.ahl(s), ap = by(a); assert.ok(sameSeg(a.ref, FIG.ahl.cortex.map((q) => D.mpt(ap.shaft, q)))); assert.ok(samePt(a.capitellum.c, D.mpt(ap.distal, FIG.ahl.capitellum.c)));
    const b = D.baumann(s), bp = by(b); assert.ok(sameSeg(b.shaft, FIG.baumann.shaft.map((q) => D.mpt(bp.shaft, q)))); assert.ok(sameSeg(b.physis, FIG.baumann.physis.map((q) => D.mpt(bp.cap, q))));
  }
});

// ---------- the end of a drill ----------
const ui = readFileSync(join(ROOT, "lab/draw-the-line/ui.js"), "utf8");
test("the figure is a group, not a picture, because its handles are controls", () => {
  assert.match(ui, /class: 'dl-svg dl-top', role: 'group', 'aria-labelledby': 'dl-svg-t'/);
  assert.doesNotMatch(ui, /role: 'img'/);
});

test("a finished drill shows the way on beside Next figure: the lesson's next step for its own drill, otherwise the viva page", () => {
  assert.match(page, /<nav class="osg-route"[^>]* data-from="ahl"/, "the lesson says which drill is its own");
  assert.match(page, /<li class="next"><small>2 Viva<\/small><a href="\/viva\?card=paediatric-elbow-fractures">/);
  assert.match(ui, /onward\.href = own \? step\.getAttribute\('href'\) : '\/viva';/);
  assert.match(ui, /function next\(\) \{ btnNext\.hidden = false; wayOn\(true\); btnNext\.focus\(\); \}/);
  assert.match(ui, /function lockAids\(\) \{ btnCheck\.hidden = btnHint\.hidden = btnShow\.hidden = true; \}/, "spent buttons leave the bar");
});

test("hint and feedback styling follows the existing two-tier aid sequence and resets per figure", () => {
  const from = ui.indexOf("  btnHint.addEventListener('click'"), to = ui.indexOf("  // ---------- Show me:",from);
  assert.ok(from >= 0 && to > from);
  const messages = [], classes = new Set(), out = {dataset:{}};
  const btnHint = {textContent:"Hint",disabled:false,classList:{add:x=>classes.add(x)},addEventListener:(k,fn)=>btnHint[k]=fn};
  let glowCalls=0;
  const D = {hintText:()=>"Existing hint",hintGlow:()=>[]};
  const inspect = new Function("btnHint","out","D","close3d","glow","add","drill","sc","tapOrder",
    "let state='draw',hintTier=0,mode='scored';\n"+ui.slice(from,to)+"\nreturn ()=>({hintTier,mode});")(btnHint,out,D,()=>{},()=>glowCalls++,(...p)=>messages.push(...p),"ahl",{},[]);
  btnHint.click();
  assert.deepEqual(inspect(),{hintTier:1,mode:"hinted"}); assert.equal(out.dataset.feedback,"hint"); assert.ok(classes.has("dl-hint-used"));
  assert.equal(btnHint.textContent,"Stronger hint"); assert.deepEqual(messages,["Hint: Existing hint","This figure will be recorded as hinted."]);
  btnHint.click(); assert.deepEqual(inspect(),{hintTier:2,mode:"hinted"}); assert.equal(btnHint.disabled,true); assert.equal(glowCalls,1);
  btnHint.click(); assert.equal(glowCalls,1);
  assert.match(ui,/function start\(\) \{[\s\S]*?delete out\.dataset\.feedback; btnHint\.classList\.remove\('dl-hint-used'\);[\s\S]*?hintTier = 0/);
  assert.match(ui,/const said = \(\.\.\.ps\) => \{ out\.dataset\.feedback = 'review'; out\.replaceChildren/);
  assert.match(ui,/out\.dataset\.feedback = 'demo';\n    out\.replaceChildren\(txt\('p', 'Worked demonstration/);
  const css = readFileSync(join(ROOT,"lab/draw-the-line/drills.css"),"utf8");
  assert.match(css,/\.dl-btn:focus-visible\{outline:3px solid var\(--osg-focus\)/);
  assert.match(css,/\.dl-out\[data-feedback="hint"\]\{background:var\(--osg-amber-soft\)/);
  assert.match(css,/@media\(prefers-reduced-motion:no-preference\)\{\.dl-btn\{transition:/);
  assert.match(page,/id="dl-out" aria-live="polite"/);
});
