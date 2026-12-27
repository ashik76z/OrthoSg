// node --test tools/parallax/journeys.test.mjs : runs the real PARALLAX pages and scripts in a small DOM (fakedom.mjs)
// and works through every learner and tutor journey with taps and keys. No browser and no packages: this proves the
// logic and the wiring, not the layout. Layout at 360, 768 and 1440 px needs a real browser (see the QA record).
import { test } from "node:test";
import assert from "node:assert/strict";
import { load, Ev } from "./fakedom.mjs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const CASES = require("../../parallax/js/cases.js");
const ROOT = new URL("../..", import.meta.url).pathname;

function lessonPage(opts) {
  const p = load(ROOT, "parallax/index.html", opts);
  const d = p.doc, panel = () => d.querySelector("#lesson-panel");
  const pick = (legend, val) => {
    const fs = panel().querySelectorAll("fieldset").find((f) => f.querySelector("legend").textContent.startsWith(legend));
    assert.ok(fs, "no question starting " + legend);
    fs.querySelectorAll("input").find((i) => i.value === val).click();
  };
  const primary = () => panel().querySelector(".px-primary");
  const everything = () => d.documentElement.textContent + [...d.querySelectorAll("*")].map((e) => [...e.attrs.values()].join(" ")).join(" ");
  return Object.assign(p, { d, panel, pick, primary, everything });
}

test("opening lesson: front pair, hidden answer, separate confidence, second view, reveal, scrub back, fresh pair", () => {
  const p = lessonPage();
  assert.deepEqual(p.errors, []);
  const { d } = p;
  assert.equal(d.querySelector("#lesson-h").textContent, "Which lower segment moved towards you?");
  assert.equal(d.querySelectorAll("#lesson-stage canvas.px-img").length, 2);
  assert.ok(d.querySelectorAll("#lesson-stage canvas.px-img").every((c) => c._image), "both images drawn on load");
  const [A, B] = d.querySelectorAll("#lesson-stage canvas.px-img").map((c) => Buffer.from(c._image.data));
  assert.ok(A.equals(B), "the two front projections match exactly");
  assert.deepEqual(p.panel().querySelectorAll("fieldset")[0].querySelectorAll("input").map((i) => i.value), ["A", "B", "neither", "cant"]);
  assert.match(d.querySelector(".px-sr").textContent, /identical/);
  for (const c of d.querySelectorAll("#lesson-stage canvas.px-img")) assert.match(c.getAttribute("aria-label"), /^Model [AB]: schematic model · simulated projection seen from 0 degrees\.$/);
  // before the reveal nothing in the page gives the answer away
  const before = p.everything();
  for (const leak of ["Clinical link", "Answer:", "towards you.", "depth of", "First pair", "0.60", "B moved", "lower centre"]) assert.ok(!before.includes(leak), "leaks: " + leak);
  for (const ov of d.querySelectorAll("#lesson-stage canvas.px-ov")) assert.ok(!(ov._ov || []).length, "no landmark marks drawn before the reveal");
  assert.equal(d.querySelector("#lesson-viewctl input").disabled, true, "views stay locked until a prediction is made");
  // the answer alone does not unlock the next step: confidence is recorded separately
  p.pick("Which", "cant"); assert.equal(p.primary().disabled, true);
  p.pick("How sure", "guess"); assert.equal(p.primary().disabled, false);
  p.primary().click(); p.flush();
  assert.match(p.panel().textContent, /identical, so nothing here can decide it/);
  assert.equal(d.querySelector("#lesson-viewctl input").disabled, false);
  // a second view, both models turning together
  d.querySelectorAll("#lesson-viewctl button").find((b) => b.getAttribute("data-view") === "90").click(); p.flush(200);
  assert.match(d.querySelector(".px-sr").textContent, /^View 90 degrees: images A and B differ\. In B the lower centre sits 0\.60 model units further right/);
  const [A9, B9] = d.querySelectorAll("#lesson-stage canvas.px-img").map((c) => Buffer.from(c._image.data));
  assert.ok(!A9.equals(B9));
  p.pick("Which", "B"); p.pick("How sure", "certain"); p.primary().click(); p.flush();
  const t = p.panel().textContent;
  assert.match(t, /Answer: B: depth of 0\.60 u towards you\./);
  assert.match(t, /Your first prediction, revisited: I can’t tell from this view at 0°, warranted uncertainty\./);
  assert.match(t, /What the first view lost.*keeps each line’s total and loses where along the line/);
  assert.match(t, /0\.60 × sin 90° = 0\.60 u/);
  assert.match(t, /Clinical link: a radiograph is a projection too\..*Sources: Another fractured neck of femur: do we need a lateral X-ray\? \(Br J Radiol, 2011\).*Approved for this exact wording by Ashik, 27 Dec 2026\./);
  assert.equal(d.querySelector(".px-clinical a").getAttribute("href"), "https://doi.org/10.1259/bjr/57316056");
  // scrub back until the difference disappears
  const sl = d.querySelector("#lesson-viewctl input");
  for (const v of [45, 10, 3, 1]) { sl.value = v; sl.dispatchEvent(new Ev("input")); p.flush(); }
  assert.match(d.querySelector(".px-live").textContent, /At 1°: .*less than one pixel/);
  sl.value = 0; sl.dispatchEvent(new Ev("input")); p.flush();
  assert.match(d.querySelector(".px-live").textContent, /At 0°: the two images are identical/);
  assert.match(d.querySelector(".px-gone").textContent, /disappeared at 0°/);
  // fresh pairs: reversed and removed
  p.panel().querySelectorAll("button").find((b) => b.textContent === "Reverse the hidden change").click(); p.flush();
  assert.equal(d.querySelector("#lesson-label").textContent, "Same case, hidden change reversed");
  p.pick("Which", "B"); p.pick("How sure", "fairly-sure"); p.primary().click(); p.flush();
  const sl2 = d.querySelector("#lesson-viewctl input"); sl2.value = 60; sl2.dispatchEvent(new Ev("input")); p.flush();
  p.pick("Which", "neither"); p.pick("How sure", "fairly-sure"); p.primary().click(); p.flush();
  assert.match(p.panel().textContent, /Answer: Neither\. The change was depth of 0\.60 u away from you\./);
  p.panel().querySelectorAll("button").find((b) => b.textContent === "Remove it").click(); p.flush();
  const [Ar, Br] = d.querySelectorAll("#lesson-stage canvas.px-img").map((c) => Buffer.from(c._image.data));
  assert.ok(Ar.equals(Br));
  assert.deepEqual(p.errors, []);
});

