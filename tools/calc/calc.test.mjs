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
  assert.ok(types.length > 0 && types.every((t) => ["checkbox", "radio", "range"].includes(t)), types.join());
  // sliders are whole degrees only
  for (const m of page.matchAll(/<input type="range"[^>]*>/g)) assert.match(m[0], /step="1"/);
  assert.ok(!/<textarea|<select/.test(page));
  const js = readFileSync(join(ROOT, "calc/calc.js"), "utf8") + readFileSync(join(ROOT, "calc/rules.js"), "utf8");
  assert.ok(!/localStorage|sessionStorage|indexedDB|fetch\(|XMLHttpRequest|sendBeacon/.test(js));
  assert.ok(!/\/fellowship|href="\/viva/.test(page));
  assert.ok(!/\b(KKH|SingHealth|Duke-NUS|NUS|NUH|YLLSoM|NTU|Panopto|Elentra)\b/.test(page + js));
});

test("Southwick: boundaries at 30 and 50 degrees", () => {
  const g = (affected, reference) => C.southwick({ affected, reference }).grade;
  assert.equal(g(39, 10), "mild"); // 29
  assert.equal(g(40, 10), "moderate"); // 30
  assert.equal(g(60, 10), "moderate"); // 50
  assert.equal(g(61, 10), "severe"); // 51
  assert.equal(g(10, 10), "mild"); // 0
  assert.equal(g(5, 10), null); // below the reference
});

test("Southwick: bilateral uses the 12 degree control and ignores the reference slider", () => {
  const r = C.southwick({ affected: 42, reference: 30, bilateral: true });
  assert.equal(r.reference, 12); assert.equal(r.difference, 30); assert.equal(r.grade, "moderate");
});

test("Southwick: whole degrees from 0 to 90 only", () => {
  for (const bad of [-1, 91, 40.5, "40", null, undefined]) assert.equal(C.southwick({ affected: bad, reference: 10 }).valid, false, String(bad));
  assert.equal(C.southwick({ affected: 90, reference: 0 }).grade, "severe");
});

test("Loder: stable, unstable or not yet chosen", () => {
  assert.equal(C.loder({ canBearWeight: true }).stability, "stable");
  assert.equal(C.loder({ canBearWeight: false }).stability, "unstable");
  assert.match(C.loder({ canBearWeight: false }).osteonecrosis, /14 of 30/);
  assert.equal(C.loder({}).stability, null);
  assert.equal(C.loder({ canBearWeight: "yes" }).stability, null);
});

test("Pirani: totals from 0 to 6 in halves, with the two sub-scores", () => {
  const all = (v) => Object.fromEntries([...C.PIRANI_HINDFOOT, ...C.PIRANI_MIDFOOT].map((k) => [k, v]));
  assert.deepEqual(C.pirani(all("0")), { complete: true, hindfoot: 0, midfoot: 0, total: 0 });
  assert.deepEqual(C.pirani(all("1")), { complete: true, hindfoot: 3, midfoot: 3, total: 6 });
  assert.equal(C.pirani(all("0.5")).total, 3);
  const mixed = { ...all("0.5"), posteriorCrease: "1", medialCrease: "0" };
  assert.deepEqual(C.pirani(mixed), { complete: true, hindfoot: 2, midfoot: 1, total: 3 });
  assert.equal(C.pirani({ ...all("1"), talarHead: undefined }).complete, false);
  assert.equal(C.pirani({ ...all("1"), talarHead: "2" }).complete, false);
});

test("Paley: whole-year multipliers as copied from Mills and Nelson 2016, Table 1", () => {
  assert.equal(C.PALEY_MULTIPLIER.boys.length, 18); // 0 to 17
  assert.equal(C.PALEY_MULTIPLIER.girls.length, 15); // 0 to 14
  assert.equal(C.PALEY_MULTIPLIER.boys[0], 5.08); assert.equal(C.PALEY_MULTIPLIER.girls[0], 4.63);
  assert.equal(C.PALEY_MULTIPLIER.boys[8], 1.47); assert.equal(C.PALEY_MULTIPLIER.girls[8], 1.33);
  assert.equal(C.PALEY_MULTIPLIER.boys[17], 1.00); assert.equal(C.PALEY_MULTIPLIER.girls[14], 1.00);
  for (const k of ["boys", "girls"]) { // multipliers never rise with age and never fall below 1
    const t = C.PALEY_MULTIPLIER[k];
    t.forEach((m, i) => { assert.ok(m >= 1); if (i) assert.ok(m <= t[i - 1], `${k} ${i}`); });
  }
});

test("Paley: congenital prediction and its edges", () => {
  assert.deepEqual(C.paleyCongenital({ sex: "girls", age: 8, lldMm: 20 }), { valid: true, multiplier: 1.33, predictedMm: 27 });
  assert.equal(C.paleyCongenital({ sex: "boys", age: 0, lldMm: 10 }).predictedMm, 51);
  assert.equal(C.paleyCongenital({ sex: "boys", age: 17, lldMm: 30 }).predictedMm, 30);
  assert.equal(C.paleyCongenital({ sex: "girls", age: 15, lldMm: 30 }).multiplier, null);
  assert.equal(C.paleyCongenital({ sex: "boys", age: 5, lldMm: 0 }).predictedMm, 0);
  for (const bad of [{ sex: "x", age: 5, lldMm: 10 }, { sex: "boys", age: 18, lldMm: 10 }, { sex: "boys", age: 5.5, lldMm: 10 }, { sex: "boys", age: 5, lldMm: 201 }, { sex: "boys", age: -1, lldMm: 10 }])
    assert.equal(C.paleyCongenital(bad).valid, false, JSON.stringify(bad));
});

test("Paley: the page says the values are unverified", () => {
  assert.match(page, /Unverified values\./);
});
