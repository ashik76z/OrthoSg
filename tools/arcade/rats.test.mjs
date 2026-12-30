// node --test tools/arcade/rats.test.mjs : Rat Sharpshooting's rules, controls and page.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as R from "../../games/rat-sharpshooting/rules.js";
import { openPage } from "./page.mjs";

const still = { x: 0, y: 0, fire: false }, aimAt = (s, r) => { const d = -R.SHELVES[r.shelf].z; return { x: r.x / (s.lens.h * d), y: (s.shelf[r.shelf] + 0.24 - R.EYE) / (s.lens.v * d), fire: true, help: 0 }; };
const playing = (opts) => { const s = R.newGame(3, opts); while (s.phase !== "play") R.step(s, still); return s; };
// a stage with one rat in the open and nothing in front
const lone = (kind = "standard") => { const s = playing(); s.covers = []; s.rats = [{ id: 1, kind, shelf: 1, dir: 1, x: 0, ox: 0, speed: 0, wait: 99, stops: [], age: 0 }]; s.spawnIn = 99; s.bonusDone = true; s.cool = 0; return s; };

test("waves: 30 seconds, 8 hits then 2 more each wave, more and faster rats up to a limit", () => {
  assert.equal(R.WAVE_TIME, 30); assert.deepEqual([1, 2, 3, 10, 11, 12].map((n) => R.waveSpec(n).need), [8, 10, 12, 26, 27, 28]);
  assert.deepEqual([1, 2, 3, 9, 30].map((n) => R.waveSpec(n).view), [2, 2, 3, 6, 6]);
  assert.equal(R.waveSpec(1).speed, 1.2); assert.equal(R.waveSpec(40).speed, 2.4); assert.equal(R.waveSpec(1).fast, 0.1); assert.equal(R.waveSpec(40).fast, 0.4);
});

test("scoring: 100, 200 and 500 points, times 1 to 4 for hits in a row; a miss resets the run", () => {
  for (const [kind, points] of Object.entries({ standard: 100, fast: 200, bonus: 500 })) { const s = lone(kind); R.step(s, aimAt(s, s.rats[0])); assert.equal(s.score, points, kind); assert.equal(s.rats.length, 0); }
  assert.deepEqual([1, 3, 4, 7, 8, 13, 14, 50].map(R.multiplier), [1, 1, 2, 2, 3, 3, 4, 4]);
  const s = lone(); s.run = 7; const seen = R.step(s, aimAt(s, s.rats[0])); assert.equal(s.score, 300); assert.equal(seen.find((e) => e.t === "hit").by, 3);
  s.cool = 0; R.step(s, { x: 0.9, y: 0.95, fire: true, help: 0 }); assert.equal(s.run, 0); assert.equal(s.shots, 2);
});

test("one cork every quarter of a second; cover stops a cork, and a rat behind it is safe", () => {
  const s = lone(); for (let i = 0; i < 14; i++) R.step(s, { x: 0.9, y: 0.95, fire: true }); assert.equal(s.shots, 1); for (let i = 0; i < 3; i++) R.step(s, { x: 0.9, y: 0.95, fire: true }); assert.equal(s.shots, 2);
  const t = lone(); t.covers = [{ shelf: 1, at: 0, kind: "crate" }]; R.setView(t, 1.6); assert.equal(R.trace(t, aimAt(t, t.rats[0]).x, aimAt(t, t.rats[0]).y).kind, "cover");
  t.rats[0].x = 1; assert.equal(R.trace(t, aimAt(t, t.rats[0]).x, aimAt(t, t.rats[0]).y).kind, "rat");
});

test("clearing a wave pays 10 a spare second and 10 a point of accuracy; running out of time ends the game", () => {
  const s = lone(); s.waveHits = s.need - 1; s.waveShots = s.need - 1; s.time = 12.4; const e = R.step(s, aimAt(s, s.rats[0])).find((x) => x.t === "clear");
  assert.deepEqual([e.accuracy, e.spare, e.bonus], [100, 12, 1120]); assert.equal(s.score, 100 + 1120);
  const wait = []; while (s.phase !== "play") wait.push(...R.step(s, still)); assert.equal(s.wave, 2); assert.equal(s.waveHits, 0); assert.ok(wait.some((x) => x.t === "wave" && x.need === 10));
  const t = playing(); let over = null; for (let i = 0; i < 31 * 60 && !over; i++) over = R.step(t, still).find((x) => x.t === "over"); assert.ok(over); const score = t.score; for (let i = 0; i < 99; i++) R.step(t, { ...still, fire: true }); assert.equal(t.score, score);
});

