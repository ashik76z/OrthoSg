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

test("every source cited on the page exists, with a PMID or, where the PMID is not confirmed, a DOI", () => {
  const keys = [...page.matchAll(/data-src="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
  assert.ok(keys.length >= 15);
  for (const k of keys) {
    assert.ok(C.SOURCES[k], k);
    if (C.SOURCES[k].pmid === null) assert.match(C.SOURCES[k].doi, /^10\./, k);
    else assert.match(C.SOURCES[k].pmid, /^\d+$/, k);
  }
  assert.equal(C.SOURCES.kelly2008.pmid, null); // not opened: PMID not confirmed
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

const MONTHS = JSON.parse(readFileSync(join(ROOT, "tools/calc/multiplier-months.json"), "utf8"));

test("Paley: monthly arrays are identical to the JSON copied from Mills and Nelson 2016, Table 1", () => {
  assert.equal(C.PALEY_MONTHS.boys.length, 205); // 0 to 204 months (17 y 0 m)
  assert.equal(C.PALEY_MONTHS.girls.length, 169); // 0 to 168 months (14 y 0 m)
  assert.deepEqual(C.PALEY_MONTHS.boys, MONTHS.boys);
  assert.deepEqual(C.PALEY_MONTHS.girls, MONTHS.girls);
});

test("Paley: whole-year values agree with the earlier whole-year build", () => {
  const earlier = {
    boys: [5.08, 3.24, 2.59, 2.23, 2.00, 1.82, 1.67, 1.57, 1.47, 1.38, 1.31, 1.24, 1.18, 1.13, 1.08, 1.04, 1.01, 1.00],
    girls: [4.63, 2.97, 2.39, 2.05, 1.83, 1.66, 1.51, 1.43, 1.33, 1.26, 1.19, 1.13, 1.07, 1.03, 1.00],
  };
  for (const k of ["boys", "girls"]) earlier[k].forEach((m, y) => assert.equal(C.PALEY_MONTHS[k][y * 12], m, `${k} ${y}`));
});

test("Paley: usable multipliers never rise with age and never fall below 1; only the known gaps are unusable", () => {
  for (const k of ["boys", "girls"]) {
    let prev = Infinity;
    C.PALEY_MONTHS[k].forEach((m, i) => {
      const r = C.paleyCongenital({ sex: k, ageYears: Math.floor(i / 12), ageMonths: i % 12, lldMm: 10 });
      if (r.multiplier === null) return;
      assert.equal(r.multiplier, m);
      assert.ok(m >= 1 && m <= prev, `${k} ${i}`); prev = m;
    });
  }
  const gaps = (k) => C.PALEY_MONTHS[k].map((_, i) => i).filter((i) => C.paleyCongenital({ sex: k, ageYears: Math.floor(i / 12), ageMonths: i % 12, lldMm: 10 }).multiplier === null);
  assert.deepEqual(gaps("boys"), [153]); // 12 y 9 m: row absent in the source
  assert.deepEqual(gaps("girls"), [37, 153]); // 3 y 1 m misprint, and 12 y 9 m
});

test("Paley: congenital prediction by month and its edges", () => {
  const p = (sex, ageYears, ageMonths, lldMm) => C.paleyCongenital({ sex, ageYears, ageMonths, lldMm });
  assert.deepEqual(p("girls", 8, 0, 20), { valid: true, multiplier: 1.33, predictedMm: 27 });
  assert.equal(p("boys", 0, 0, 10).predictedMm, 51);
  assert.deepEqual(p("boys", 0, 9, 10), { valid: true, multiplier: 3.7, predictedMm: 37 });
  assert.equal(p("boys", 17, 0, 30).predictedMm, 30);
  assert.equal(p("boys", 5, 0, 0).predictedMm, 0);
  assert.equal(p("girls", 2, 6, 100).predictedMm, Math.round(100 * MONTHS.girls[30]));
  // x.5 rounds up exactly: 10 mm x 1.05 = 10.5
  const i105 = MONTHS.girls.indexOf(1.05);
  assert.equal(p("girls", Math.floor(i105 / 12), i105 % 12, 10).predictedMm, 11);
  // the two kinds of missing value
  assert.deepEqual(p("girls", 3, 1, 20), { valid: true, multiplier: null, reason: "no value in source for this month" });
  assert.deepEqual(p("boys", 12, 9, 20), { valid: true, multiplier: null, reason: "no value in source for this month" });
  assert.deepEqual(p("girls", 12, 9, 20), { valid: true, multiplier: null, reason: "no value in source for this month" });
  assert.equal(p("girls", 14, 0, 30).multiplier, 1.0);
  assert.deepEqual(p("girls", 14, 1, 30), { valid: true, multiplier: null, reason: "beyond table" });
  assert.equal(p("girls", 15, 0, 30).reason, "beyond table");
  assert.equal(p("boys", 17, 1, 30).reason, "beyond table");
  for (const bad of [["x", 5, 0, 10], ["boys", 18, 0, 10], ["boys", 5.5, 0, 10], ["boys", 5, 12, 10], ["boys", 5, -1, 10], ["boys", 5, 0.5, 10], ["boys", 5, 0, 201], ["boys", -1, 0, 10], ["boys", 5, undefined, 10]])
    assert.equal(p(...bad).valid, false, JSON.stringify(bad));
});

test("Paley: the page has a months slider, the updated flag and Kelly 2008 by DOI only", () => {
  assert.match(page, /Unverified values\./);
  assert.match(page, /checked month by month against Mills and Nelson&rsquo;s Table 1 \(2016\)/);
  assert.match(page, /<input type="range" name="ageMonths" min="0" max="11" step="1"/);
  assert.match(page, /<input type="range" name="ageYears" min="0" max="17" step="1"/);
  assert.ok(!/Whole years are used here/.test(page));
  assert.match(page, /data-src="paley2000 mills2016 kelly2008"/);
  assert.equal(C.SOURCES.kelly2008.doi, "10.1007/s11832-008-0119-8");
});

test("Kocher and Caird: +1 shown beside each of the five factors", () => {
  assert.equal((page.match(/<span class="c-pts">\+1<\/span>/g) || []).length, 5);
});

test("Ottawa ankle reasons: only ticked findings, only for a positive series", () => {
  assert.deepEqual(C.ottawaAnkleReasons({}), { ankle: [], foot: [] });
  assert.deepEqual(C.ottawaAnkleReasons({ malleolarPain: T, navicular: T }), { ankle: [], foot: [] });
  assert.deepEqual(C.ottawaAnkleReasons({ malleolarPain: T, lateralMalleolus: T, navicular: T }), { ankle: ["malleolarPain", "lateralMalleolus"], foot: [] });
  assert.deepEqual(C.ottawaAnkleReasons({ malleolarPain: T, midfootPain: T, unableToBearWeight: T }),
    { ankle: ["malleolarPain", "unableToBearWeight"], foot: ["midfootPain", "unableToBearWeight"] });
  // agrees with the rule itself for every one of the 128 combinations
  const keys = ["malleolarPain", "midfootPain", "lateralMalleolus", "medialMalleolus", "fifthMetatarsalBase", "navicular", "unableToBearWeight"];
  for (let n = 0; n < 128; n++) {
    const i = Object.fromEntries(keys.map((k, b) => [k, !!(n & (1 << b))]));
    const r = C.ottawaAnkle(i), w = C.ottawaAnkleReasons(i);
    assert.equal(w.ankle.length > 0, r.ankleSeries); assert.equal(w.foot.length > 0, r.footSeries);
    for (const k of [...w.ankle, ...w.foot]) assert.equal(i[k], T);
  }
});

// What each calculator's own rule says the answer is, written independently of practiceCase
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const EXPECT = {
  kocher: (c) => {
    const r = C.kocher(c.inputs);
    return c.variant === "probability" ? r.probability : c.variant === "caird" ? String(r.cairdCount) : String(r.count);
  },
  ottawaAnkle: (c) => {
    const r = C.ottawaAnkle(c.inputs);
    return r.ankleSeries && r.footSeries ? "Ankle and foot series" : r.ankleSeries ? "Ankle series only" : r.footSeries ? "Foot series only" : "Neither series";
  },
  ottawaKnee: (c) => (C.ottawaKnee(c.inputs).radiography ? "Yes: the rule is positive" : "No: the rule is negative"),
  mess: (c) => String(C.mess(c.inputs).score),
  scfe: (c) => {
    const i = c.inputs;
    const g = C.southwick({ affected: i.affected, reference: i.reference, bilateral: i.bilateral }).grade;
    return `${cap(g)}, ${C.loder({ canBearWeight: i.canBearWeight === "yes" }).stability}`;
  },
  pirani: (c) => String(C.pirani(c.inputs).total),
  paley: (c) => `${C.paleyCongenital(c.inputs).predictedMm} mm`,
};
const SEEDS = Array.from({ length: 400 }, (_, k) => (k * 2654435761) >>> 0);

test("Practice: every calculator has a case maker, and unknown ids give null", () => {
  assert.deepEqual([...C.PRACTICE_IDS].sort(), Object.keys(EXPECT).sort());
  assert.equal(C.practiceCase("nope", 1), null);
  // every calculator on the page can be practised
  const kinds = [...page.matchAll(/data-calc="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(kinds.sort(), [...C.PRACTICE_IDS].sort());
});

test("Practice: the marked answer always equals the calculator's own rule output", () => {
  for (const id of C.PRACTICE_IDS) for (const s of SEEDS) {
    const c = C.practiceCase(id, s);
    assert.equal(c.options[c.answerIndex], EXPECT[id](c), `${id} seed ${s}`);
  }
});

test("Practice: 2 to 4 options, all different, so no distractor equals the answer", () => {
  for (const id of C.PRACTICE_IDS) for (const s of SEEDS) {
    const c = C.practiceCase(id, s);
    assert.ok(c.options.length >= (id === "ottawaKnee" ? 2 : 3) && c.options.length <= 4, `${id} ${s}`);
    assert.equal(new Set(c.options).size, c.options.length, `${id} ${s}: ${c.options}`);
    assert.ok(Number.isInteger(c.answerIndex) && c.answerIndex >= 0 && c.answerIndex < c.options.length);
    assert.ok(typeof c.question === "string" && c.question.endsWith("?"));
  }
});

test("Practice: deterministic by seed, and different seeds give different cases", () => {
  for (const id of C.PRACTICE_IDS) {
    for (const s of SEEDS.slice(0, 40)) assert.deepEqual(C.practiceCase(id, s), C.practiceCase(id, s));
    const distinct = new Set(SEEDS.slice(0, 40).map((s) => JSON.stringify(C.practiceCase(id, s).inputs)));
    assert.ok(distinct.size > 10, `${id}: ${distinct.size}`);
  }
});

test("Practice: cases use only the calculator's own inputs, in range, and drivers name inputs of the case", () => {
  const names = (calc) => {
    const sec = page.slice(page.indexOf(`data-calc="${calc}"`));
    return new Set([...sec.slice(0, sec.indexOf("</form>")).matchAll(/name="([^"]+)"/g)].map((m) => m[1]));
  };
  for (const id of C.PRACTICE_IDS) {
    const allowed = names(id);
    for (const s of SEEDS) {
      const c = C.practiceCase(id, s);
      for (const k of Object.keys(c.inputs)) assert.ok(allowed.has(k), `${id} ${k}`);
      for (const d of c.drivers) assert.ok(d in c.inputs, `${id} driver ${d}`);
      if (id === "scfe") {
        assert.ok(c.inputs.affected >= 0 && c.inputs.affected <= 90);
        if (!c.inputs.bilateral) assert.ok(c.inputs.reference >= 0 && c.inputs.reference <= 40);
        else assert.ok(!("reference" in c.inputs));
      }
      if (id === "paley") {
        const r = C.paleyCongenital(c.inputs);
        assert.ok(r.valid && r.multiplier !== null, JSON.stringify(c.inputs));
        assert.ok(c.inputs.lldMm >= 0 && c.inputs.lldMm <= 200);
      }
    }
  }
});

test("Practice: Paley distractors come from neighbouring months' multipliers", () => {
  for (const s of SEEDS) {
    const c = C.practiceCase("paley", s);
    const { sex, ageYears, ageMonths, lldMm } = c.inputs;
    const idx = ageYears * 12 + ageMonths;
    const neighbours = new Set();
    for (let d = -36; d <= 36; d++) {
      const j = idx + d;
      const r = j >= 0 ? C.paleyCongenital({ sex, ageYears: Math.floor(j / 12), ageMonths: j % 12, lldMm }) : null;
      if (r && r.valid && r.multiplier !== null) neighbours.add(`${r.predictedMm} mm`);
    }
    c.options.forEach((o) => assert.ok(neighbours.has(o), `${o} not from a neighbour`));
  }
});

test("Practice: Ottawa ankle drivers are the reasons the rule gives; Kocher drivers are the ticked predictors", () => {
  for (const s of SEEDS) {
    const a = C.practiceCase("ottawaAnkle", s), w = C.ottawaAnkleReasons(a.inputs);
    assert.deepEqual([...a.drivers].sort(), [...new Set([...w.ankle, ...w.foot])].sort());
    const k = C.practiceCase("kocher", s);
    for (const d of k.drivers) assert.equal(k.inputs[d], T);
  }
});

test("URL hash: encode and parse round-trip; junk parses safely", () => {
  assert.equal(C.encodeHash("kocher", [["fever", "1"], ["esr40", "1"]]), "#kocher?fever=1&esr40=1");
  assert.equal(C.encodeHash("mess", []), "#mess");
  assert.deepEqual(C.parseHash("#kocher?fever=1&esr40=1"), { id: "kocher", params: [["fever", "1"], ["esr40", "1"]] });
  assert.deepEqual(C.parseHash("#ottawa-ankle"), { id: "ottawa-ankle", params: [] });
  const h = C.encodeHash("paley", [["sex", "girls"], ["ageYears", "3"], ["ageMonths", "1"]]);
  assert.deepEqual(C.parseHash(h), { id: "paley", params: [["sex", "girls"], ["ageYears", "3"], ["ageMonths", "1"]] });
  for (const bad of ["", "#", "#<img>", "#1abc", "#a b", null, undefined]) assert.equal(C.parseHash(bad), null, String(bad));
  assert.deepEqual(C.parseHash("#mess?energy=%3Cscript%3E").params, [["energy", "<script>"]]); // returned as data; the page only matches it against its own option values
});
