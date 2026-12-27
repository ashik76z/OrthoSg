// node --test tools/parallax/cases.test.mjs : the versioned case format, answer keys, uncertainty, repeats and release states.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { load, select, recordHash } from "./build.mjs";
const require = createRequire(import.meta.url);
const E = require("../../parallax/js/engine.js"), T = require("../../parallax/js/teach.js"), PR = require("../../parallax/js/practice.js");
const CASES = require("../../parallax/js/cases.js");
const clone = (x) => JSON.parse(JSON.stringify(x));

test("cases.js is generated from the records and current", () => { execFileSync("node", ["tools/parallax/build.mjs", "--check"]); });

test("six exercises and a no-change control, every record valid, one format and one model", () => {
  assert.deepEqual(CASES.map((c) => c.concept), ["depth", "lateral", "bend", "rotation", "shortening", "ambiguity", "control"]);
  for (const c of CASES) {
    assert.deepEqual(T.validate(c), [], c.id);
    assert.equal(c.format, "parallax-case/1");
    assert.deepEqual(c.model, { id: E.MODEL.id, version: E.MODEL.version });
    assert.equal(c.rights.patient_data, "none");
    assert.equal(c.review.clinical_content, false, `${c.id}: published records carry no clinical content`);
    assert.ok(!("answer" in c) && !JSON.stringify(c.variants).includes("answer"), `${c.id}: answers are derived, never stored`);
  }
});

test("answer keys come from the transforms", () => {
  const key = (id, v) => T.truth(T.resolve(CASES.find((c) => c.id === id), v));
  assert.equal(key("hidden-depth", "v1"), "B"); assert.equal(key("hidden-depth", "v2"), "A");
  assert.equal(key("hidden-depth", "reversed"), "neither"); assert.equal(key("hidden-depth", "removed"), "neither");
  assert.equal(key("lateral-shift", "v1"), "A"); assert.equal(key("bend", "v1"), "bend"); assert.equal(key("bend", "control"), "shorten");
  assert.equal(key("rotation", "v1"), "turn"); assert.equal(key("rotation", "control"), "lateral"); assert.equal(key("shortening", "v1"), "B");
  assert.equal(key("ambiguous", "v1"), "B"); assert.equal(key("no-change", "v1"), "neither");
});

test("uncertainty is warranted exactly when the view cannot decide, and only then", () => {
  const c = CASES[0], r = T.resolve(c, "v1");
  assert.equal(T.judge(r, "cant", 0).verdict, "warranted-uncertainty");
  assert.equal(T.judge(r, "B", 0).verdict, "unsupported-guess"); // right by luck is still not supported by the view
  assert.equal(T.judge(r, "B", 0).matchedTruth, true);
  assert.equal(T.judge(r, "B", 90).verdict, "correct");
  assert.equal(T.judge(r, "cant", 90).verdict, "unwarranted-uncertainty");
  assert.equal(T.judge(r, "A", 30).verdict, "wrong");
  const ctl = T.resolve(CASES.find((x) => x.id === "no-change"), "v1");
  assert.equal(T.judge(ctl, "cant", 0).verdict, "warranted-uncertainty");
  assert.equal(T.judge(ctl, "neither", 90).verdict, "correct");
  const sh = T.resolve(CASES.find((x) => x.id === "shortening"), "v1");
  assert.equal(T.judge(sh, "cant", 90).verdict, "unwarranted-uncertainty", "shortening shows in every view");
  const lat = T.resolve(CASES.find((x) => x.id === "lateral-shift"), "v1");
  assert.equal(T.judge(lat, "cant", 90).verdict, "warranted-uncertainty"); assert.equal(T.judge(lat, "A", 0).verdict, "correct");
});

test("explanations are filled from the geometry of the pair and the view", () => {
  const r = T.resolve(CASES[0], "v1");
  const x = T.explain(r, 90);
  assert.match(x.found, /0\.60 × sin 90° = 0\.60 u/);
  assert.match(T.explain(r, 30).found, /0\.60 × sin 30° = 0\.30 u/);
  assert.match(T.explain(T.resolve(CASES[0], "removed"), 90).lost, /same model in the same pose/);
  const rk = T.rankViews(r); assert.equal(rk.best, 90);
  assert.equal(T.rankViews(T.resolve(CASES[0], "removed")).best, null);
  const m = T.measureTruth(r, 90); assert.equal(m.side, "B"); assert.ok(Math.abs(m.value - 0.6 - 0.06 * 0) < 1e-9);
});

