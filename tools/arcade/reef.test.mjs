// node --test tools/arcade/reef.test.mjs : Comet Reef's rules, controls and page.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as R from "../../games/comet-reef/rules.js";
import { openPage } from "./page.mjs";

const idle = { move: 0, fire: false };
// a quiet field: the group far off, nothing firing, no comet
const quiet = (wave = 1) => { const s = R.newGame(3, { wave }); while (s.phase !== "play") R.step(s, idle); Object.assign(s, { cz: -30, drift: 0, fireIn: 1e9, diveIn: 1e9, cometIn: 1e9, bolts: [], shots: [] }); return s; };
const run = (s, n, act = idle) => { const seen = []; for (let i = 0; i < n; i++) seen.push(...R.step(s, act)); return seen; };
const foe = (s, kind, x, z) => { s.foes = [{ id: 999, i: 0, kind, hp: R.KINDS[kind].hits, x, z, ox: x, oz: z, mode: "back", hurt: 0, t: 0 }]; return s.foes[0]; };

test("waves: gentler opening, then faster to a limit, five patterns in turn", () => {
  assert.deepEqual([1, 2, 9, 30].map((n) => R.waveSpec(n).count), [10, 12, 30, 30]);
  assert.ok(R.waveSpec(5).boltSpeed > R.waveSpec(1).boltSpeed); assert.equal(R.waveSpec(60).boltSpeed, 8.5); assert.equal(R.waveSpec(60).fireEvery, 0.5); assert.equal(R.waveSpec(60).diveEvery, 2.4);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(R.sectorOf), ["wheel", "ribbon", "fan", "spiral", "gate", "wheel"]);
  for (let w = 1; w <= 10; w++) { const kinds = new Set(R.newGame(1, { wave: w }).foes.map((f) => f.kind)); assert.ok(kinds.has("ray") && kinds.has("thorn"), `wave ${w}`); assert.equal(kinds.has("bell"), w >= 3, `wave ${w}`); }
});

test("patterns stay on the field, keep creatures apart, and are not rows that march sideways and drop", () => {
  for (const sector of R.SECTORS) for (const n of [14, 22, 30]) for (const H of [4.2, 6]) for (let t = 0; t < 40; t += 0.9) {
    const at = Array.from({ length: n }, (_, i) => R.slot(sector, i, n, t, H)); let close = 0;
    for (const [x, z] of at) { assert.ok(Math.abs(x) <= H * 1.02, `${sector} x ${x}`); assert.ok(Math.abs(z) < 5.2, `${sector} z ${z}`); }
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) if (Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1]) < 0.25) close++; assert.ok(close <= n * 0.3, `${sector}: ${close} overlaps`);
  }
  const s = R.newGame(2); run(s, 600); const z = s.cz; run(s, 60); assert.ok(s.cz - z > 0.1 && s.cz - z < 0.3, "the group drifts closer without steps");
});

test("creatures take 1, 2 and 3 hits for 50, 100 and 200 points, and a diving bell is worth double", () => {
  for (const [kind, hits, points] of [["ray", 1, 50], ["thorn", 2, 100], ["bell", 3, 200]]) {
    const s = quiet(); s.reefs = []; s.cz = -9; foe(s, kind, 0, -9).mode = "group"; R.step(s, idle); let shots = 0;
    while (s.foes.length && shots < 9) { const f = s.foes[0]; s.shots = [{ x: f.x, z: f.z + 0.3, ox: 0, oz: 0, vx: 0, vz: -17 }]; R.step(s, idle); shots++; }
    assert.equal(shots, hits, kind); assert.equal(s.score, points + 100, `${kind}, with the wave bonus`);
  }
  const s = quiet(); s.reefs = []; const f = foe(s, "bell", 0, -8); f.mode = "dive"; f.dive = 0; f.hp = 1; s.shots = [{ x: 0, z: -7.7, ox: 0, oz: -7.7, vx: 0, vz: -17 }]; assert.equal(R.step(s, idle).find((e) => e.t === "down").points, 400);
});

test("ice: a hit from either side takes one chunk, the gap lets shots through, and a quarter grows back", () => {
  const s = quiet(), count = () => s.reefs.reduce((n, r) => n + r.chunks.filter(Boolean).length, 0); assert.equal(count(), 72); s.x = R.chunkAt(s, s.reefs[1], 2)[0];
  s.shots = [{ x: s.x, z: -1, ox: 0, oz: 0, vx: 0, vz: -17 }]; run(s, 30); assert.equal(count(), 71); assert.equal(s.shots.length, 0);
  s.bolts = [{ x: s.x, z: -8, ox: 0, oz: 0, vx: 0, vz: 6 }]; run(s, 90); assert.equal(count(), 70); assert.equal(s.shield, true, "the ice took it");
  s.reefs[1].chunks.fill(false); s.shots = [{ x: 0, z: -1, ox: 0, oz: 0, vx: 0, vz: -17 }]; run(s, 20); assert.equal(s.shots.length, 1, "through the gap");
  s.foes = []; const e = R.step(s, idle); assert.ok(e.some((x) => x.t === "clear")); assert.equal(s.reefs[1].chunks.filter(Boolean).length, 6);
});