test("all three rats appear: grey and copper within the first waves, one brass on the top shelf each wave", () => {
  const kinds = new Set(); let brass = 0;
  for (let seed = 1; seed <= 12; seed++) { const s = R.newGame(seed); for (let i = 0; i < 32 * 60; i++) for (const e of R.step(s, still)) if (e.t === "bonus") { brass++; assert.equal(s.rats.at(-1).shelf, 2); } else if (e.t === "go") kinds.add("go"); }
  assert.equal(brass, 12);
  for (let seed = 1; seed <= 12; seed++) { const s = R.newGame(seed); for (let i = 0; i < 1200; i++) { R.step(s, still); for (const r of s.rats) kinds.add(r.kind); } } assert.deepEqual([...kinds].sort(), ["bonus", "fast", "go", "standard"]);
});

test("1,000 played games end properly: no stuck wave, no invalid number, never more rats than the wave allows", () => {
  let steps = 0;
  for (let seed = 1; seed <= 1000; seed++) {
    const s = R.newGame(seed, { aspect: seed % 2 ? 0.62 : 1.9, wave: 1 + (seed % R.LAST_WAVE) }); let aim = still, i = 0; const start = s.wave;
    for (; s.phase !== "over" && s.wave < start + 2; i++) { assert.ok(i < 80 * 60, `seed ${seed} is stuck`); aim = R.demo(s, aim, 0.1 * (seed % 7)); if (seed % 3 === 0 && i % 40) aim.fire = false; R.step(s, aim); if (i % 30 === 0) { assert.ok(s.rats.filter((r) => r.kind !== "bonus").length <= s.view); assert.ok([s.score, s.time, ...s.rats.flatMap((r) => [r.x, r.speed])].every(Number.isFinite), `seed ${seed}`); } }
    steps += i;
  }
  assert.ok(steps > 100000);
});

test("the tenth wave finishes the run exactly once; fast and bonus waves have distinct modifiers", () => {
  assert.equal(R.LAST_WAVE, 10); assert.equal(R.newGame(1, { wave: 999 }).wave, 10); assert.ok(R.waveSpec(4).fast > R.waveSpec(5).fast);
  assert.equal(R.waveSpec(5).theme, "Bonus crossing");
  const s = lone(); s.wave = R.LAST_WAVE; s.waveHits = s.need - 1; s.waveShots = s.need - 1;
  assert.ok(R.step(s, aimAt(s, s.rats[0])).some(e => e.t === "clear"));
  let events = []; for (let i = 0; i < 180; i++) events.push(...R.step(s, still));
  assert.equal(s.phase, "over"); assert.equal(s.wave, R.LAST_WAVE);
  assert.equal(events.filter(e => e.t === "over" && e.won).length, 1);
});

test("the same seed plays the same game, and turning a phone keeps it going", () => {
  const play = () => { const s = R.newGame(9); let aim = still; for (let i = 0; i < 4000; i++) { aim = R.demo(s, aim); R.step(s, aim); if (i === 900) R.setView(s, 0.6); } return [s.score, s.wave, s.shots]; };
  assert.deepEqual(play(), play()); assert.ok(play()[0] > 0);
});

test("page: Play starts it, P pauses it, time stands still, Restart asks once, and quitting is always offered", async () => {
  const p = await openPage("rat-sharpshooting");
  try {
    assert.ok(p.open("p-start")); assert.equal(p.sounds(), 0, "no sound before Play"); await p.press("play"); assert.ok(p.open("hud")); assert.ok(!p.open("p-start")); assert.equal(p.sounds(), 1);
    await p.run(5); const time = p.text("h-time"); assert.notEqual(time, "30 s"); p.key("p"); assert.ok(p.open("p-pause")); assert.equal(p.moving(), false); await p.run(5); assert.equal(p.text("h-time"), time);
    p.key("Escape"); assert.ok(!p.open("p-pause")); await p.run(2); assert.notEqual(p.text("h-time"), time);
    await p.press("pause"); await p.press("restart"); assert.match(p.doc.querySelector('[data-do="restart"]').textContent, /lose this score/); assert.ok(p.open("p-pause")); await p.press("restart"); await p.run(0.1); assert.equal(p.text("h-time"), "30 s"); assert.equal(p.text("h-score"), "0");
    p.doc.hidden = true; p.doc.dispatchEvent({ type: "visibilitychange" }); assert.ok(p.open("p-pause"), "hiding the page pauses");
  } finally { p.close(); }
});

