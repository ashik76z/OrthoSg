// node --test tools/calc/calc.test.mjs : boundary tests for the /tools teaching calculators
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const C = createRequire(import.meta.url)(join(ROOT, "calc/rules.js"));
const page = readFileSync(join(ROOT, "calc/index.html"), "utf8");
const T = true, F = false;

test("Kocher: every count from 0 to 4 maps to the 1999 figure", () => {
  const combos = [[F, F, F, F], [T, F, F, F], [T, T, F, F], [T, T, T, F], [T, T, T, T]];
  const want = ["less than 0.2%", "3.0%", "40.0%", "93.1%", "99.6%"];
  combos.forEach(([fever, nonWeightBearing, esr40, wbc12], n) => {
    const r = C.kocher({ fever, nonWeightBearing, esr40, wbc12 });
    assert.equal(r.count, n); assert.equal(r.probability, want[n]);
  });
  // order of predictors does not matter
  assert.equal(C.kocher({ wbc12: T }).probability, "3.0%");
  assert.equal(C.kocher({ esr40: T, wbc12: T }).probability, "40.0%");
});

test("Kocher: only strict true counts, so missing or odd values never add a predictor", () => {
  assert.equal(C.kocher({ fever: "yes", esr40: 1, wbc12: null }).count, 0);
  assert.equal(C.kocher({}).count, 0);
});

test("Caird: figures only for three, four and five factors", () => {
  assert.equal(C.kocher({ fever: T, esr40: T, crp20: F }).cairdProbability, null);
  assert.equal(C.kocher({ fever: T, esr40: T, crp20: T }).cairdProbability, "83%");
  assert.equal(C.kocher({ fever: T, nonWeightBearing: T, esr40: T, crp20: T }).cairdProbability, "93%");
  assert.equal(C.kocher({ fever: T, nonWeightBearing: T, esr40: T, wbc12: T, crp20: T }).cairdProbability, "98%");
  assert.equal(C.kocher({ fever: T }).cairdCount, undefined);
});

test("Ottawa ankle: zone pain is needed, then any one finding", () => {
  assert.deepEqual(C.ottawaAnkle({}), { ankleSeries: F, footSeries: F });
  assert.equal(C.ottawaAnkle({ lateralMalleolus: T }).ankleSeries, F); // tenderness without malleolar pain
  assert.equal(C.ottawaAnkle({ malleolarPain: T }).ankleSeries, F); // pain alone
  for (const k of ["lateralMalleolus", "medialMalleolus", "unableToBearWeight"]) assert.equal(C.ottawaAnkle({ malleolarPain: T, [k]: T }).ankleSeries, T, k);
  for (const k of ["fifthMetatarsalBase", "navicular", "unableToBearWeight"]) assert.equal(C.ottawaAnkle({ midfootPain: T, [k]: T }).footSeries, T, k);
  // midfoot tenderness never triggers an ankle series, and malleolar tenderness never a foot series
  assert.equal(C.ottawaAnkle({ malleolarPain: T, navicular: T, fifthMetatarsalBase: T }).ankleSeries, F);
  assert.equal(C.ottawaAnkle({ midfootPain: T, lateralMalleolus: T, medialMalleolus: T }).footSeries, F);
});

test("Ottawa knee: negative with none, positive with each single finding", () => {
  assert.equal(C.ottawaKnee({}).radiography, F);
  for (const k of ["age55", "fibularHead", "isolatedPatella", "cannotFlex90", "unableToBearWeight"]) {
    const r = C.ottawaKnee({ [k]: T });
    assert.equal(r.radiography, T, k); assert.equal(r.found.length, 1);
  }
  assert.equal(C.ottawaKnee({ age55: T, fibularHead: T, isolatedPatella: T, cannotFlex90: T, unableToBearWeight: T }).found.length, 5);
});

test("MESS: incomplete input gives no score", () => {
  assert.deepEqual(C.mess({}), { complete: false, score: null });
  assert.equal(C.mess({ energy: "low", ischaemia: "perfused", shock: "sbpAbove90" }).complete, false);
  assert.equal(C.mess({ energy: "extreme", ischaemia: "perfused", shock: "sbpAbove90", age: "under30" }).complete, false);
});

test("MESS: minimum 2, maximum 11, threshold flips between 6 and 7", () => {
  assert.equal(C.mess({ energy: "low", ischaemia: "perfused", shock: "sbpAbove90", age: "under30" }).score, 2);
  assert.equal(C.mess({ energy: "veryHigh", ischaemia: "coolParalysedInsensate", shock: "persistent", age: "over50" }).score, 11);
  const six = C.mess({ energy: "high", ischaemia: "pulseAbsent", shock: "transient", age: "under30" });
  const seven = C.mess({ energy: "high", ischaemia: "pulseAbsent", shock: "transient", age: "from30to50" });
  assert.equal(six.score, 6); assert.equal(six.atOrAboveJohansenThreshold, F);
  assert.equal(seven.score, 7); assert.equal(seven.atOrAboveJohansenThreshold, T);
});

test("every source cited on the page exists, with a PMID", () => {
  const keys = [...page.matchAll(/data-src="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
  assert.ok(keys.length >= 15);
  for (const k of keys) { assert.ok(C.SOURCES[k], k); assert.match(C.SOURCES[k].pmid, /^\d+$/); }
});

test("page: exact banner, noindex, no free text, no storage, no unlisted links, no institutional names", () => {
  assert.ok(page.includes("Educational simulation tool only. Not for clinical diagnosis or patient care. Do not enter identifiable patient data."));
  assert.match(page, /<meta name="robots" content="noindex">/);
  const types = [...page.matchAll(/<input type="([a-z]+)"/g)].map((m) => m[1]);
  assert.ok(types.length > 0 && types.every((t) => t === "checkbox" || t === "radio"), types.join());
  assert.ok(!/<textarea|<select/.test(page));
  const js = readFileSync(join(ROOT, "calc/calc.js"), "utf8") + readFileSync(join(ROOT, "calc/rules.js"), "utf8");
  assert.ok(!/localStorage|sessionStorage|indexedDB|fetch\(|XMLHttpRequest|sendBeacon/.test(js));
  assert.ok(!/\/fellowship|href="\/viva/.test(page));
  assert.ok(!/\b(KKH|SingHealth|Duke-NUS|NUS|NUH|YLLSoM|NTU|Panopto|Elentra)\b/.test(page + js));
});
