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
    assert.equal(k.answer, D.perpDist(k.epiphysis.c, ...k.ref) < k.epiphysis.r ? "intersects" : "misses");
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
  assert.equal(ref[0].x, 120); assert.equal(ref.at(-1).x, 262);
  // through-point control: the curve passes the middle handle at t = 0.5
  const a = p(0, 0), m = p(50, -20), b = p(100, 0);
  const at = D.quadPoint(a, D.controlThrough(a, m, b), b, 0.5);
  assert.ok(Math.abs(at.x - 50) < 1e-9 && Math.abs(at.y + 20) < 1e-9);
  const good = D.scoreArc([p(120, 228), D.quadPoint(...D.SHENTON.lateral, 0), p(262, 290)], ref);
  assert.equal(good.valid, true); assert.ok(good.meanDist < 6, `mean ${good.meanDist}`); assert.equal(good.pass, true);
  const short = D.scoreArc([p(120, 228), p(140, 222), p(160, 220)], ref); // right place, a third of the arc
  assert.equal(short.pass, false);
  const mm = D.quadPoint(...D.SHENTON.lateral, 0);
  const low = D.scoreArc([p(120, 258), p(mm.x, mm.y + 30), p(262, 320)], ref); // whole arc 30 units too low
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

test("page: banner, noindex, schematic notice, no storage or network, no unlisted links, no institutional names", () => {
  assert.ok(page.includes("Educational simulation tool only. Not for clinical diagnosis or patient care. Do not enter identifiable patient data."));
  assert.match(page, /<meta name="robots" content="noindex">/);
  assert.match(page, /original schematic/i);
  assert.ok(!/<input|<textarea|<select/.test(page));
  assert.ok(!/localStorage|sessionStorage|indexedDB|fetch\(|XMLHttpRequest|sendBeacon|innerHTML/.test(js));
  assert.ok(!/\/fellowship|href="\/viva|href="\/tools/.test(page));
  assert.ok(!/\b(KKH|SingHealth|Duke-NUS|NUS|NUH|YLLSoM|NTU|Panopto|Elentra)\b/.test(page + js));
});