test("page: mouse, touch and keyboard all aim and shoot; the site search stays shut; mute is silent", async () => {
  const p = await openPage("rat-sharpshooting", { touch: true });
  try {
    await p.press("play"); await p.run(2); assert.equal(p.heard.length,0,"first visit is muted"); p.key("m"); const x = () => parseFloat(p.$("sight").style.left), y = () => parseFloat(p.$("sight").style.top), shots = () => p.heard.length;
    p.point("pointermove", 300, 140); await p.run(0.05); assert.ok(Math.abs(x() - 80) < 0.1 && Math.abs(y() - 25) < 0.1);
    let n = shots(); p.point("pointerdown", 300, 140); await p.run(0.05); assert.ok(shots() > n, "click shoots"); await p.run(0.4);
    const t = { pointerType: "touch", pointerId: 5 }; p.point("pointerdown", 100, 280, t); p.point("pointermove", 150, 280, t); await p.run(0.05); assert.ok(Math.abs(x() - 40) < 0.1); assert.ok(y() < 40, "the sight sits above the finger");
    n = shots(); await p.run(0.05); assert.equal(shots(), n); p.point("pointerup", 150, 280, t); await p.run(0.05); assert.ok(shots() > n, "lifting shoots"); await p.run(0.4);
    n = shots(); p.point("pointerdown", 40, 100, t); p.point("pointerup", 40, 100, t); await p.run(0.05); assert.ok(Math.abs(x() - 40 / 3.75) < 0.1); assert.ok(shots() > n, "a tap shoots where it lands"); await p.run(0.4);
    const was = x(); p.key("ArrowRight"); await p.run(0.4); p.up("ArrowRight"); assert.ok(x() > was); n = shots(); p.key(" "); await p.run(0.05); assert.ok(shots() > n, "Space shoots");
    const slash = p.key("/"); assert.ok(slash._halt && slash.defaultPrevented); assert.ok(p.key("k", { ctrlKey: true })._halt);
    await p.run(0.4); p.key("m"); n = shots(); p.key(" "); await p.run(0.5); assert.equal(shots(), n, "muted");
  } finally { p.close(); }
});

test("page: the best score is stored only after the tick, as one entry, and unticking deletes it", async () => {
  const store = { other: "kept" }, p = await openPage("rat-sharpshooting", { store });
  try {
    await p.press("play"); p.point("pointermove", 187, 300); for (let i = 0; i < 34 * 2; i++) { p.point("pointerdown", 40 + (i * 37) % 300, 230 + (i * 53) % 220); await p.run(0.5); if (p.open("p-end")) break; }
    if (!p.open("p-end")) for (let i = 0; i < 40 && !p.open("p-end"); i++) await p.run(5);
    assert.ok(p.open("p-end")); assert.deepEqual(Object.keys(store), ["other"]); assert.equal(p.$("save").checked, false); assert.equal(p.text("end-title"), "Game over");
    p.$("save").click(); assert.deepEqual(Object.keys(store).sort(), ["orthosg-games", "other"]); assert.deepEqual(Object.keys(JSON.parse(store["orthosg-games"])), Number(p.text("end-score").replace(/,/g, "")) ? ["rat-sharpshooting"] : []);
    p.$("save").click(); assert.deepEqual(Object.keys(store), ["other"]); await p.press("again"); assert.ok(p.open("hud"));
  } finally { p.close(); }
});

test("page: the self-check is hidden on the live site, runs for a minute by itself and reports", async () => {
  const p = await openPage("rat-sharpshooting"); try { assert.equal(p.doc.querySelector('[data-do="check"]').hidden, true); } finally { p.close(); }
  const q = await openPage("rat-sharpshooting", { hash: "#check" });
  try { assert.equal(q.doc.querySelector('[data-do="check"]').hidden, false); assert.ok(q.open("p-none"), "no 3D here, so the page says so"); assert.match(q.text("p-none"), /needs 3D graphics/); } finally { q.close(); }
  const { report } = await import("../../games/kit/selfcheck.js"), good = report(Array(3600).fill(1 / 60), [], false), bad = report([...Array(900).fill(1 / 30), 0.3], [], true);
  assert.ok(good.pass); assert.ok(!bad.pass); assert.equal(bad.rows[2][1], "300 ms");
});