test("measuring after the reveal by keyboard: precision is reported apart from the answer", () => {
  const p = lessonPage(), { d } = p;
  p.pick("Which", "A"); p.pick("How sure", "certain"); p.primary().click(); p.flush();
  d.querySelectorAll("#lesson-viewctl button").find((b) => b.getAttribute("data-view") === "90").click(); p.flush(200);
  p.pick("Which", "B"); p.pick("How sure", "certain"); p.primary().click(); p.flush();
  p.panel().querySelectorAll("button").find((b) => b.textContent === "Start measuring").click(); p.flush();
  const f = d.querySelectorAll("#lesson-stage .px-frame")[1];
  assert.equal(f.getAttribute("tabindex"), "0"); assert.equal(d.activeElement, f);
  const key = (k, shift) => f.dispatchEvent(new Ev("keydown", { key: k, shiftKey: !!shift }));
  for (let i = 0; i < 14; i++) key("ArrowUp", true); key("Enter");
  for (let i = 0; i < 12; i++) key("ArrowRight"); for (let i = 0; i < 4; i++) key("ArrowDown"); for (let i = 0; i < 3; i++) key("ArrowDown", true); key("Enter");
  assert.match(d.querySelector(".px-mres").textContent, /You measured 0\.60 u in this view \(projected\)\. The model gives 0\.60 u in this view: off by 0\.00 u\./);
  // adjust a placed point with N and the arrows, then clear with Delete
  key("n"); key("ArrowRight"); key("Enter");
  assert.match(d.querySelector(".px-mres").textContent, /You measured 0\.(55|65) u/);
  key("Delete"); assert.equal(d.querySelector(".px-mres").textContent, "");
  // large steps with Ctrl, so a long line needs few presses
  f.dispatchEvent(new Ev("keydown", { key: "Enter" })); for (let i = 0; i < 4; i++) f.dispatchEvent(new Ev("keydown", { key: "ArrowDown", ctrlKey: true })); f.dispatchEvent(new Ev("keydown", { key: "Enter" }));
  assert.match(d.querySelector(".px-mres").textContent, /You measured 0\.00 u/, "a vertical 2 u line has no side-to-side gap");
  assert.deepEqual(p.errors, []);
});

