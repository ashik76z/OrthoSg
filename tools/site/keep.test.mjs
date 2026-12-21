// keep.js: "Keep my progress on this device" is opt-in, stores nothing until switched on, and forgets everything when switched off.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SRC = readFileSync(new URL("../../keep.js", import.meta.url), "utf8");
const fakeStorage = () => { const m = new Map(); return { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null,
  getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m }; };
const load = () => { const L = fakeStorage(), win = { localStorage: L }; win.window = win; vm.createContext(win); vm.runInContext(SRC, win); return { K: win.OSGKeep, L }; };

test("off by default: nothing is written or read back", () => {
  const { K, L } = load();
  assert.equal(K.on(), false);
  K.save("drills-tally", { klein: { attempts: 1 } });
  assert.equal(L._m.size, 0);
  assert.equal(K.load("drills-tally"), null);
});

test("on: progress is kept under orthosg-kept- keys; off: all kept progress is forgotten, other keys untouched", () => {
  const { K, L } = load();
  K.set(true);
  K.save("calc-kocher", { done: 3, right: 2 });
  assert.equal(JSON.stringify(K.load("calc-kocher")), JSON.stringify({ done: 3, right: 2 }));
  L.setItem("orthosg-visit-played", "4"); L.setItem("orthosg-best-cast-patrol", "12"); L.setItem("osg-viva-marks", "x");
  K.set(false);
  assert.equal(K.on(), false);
  assert.deepEqual([...L._m.keys()].sort(), ["orthosg-best-cast-patrol", "osg-viva-marks"]);
});

test("no network and no page markup injection", () => {
  assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|innerHTML|document\.cookie|sessionStorage/.test(SRC));
});