test("the shield takes one hit, then lives go one at a time; three gone, or the group at the rail, ends the game", () => {
  const s = quiet(), strike = () => { s.safe = 0; s.bolts = [{ x: s.x, z: -0.3, ox: 0, oz: 0, vx: 0, vz: 6 }]; return run(s, 12); };
  strike(); assert.deepEqual([s.shield, s.lives], [false, 3]); s.bolts = [{ x: s.x, z: -0.3, ox: 0, oz: 0, vx: 0, vz: 6 }]; run(s, 6); assert.equal(s.lives, 3, "a moment of safety after a hit");
  strike(); strike(); assert.equal(s.lives, 1); const end = strike().find((e) => e.t === "over"); assert.equal(end.why, "lives"); assert.equal(s.phase, "over");
  const t = quiet(); t.cz = -4; t.drift = 2; const e = run(t, 400).find((x) => x.t === "over"); assert.equal(e?.why, "landed");
  const u = quiet(); u.shield = false; u.foes = []; run(u, 1); assert.equal(u.shield, true, "clearing a wave restores the shield");
});

test("the mail comet: first after 14 seconds, 500 points, and it drops rapid fire then spread shot for 8 seconds", () => {
  const s = quiet(); s.cometIn = 0.01; run(s, 2); assert.ok(s.comet); const hit = () => { s.comet = { dir: 1, x: 0, ox: 0, z: -15.5, oz: -15.5 }; s.shots = [{ x: 0, z: -15.2, ox: 0, oz: 0, vx: 0, vz: -17 }]; return R.step(s, idle).find((e) => e.t === "mail"); };
  assert.equal(hit().kind, "rapid"); assert.equal(s.score, 500); s.drops = [{ kind: "rapid", x: s.x, z: 0, ox: 0, oz: 0 }]; run(s, 1); assert.equal(s.power, "rapid");
  s.shots = []; s.cool = 0; const fast = run(s, 60, { move: 0, fire: true }).filter((e) => e.t === "shot").length; run(s, 60 * 7.2); assert.equal(s.power, null); s.cool = 0; const slow = run(s, 60, { move: 0, fire: true }).filter((e) => e.t === "shot").length; assert.ok(fast >= 7 && slow <= 4, `${fast} and ${slow} a second`);
  assert.equal(hit().kind, "spread"); s.drops = [{ kind: "spread", x: s.x, z: 0, ox: 0, oz: 0 }]; run(s, 1); s.shots = []; s.cool = 0; run(s, 1, { move: 0, fire: true }); assert.equal(s.shots.length, 3);
});

test("1,000 played games end properly: no stuck wave, no invalid number, everything stays on the field", () => {
  let landed = 0, over = 0;
  for (let seed = 1; seed <= 1000; seed++) {
    const s = R.newGame(seed, { aspect: seed % 2 ? 0.62 : 1.9, wave: 1 + (seed % 12) }), start = s.wave; let i = 0;
    for (; s.phase !== "over" && s.wave < start + 1; i++) { assert.ok(i < 170 * 60, `seed ${seed} is stuck`); const act = i % 3 ? idle : R.demo(s, null, (seed % 5) / 4); for (const e of R.step(s, act)) if (e.t === "over") { over++; if (e.why === "landed") landed++; }
      if (i % 40 === 0) { assert.ok(Math.abs(s.x) <= s.H && s.shots.length <= 40 && s.bolts.length <= 24); assert.ok([s.score, s.x, s.cz, ...s.foes.flatMap((f) => [f.x, f.z])].every(Number.isFinite), `seed ${seed}`); } }
  }
  assert.ok(over > 100);
});

test("the same seed plays the same game; turning a phone keeps the craft on the field", () => {
  const play = () => { const s = R.newGame(9); for (let i = 0; i < 2500; i++) { R.step(s, R.demo(s)); if (i === 900) R.setView(s, 0.6); } return [s.score, s.wave, s.fired, s.lives]; }; assert.deepEqual(play(), play());
  const s = R.newGame(1); s.x = 5.9; R.setView(s, 0.6); assert.ok(Math.abs(s.x) <= s.H);
});

test("page: keys and thumb buttons move and fire together; pausing lets go of everything", async () => {
  const p = await openPage("comet-reef", { touch: true });
  try {
    await p.press("play"); await p.run(2.5); assert.equal(p.heard.length,0,"first visit is muted"); p.key("m"); let n = p.heard.length; p.key(" "); await p.run(1); assert.ok(p.heard.length >= n + 3, "holding Space keeps firing"); p.up(" ");
    const pad = (name, type, id) => { const b = p.doc.querySelector(`[data-hold="${name}"]`); const e = { type, bubbles: true, target: b, pointerId: id, preventDefault() {} }; b.dispatchEvent(e); };
    pad("left", "pointerdown", 1); pad("fire", "pointerdown", 2); n = p.heard.length; await p.run(1); assert.ok(p.heard.length >= n + 3); assert.ok(p.doc.querySelector('[data-hold="left"]').classList.contains("down"));
    p.key("p"); assert.ok(p.open("p-pause")); assert.ok(!p.doc.querySelector('[data-hold="left"]').classList.contains("down")); p.key("p"); n = p.heard.length; await p.run(0.5); assert.ok(p.heard.length <= n + 2, "nothing is still held");
  } finally { p.close(); }
});

test("page: starts, shows lives and shield, ends, and keeps no score without the tick", async () => {
  const store = {}, p = await openPage("comet-reef", { store });
  try {
    await p.press("play"); await p.run(1); assert.equal(p.text("h-lives"), "Lives 3"); assert.equal(p.text("h-shield"), "Shield up"); assert.equal(p.$("power").hidden, true);
    for (let i = 0; i < 40 && !p.open("p-end"); i++) await p.run(5, 30); assert.ok(p.open("p-end")); assert.ok(["Game over", "New best score"].includes(p.text("end-title"))); assert.equal(p.text("end-wave"), "1"); assert.deepEqual(store, {});
  } finally { p.close(); }
});