test("resident challenge: commit to one view and what would change the judgement before seeing it", () => {
  const p = lessonPage({ search: "?level=resident" }), { d } = p;
  assert.equal(d.querySelector('#lesson-level button[data-level="resident"]').getAttribute("aria-pressed"), "true");
  p.pick("Which", "B"); p.pick("How sure", "certain"); p.primary().click(); p.flush();
  assert.match(p.panel().textContent, /cannot come from what you see/);
  assert.equal(d.querySelector("#lesson-viewctl input").disabled, true, "no peeking before choosing");
  p.pick("Pick one more view", "30"); assert.equal(p.primary().disabled, true);
  p.pick("What would change", "j2"); p.primary().click(); p.flush(200);
  assert.match(d.querySelector(".px-sr").textContent, /^View 30 degrees/);
  assert.equal(d.querySelector("#lesson-viewctl input").disabled, true, "only the chosen view until answered");
  p.pick("Which", "B"); p.pick("How sure", "fairly-sure"); p.primary().click(); p.flush();
  assert.match(p.panel().textContent, /Your choice of view: 30°\. Landmark shift at each offered view: 30° 0\.30 u, 60° 0\.52 u, 90° 0\.60 u\. The most telling was 90°\. What would change it: a different view in which depth becomes side-to-side\./);
  assert.equal(d.querySelector("#lesson-viewctl input").disabled, false);
  assert.deepEqual(p.errors, []);
});

test("every case opens as a lesson and can be worked to the reveal", () => {
  for (const c of CASES) for (let i = 0; i < c.variants.length; i++) {
    const p = lessonPage({ search: `?case=${c.id}&pair=${i + 1}` }), { d } = p;
    assert.equal(d.querySelector("#lesson-title").textContent, c.title);
    assert.equal(d.querySelector("#lesson-label").textContent, "", "learner link shows no pair label");
    p.pick(c.question.text.slice(0, 6), "cant"); p.pick("How sure", "guess"); p.primary().click(); p.flush();
    d.querySelectorAll("#lesson-viewctl button").find((b) => b.getAttribute("data-view") === String(c.next_views.at(-1))).click(); p.flush(200);
    p.pick(c.question.text.slice(0, 6), c.question.choices[0].id); p.pick("How sure", "guess"); p.primary().click(); p.flush();
    assert.match(p.panel().textContent, /Answer: /, `${c.id} pair ${i + 1}`);
    assert.deepEqual(p.errors, [], c.id);
  }
});

