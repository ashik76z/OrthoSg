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

test("Cobb scoring: 5 degree boundary", () => {
  const c = { cobb: 30 };
  const at = (deg) => [[p(0, 0), p(100, 0)], [p(0, 0), p(100 * Math.cos(deg * Math.PI / 180), 100 * Math.sin(deg * Math.PI / 180))]];
  assert.equal(D.scoreCobb(at(35), c).pass, true);
  assert.equal(D.scoreCobb(at(35.2), c).pass, false);
  assert.equal(D.scoreCobb([at(30)[0]], c).valid, false);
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