test("practice: a missed concept returns after two intervening cases, as a new labelled pair, at most twice", () => {
  const s = PR.create(CASES);
  const seq = [];
  let item;
  while ((item = PR.next(s))) {
    const miss = item.caseId === "bend"; // always miss bend
    const j = { good: !miss, verdict: miss ? "wrong" : "correct" };
    PR.record(s, { first: { good: true }, final: j, firstConfidence: "fairly-sure", finalConfidence: miss ? "certain" : "guess", drawError: miss ? undefined : 0.05 });
    seq.push(item);
  }
  const idx = seq.map((x, i) => [x, i]).filter(([x]) => x.caseId === "bend").map(([, i]) => i);
  assert.equal(idx.length, 3, "first attempt plus two repeats");
  for (let k = 1; k < idx.length; k++) assert.ok(idx[k] - idx[k - 1] - 1 >= PR.GAP, `at least ${PR.GAP} cases between`);
  const bends = seq.filter((x) => x.caseId === "bend");
  assert.deepEqual(bends.map((b) => b.repeat), [false, true, true]);
  assert.equal(new Set(bends.map((b) => b.variantId)).size, 3, "each repeat is a different pair");
  const sum = PR.summary(s), b = sum.find((x) => x.concept === "bend"), d = sum.find((x) => x.concept === "depth");
  assert.equal(b.accuracy, 0); assert.equal(b.confidentMisses, 3); assert.equal(b.precision, null);
  assert.equal(d.accuracy, 1); assert.ok(Math.abs(d.precision - 0.05) < 1e-12);
  assert.ok(PR.done(s));
  // reproducible: the same answers give the same sequence
  const s2 = PR.create(CASES); const seq2 = [];
  while ((item = PR.next(s2))) { const miss = item.caseId === "bend"; PR.record(s2, { first: { good: true }, final: { good: !miss }, firstConfidence: "guess", finalConfidence: "guess" }); seq2.push(item.caseId + item.variantId); }
  assert.deepEqual(seq2, seq.map((x) => x.caseId + x.variantId));
});

test("validation refuses unsafe or broken records", () => {
  const base = clone(CASES[0]);
  const bad = (mut, re) => { const c = clone(base); mut(c); assert.ok(T.validate(c).some((e) => re.test(e)), re + " " + JSON.stringify(T.validate(c))); };
  bad((c) => (c.question.choices = c.question.choices.filter((x) => x.id !== "cant")), /cant/);
  bad((c) => (c.variants[0].B = { shorten: 0.6 }), /touching|clipped/);
  bad((c) => (c.variants[0].B = { warp: 1 }), /unknown variable/);
  bad((c) => (c.review.clinical_content = true), /clinical content/);
  bad((c) => { c.review.state = "approved"; c.review.approved_hash = "x"; }, /hash/);
  bad((c) => (c.rights.patient_data = "some"), /patient_data/);
  bad((c) => (c.judgement.choices.forEach((x) => (x.changes = true))), /exactly one/);
  bad((c) => (c.prompts.examiner = ["one"]), /three examiner/);
  bad((c) => (c.question.choices.push({ id: "free", type: "text", text: "Type here" })), /free-text/);
  bad((c) => (c.format = "other/1"), /format/);
});

test("release states: drafts never reach cases.js; approval binds to the exact revision", () => {
  const dir = mkdtempSync(join(tmpdir(), "px-"));
  const ok = clone(CASES[0]); ok.id = "approved-one"; ok.order = 50; ok.review = { state: "approved", clinical_content: true, approved_by: "Ashik", approved_on: "2026-12-27", approved_hash: null, note: "" };
  ok.review.approved_hash = recordHash(ok);
  const edited = clone(ok); edited.id = "edited-one"; edited.title = "Changed after approval";
  const draft = clone(CASES[1]); draft.id = "draft-one"; draft.review.state = "draft";
  const queue = clone(CASES[2]); queue.id = "queued-one"; queue.review.state = "clinical-review-needed"; queue.review.clinical_content = true;
  for (const [n, r] of [["a.json", ok], ["b.json", edited], ["c.json", draft], ["d.json", queue]]) writeFileSync(join(dir, n), JSON.stringify(r));
  const { out, withheld, problems } = select(load(dir));
  assert.deepEqual(problems, []);
  assert.deepEqual(out.map((r) => r.id), ["approved-one"]);
  assert.equal(withheld.length, 3);
  assert.ok(withheld.some((w) => /edited-one.*does not match/.test(w)));
  // the worked authoring example is valid and stays a draft
  const ex = JSON.parse(readFileSync("tools/parallax/examples/authoring-example.json", "utf8"));
  assert.deepEqual(T.validate(ex), []); assert.equal(ex.review.state, "draft");
  assert.ok(!CASES.some((c) => c.id === ex.id));
});