test("Change one thing: one variable at a time, others locked, presets, blocked moves, undo, reset, surface, measuring after resize", () => {
  const p = load(ROOT, "parallax/index.html", { hash: "#change" }), d = p.doc;
  p.win.location.hash = "#change"; p.win.dispatchEvent(new Ev("hashchange")); p.flush();
  assert.equal(d.querySelector("#v-change").hidden, false); assert.equal(d.querySelector("#v-lesson").hidden, true);
  assert.equal(d.querySelector('.px-nav a[href="#change"]').getAttribute("aria-current"), "page");
  const val = () => d.querySelector("#lab-value").textContent, locked = () => d.querySelector("#lab-locked").textContent;
  assert.equal(val(), "0.00 u"); assert.match(locked(), /Viewpoint: 0° \(locked\).*Shortening: 0\.00 u \(locked\)/);
  assert.doesNotMatch(locked(), /Depth/, "the variable being changed is not listed as locked");
  d.querySelector("#lab-plus").click(); d.querySelector("#lab-plus").click();
  assert.equal(val(), "0.10 u"); assert.match(d.querySelector("#lab-facts").textContent, /z 0\.10 u/);
  assert.match(d.querySelector("#lab-facts").textContent, /block to far end: 5\.63 u/);
  d.querySelectorAll("#lab-var input").find((i) => i.value === "shorten").click();
  assert.match(locked(), /Depth: 0\.10 u \(locked\)/);
  const sl = d.querySelector("#lab-slider"); sl.value = 0.6; sl.dispatchEvent(new Ev("input")); p.flush();
  assert.match(d.querySelector("#lab-msg").textContent, /^Stopped at 0\.45 u: any further and the lower segment would touch the fixed upper segment\.$/);
  d.querySelector("#lab-undo").click(); assert.equal(val(), "0.00 u");
  d.querySelector("#lab-side").click(); p.flush(100);
  assert.match(d.querySelector("#lab-stage .px-kind").textContent, /simulated projection · 90°/);
  d.querySelectorAll("#lab-mode input").find((i) => i.value === "surface").click(); p.flush();
  assert.match(d.querySelector("#lab-stage .px-kind").textContent, /surface view · 90°/);
  d.querySelector("#lab-line").click();
  const ov = d.querySelector("#lab-stage .px-ov");
  const tap = (x, y) => { ov.dispatchEvent(new Ev("pointerdown", { clientX: x, clientY: y, pointerId: 1 })); ov.dispatchEvent(new Ev("pointerup", { pointerId: 1 })); };
  tap(110, 100); tap(110, 200); p.flush();
  const reading = d.querySelector("#lab-mres").textContent;
  assert.match(reading, /^Line 1: 4\.00 u long .*projected values in this view, in model units, not 3D values\.$/);
  ov._w = 440; ov._h = 728; d.querySelector("#lab-ghost").click(); p.flush();
  assert.equal(d.querySelector("#lab-mres").textContent, reading, "a resize does not change a reading");
  d.querySelector("#lab-angle").click(); tap(110, 60); tap(110, 300); tap(60, 60); tap(160, 300); p.flush();
  assert.match(d.querySelector("#lab-mres").textContent, /Angle between the lines: \d+°/);
  d.querySelector("#lab-reset").click();
  assert.match(d.querySelector("#lab-msg").textContent, /Back to the starting pose/);
  assert.deepEqual(p.errors, []);
});

test("practice: a full session with labelled repeats and a private map that lives only in the page", () => {
  const p = load(ROOT, "parallax/index.html", { hash: "#practice" }), d = p.doc;
  p.win.location.hash = "#practice"; p.win.dispatchEvent(new Ev("hashchange")); p.flush();
  const pan = () => d.querySelector("#practice-panel");
  const labels = [];
  for (let k = 0; k < 40 && pan().querySelector("fieldset"); k++) {
    labels.push(d.querySelector("#practice-label").textContent);
    const fs = () => pan().querySelectorAll("fieldset");
    fs()[0].querySelectorAll("input")[0].click(); fs()[1].querySelectorAll("input")[2].click(); pan().querySelector(".px-primary").click(); p.flush();
    fs()[0].querySelectorAll("input").at(-1).click(); fs()[1].querySelectorAll("input")[0].click(); pan().querySelector(".px-primary").click(); p.flush(200);
    fs()[0].querySelectorAll("input")[1].click(); fs()[1].querySelectorAll("input")[1].click(); pan().querySelector(".px-primary").click(); p.flush();
    pan().querySelector(".px-primary").click(); p.flush();
  }
  assert.match(pan().textContent, /Session complete/);
  assert.equal(labels[0], "Case 1 of 7");
  assert.ok(labels.includes("Repeat: same case family, new pair"));
  assert.ok(labels.filter((l) => /^Case/.test(l)).length === 7);
  const map = d.querySelector("#practice-map").textContent;
  assert.match(map, /reloading forgets it/);
  for (const col of ["Final answer right", "First answer fitted the view", "Confidence", "Certain but wrong", "Drawing error"]) assert.ok(map.includes(col), col);
  assert.deepEqual(p.errors, [], "no storage, network or script errors");
});

test("examiner: three progressive prompts, concealed notes, print sheet, learner link with no answers or progress", async () => {
  const p = load(ROOT, "parallax/examiner/index.html", { search: "?case=hidden-depth" }), d = p.doc;
  const visible = () => d.querySelectorAll("#ex-prompts li").filter((l) => !l.hidden).length;
  assert.equal(visible(), 1); assert.equal(d.querySelector("#ex-notes").open, false);
  assert.match(d.querySelector("#ex-notes-body").textContent, /Answer: B\./);
  d.querySelector("#ex-next").click(); assert.equal(visible(), 2);
  d.querySelector("#ex-next").click(); assert.equal(visible(), 3); assert.equal(d.querySelector("#ex-next").disabled, true);
  const ps = d.querySelector("#ex-pair"); ps.value = 2; ps.dispatchEvent(new Ev("change")); p.flush();
  const link = d.querySelector("#ex-link").textContent;
  assert.equal(link, "https://preview.invalid/parallax/index.html?case=hidden-depth&pair=3");
  const u = new URL(link);
  assert.deepEqual([...u.searchParams.keys()], ["case", "pair"]);
  assert.doesNotMatch(link, /reversed|removed|answer|score|progress|note|level|neither|#/i);
  d.querySelector("#ex-copy").click(); await new Promise((r) => setTimeout(r, 5));
  assert.equal(p.win._clipboard, link);
  p.win.dispatchEvent(new Ev("beforeprint")); assert.equal(d.querySelector("#ex-notes").open, true); assert.equal(visible(), 3);
  d.querySelector("#ex-print").click(); assert.equal(p.win._printed, 1);
  assert.deepEqual(p.errors, []);
  // the learner link opens the same pair as a student lesson, with no label, note or answer
  const L = lessonPage({ search: u.search });
  assert.equal(L.d.querySelector("#lesson-label").textContent, "");
  assert.ok(!L.everything().includes("Hidden change reversed"));
  assert.match(L.d.querySelector(".px-sr").textContent, /identical/);
  assert.deepEqual(L.errors, []);
});

test("reduced motion: a view change jumps straight to the new angle; with motion allowed it animates", () => {
  const still = lessonPage({ reducedMotion: true });
  still.pick("Which", "cant"); still.pick("How sure", "guess"); still.primary().click(); still.flush();
  const draws0 = still.d._draws;
  still.d.querySelectorAll("#lesson-viewctl button").find((b) => b.getAttribute("data-view") === "60").click();
  assert.match(still.d.querySelector(".px-sr").textContent, /^View 60 degrees/, "no tween needed");
  assert.ok(still.d._draws - draws0 <= 2);
  const moving = lessonPage({ reducedMotion: false });
  moving.pick("Which", "cant"); moving.pick("How sure", "guess"); moving.primary().click(); moving.flush();
  const m0 = moving.d._draws;
  moving.d.querySelectorAll("#lesson-viewctl button").find((b) => b.getAttribute("data-view") === "60").click(); moving.flush(200);
  assert.ok(moving.d._draws - m0 > 2, "animated frames");
  assert.match(moving.d.querySelector(".px-sr").textContent, /^View 60 degrees/);
  // the tween never swings outside the range it travels (found in the browser walk: it dipped to -45 on the way to 90)
  const seen = [];
  const stage = moving.d.querySelector("#lesson-stage .px-kind");
  const before = moving.d._draws;
  moving.d.querySelectorAll("#lesson-viewctl button").find((b) => b.getAttribute("data-view") === "90").click();
  for (let i = 0; i < 60; i++) { moving.flush(1); seen.push(+stage.textContent.match(/(-?\d+)°/)[1]); }
  assert.ok(moving.d._draws > before);
  assert.ok(seen.every((v) => v >= 60 && v <= 90), "view stays between 60° and 90°: " + seen.join(","));
});
