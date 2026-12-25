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

const M = (o) => C.mess({ energy: "low", ischaemia: "perfused", shock: "sbpAbove90", age: "under30", ischaemiaHours: 0, ...o });
test("MESS: incomplete input gives no score, including a missing or impossible duration", () => {
  assert.deepEqual(C.mess({}), { complete: false, score: null });
  assert.equal(M({ age: undefined }).complete, false);
  assert.equal(M({ energy: "extreme" }).complete, false);
  for (const ischaemiaHours of [undefined, null, "7", -1, 6.5, 25]) assert.equal(M({ ischaemiaHours }).complete, false, String(ischaemiaHours));
});

test("MESS: ischaemia points double only after more than six hours, and nothing else changes", () => {
  const w = (ischaemiaHours) => M({ energy: "high", ischaemia: "pulseAbsent", ischaemiaHours });
  for (const h of [0, 1, 5, 6]) { assert.equal(w(h).score, 5, `${h} h`); assert.equal(w(h).doubled, F); }
  for (const h of [7, 24]) { assert.equal(w(h).score, 7, `${h} h`); assert.equal(w(h).doubled, T); }
  assert.equal(w(6).atOrAboveJohansenThreshold, F); assert.equal(w(7).atOrAboveJohansenThreshold, T);
  for (const energy of Object.keys(C.MESS.energy)) for (const ischaemia of Object.keys(C.MESS.ischaemia)) for (const shock of Object.keys(C.MESS.shock)) for (const age of Object.keys(C.MESS.age)) {
    const early = C.mess({ energy, ischaemia, shock, age, ischaemiaHours: 6 }), late = C.mess({ energy, ischaemia, shock, age, ischaemiaHours: 7 });
    assert.equal(late.score - early.score, C.MESS.ischaemia[ischaemia]);
    for (const k of ["energy", "shock", "age"]) assert.equal(late.parts[k], early.parts[k]);
  }
});

test("MESS: minimum 2, maximum 14, threshold flips between 6 and 7", () => {
  assert.equal(M().score, 2);
  const most = { energy: "veryHigh", ischaemia: "coolParalysedInsensate", shock: "persistent", age: "over50" };
  assert.equal(M(most).score, 11); assert.equal(M({ ...most, ischaemiaHours: 7 }).score, 14);
  const six = M({ energy: "high", ischaemia: "pulseAbsent", shock: "transient" }), seven = M({ energy: "high", ischaemia: "pulseAbsent", shock: "transient", age: "from30to50" });
  assert.equal(six.score, 6); assert.equal(six.atOrAboveJohansenThreshold, F);
  assert.equal(seven.score, 7); assert.equal(seven.atOrAboveJohansenThreshold, T);
});

test("MESS stays withheld until its record is approved: no live form, score or practice on the page", () => {
  const status = JSON.parse(readFileSync(join(ROOT, "content/site/approvals.json"), "utf8")).items.find((i) => i.id === "calc-mess").status;
  const section = page.slice(page.indexOf('id="mess"'), page.indexOf("</section>", page.indexOf('id="mess"')));
  assert.ok(section.startsWith(`id="mess" data-review="${status}"`));
  const live = section.replace(/<template[\s\S]*?<\/template>/, "");
  assert.doesNotMatch(live, /<form|<input|c-out/);
  if (status === "withheld") assert.match(live, /Withheld pending clinical review/);
  assert.match(live, /Scores should never be the sole basis for amputation/);
});

test("the count in the description and introduction matches the calculators that are not withheld", () => {
  const live = [...page.matchAll(/<section class="wrap c-calc" id="[a-z-]+" data-review="([a-z]+)"/g)].filter((m) => m[1] !== "withheld").length;
  const word = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"][live];
  assert.ok(page.includes(`<p class="lede">${word} rules`)); assert.ok(page.includes(`content="${word} teaching explorers`));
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

test("page: exact banner, indexable, no free text, no storage, no institutional names", () => {
  assert.ok(page.includes("Educational simulation tool only. Not for clinical diagnosis or patient care. Do not enter identifiable patient data."));
  assert.doesNotMatch(page, /<meta name="robots" content="noindex">/);
  const types = [...page.matchAll(/<input type="([a-z]+)"/g)].map((m) => m[1]);
  assert.ok(types.length > 0 && types.every((t) => ["checkbox", "radio", "range"].includes(t)), types.join());
  // sliders are whole degrees only
  for (const m of page.matchAll(/<input type="range"[^>]*>/g)) assert.match(m[0], /step="1"/);
  assert.ok(!/<textarea|<select/.test(page));
  const js = readFileSync(join(ROOT, "calc/calc.js"), "utf8") + readFileSync(join(ROOT, "calc/rules.js"), "utf8");
  assert.ok(!/localStorage|sessionStorage|indexedDB|fetch\(|XMLHttpRequest|sendBeacon/.test(js));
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
  assert.doesNotMatch(page, /Unverified values/);
  assert.match(page, /Values approved by the site owner on 20 Dec 2026\./);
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

// ---- Round 2: option explanations, epiphysiodesis timing, edge cases ----

test("Explanations: one line per option, starting with the option; only the marked answer says correct", () => {
  for (const id of C.PRACTICE_IDS) for (const s of SEEDS) {
    const c = C.practiceCase(id, s);
    const ex = C.explainOptions(c);
    assert.equal(ex.length, c.options.length, `${id} ${s}`);
    ex.forEach((line, k) => {
      assert.ok(line.startsWith(`${c.options[k]}: `), `${id} ${s}: ${line}`);
      const rest = line.slice(c.options[k].length + 2);
      if (k === c.answerIndex) assert.ok(rest.startsWith("correct. "), `${id} ${s}: ${line}`);
      else assert.ok(!/\bcorrect\b/i.test(rest), `${id} ${s}: ${line}`);
      assert.ok(rest.length > 12 && !/undefined|NaN|null/.test(rest), `${id} ${s}: ${line}`);
      assert.ok(!line.includes("!"), line);
    });
  }
  assert.deepEqual(C.explainOptions(null), []);
  assert.deepEqual(C.explainOptions({ calc: "nope", options: ["a"], answerIndex: 0 }), []);
});

test("Explanations: Kocher probability names the band and this case's count", () => {
  const c = { calc: "kocher", variant: "probability", inputs: { fever: T, nonWeightBearing: T, esr40: T, wbc12: F, crp20: F }, options: ["3.0%", "40.0%", "93.1%", "99.6%"], answerIndex: 2 };
  const ex = C.explainOptions(c);
  assert.equal(ex[1], "40.0%: the band for 2 predictors; this case has 3.");
  assert.match(ex[2], /^93\.1%: correct\. The band for 3 predictors\. Present: history of fever; non-weight-bearing; ESR at least 40 mm\/h\.$/);
});

test("Explanations: Kocher with only C-reactive protein says it is Caird's fifth factor", () => {
  const c = { calc: "kocher", variant: "count", inputs: { fever: F, nonWeightBearing: F, esr40: F, wbc12: F, crp20: T }, options: ["0", "1", "2", "3"], answerIndex: 0 };
  const ex = C.explainOptions(c);
  assert.match(ex[0], /^0: correct\. None of the four is present\. C-reactive protein is Caird/);
  assert.match(ex[1], /Caird’s fifth factor, not one of Kocher’s four/);
  assert.ok(!/Caird/.test(ex[2]));
});

test("Explanations: Ottawa ankle says what a wrong series needs and what this case has", () => {
  const c = { calc: "ottawaAnkle", inputs: { malleolarPain: T, lateralMalleolus: T, navicular: T }, options: ["Neither series", "Ankle series only", "Foot series only", "Ankle and foot series"], answerIndex: 1 };
  const ex = C.explainOptions(c);
  assert.equal(ex[2], "Foot series only: the ankle series is called for: malleolar zone pain with lateral malleolus tenderness; the foot series needs midfoot zone pain plus tenderness at the fifth metatarsal base or navicular, or inability to bear weight; this case has navicular tenderness but no midfoot zone pain.");
  assert.match(ex[1], /^Ankle series only: correct\. Ankle series called for: malleolar zone pain with lateral malleolus tenderness\. Foot series not called for/);
  const none = { ...c, inputs: {}, answerIndex: 0 };
  assert.match(C.explainOptions(none)[2], /this case has no midfoot zone pain and none of its findings\.$/);
});

test("Explanations: Ottawa knee lists the findings present", () => {
  const c = { calc: "ottawaKnee", inputs: { fibularHead: T }, options: ["Yes: the rule is positive", "No: the rule is negative"], answerIndex: 0 };
  const ex = C.explainOptions(c);
  assert.match(ex[0], /correct\. Any one finding is enough\. Present: tenderness at the head of the fibula\./);
  assert.match(ex[1], /any one finding makes the rule positive\. Present: tenderness at the head of the fibula\./);
});

test("Explanations: MESS shows each component's points and the threshold side", () => {
  const c = { calc: "mess", inputs: { energy: "high", ischaemia: "pulseAbsent", shock: "transient", age: "under30", ischaemiaHours: 2 }, options: ["5", "6", "7", "8"], answerIndex: 1 };
  const ex = C.explainOptions(c);
  assert.equal(ex[1], "6: correct. Energy 3 (high) + ischaemia 2 (pulse absent, 2 h) + shock 1 (transient hypotension) + age 0 (under 30) = 6, below the threshold of 7 used in Johansen’s series.");
  assert.equal(ex[0], "5: energy 3 + ischaemia 2 + shock 1 + age 0 = 6, not 5.");
  assert.match(ex[2], /7 would be at or above the threshold of 7, and this case is below it\.$/);
});

test("Explanations: SCFE shows the computed difference and the band edges", () => {
  const c = { calc: "scfe", inputs: { affected: 40, reference: 10, bilateral: F, canBearWeight: "yes" }, options: ["Mild, stable", "Moderate, stable", "Moderate, unstable", "Severe, stable"], answerIndex: 1 };
  const ex = C.explainOptions(c);
  assert.equal(ex[1], "Moderate, stable: correct. Slip angle 40° − 10° = 30°, in the 30° to 50° band (moderate); the child can bear weight, so stable.");
  assert.equal(ex[0], "Mild, stable: mild is under 30°; this slip angle is 40° − 10° = 30°.");
  assert.equal(ex[2], "Moderate, unstable: unstable means the child cannot bear weight even with crutches; this child can.");
  assert.match(ex[3], /severe is over 50°/);
  const bi = C.explainOptions({ ...c, inputs: { affected: 62, bilateral: T, canBearWeight: "no" }, options: ["Moderate, unstable", "Severe, unstable"], answerIndex: 0 });
  assert.match(bi[0], /62° − 12° \(the 12° control angle, as both hips have slipped\) = 50°, in the 30° to 50° band/);
});

test("Explanations: Pirani shows hindfoot and midfoot subtotals", () => {
  const inputs = { posteriorCrease: "1", emptyHeel: "0.5", rigidEquinus: "0.5", lateralBorder: "0.5", medialCrease: "0", talarHead: "1" };
  const c = { calc: "pirani", inputs, options: ["2", "3", "3.5", "4"], answerIndex: 2 };
  const ex = C.explainOptions(c);
  assert.equal(ex[2], "3.5: correct. Hindfoot 2 (posterior crease 1, empty heel 0.5, rigid equinus 0.5) + midfoot 1.5 (lateral border 0.5, medial crease 0, talar head 1) = 3.5.");
  assert.equal(ex[0], "2: hindfoot 2 + midfoot 1.5 = 3.5, not 2. That is the hindfoot score alone.");
});

test("Explanations: Paley names the month whose multiplier each wrong option used", () => {
  // boy 10 y 0 m, 20 mm: 1.31 -> 26 mm; 11 y 0 m multiplier 1.24 -> 25 mm
  const c = { calc: "paley", inputs: { sex: "boys", ageYears: 10, ageMonths: 0, lldMm: 20 }, options: ["25 mm", "26 mm"], answerIndex: 1 };
  const ex = C.explainOptions(c);
  assert.equal(ex[1], "26 mm: correct. 20 mm × 1.31, the multiplier for a boy of 10 y 0 m, is 26.2 mm, so 26 mm to the nearest millimetre.");
  assert.equal(ex[0], "25 mm: 20 mm × 1.24 uses the multiplier for 11 y 0 m; this boy is 10 y 0 m.");
  // in generated cases every wrong option is traced to a real neighbouring month
  for (const s of SEEDS) {
    const g = C.practiceCase("paley", s);
    C.explainOptions(g).forEach((line, k) => { if (k !== g.answerIndex) assert.match(line, /uses the multiplier for \d+ y \d+ m; this (boy|girl) is \d+ y \d+ m\.$/, line); });
  }
});

test("Edge cases: about one in four, each on a rule edge, still answered by the rule itself", () => {
  const isEdge = {
    kocher: (i) => !i.fever && !i.nonWeightBearing && !i.esr40 && !i.wbc12 && i.crp20 === T,
    ottawaAnkle: (i) => ((i.lateralMalleolus || i.medialMalleolus) && !i.malleolarPain)
      || ((i.fifthMetatarsalBase || i.navicular) && !i.midfootPain)
      || (i.malleolarPain && !i.lateralMalleolus && !i.medialMalleolus && !i.unableToBearWeight && (i.fifthMetatarsalBase || i.navicular)),
    ottawaKnee: (i) => Object.values(i).filter((v) => v === T).length === 1,
    mess: (i) => [6, 7].includes(C.mess(i).score),
    scfe: (i) => [30, 50].includes(C.southwick(i).difference),
    pirani: (i) => [0.5, 5.5].includes(C.pirani(i).total),
    paley: (i) => i.ageYears * 12 + i.ageMonths === C.PALEY_MONTHS[i.sex].length - 1,
  };
  for (const id of C.PRACTICE_IDS) {
    let traps = 0;
    for (const s of SEEDS) {
      const c = C.practiceCase(id, s);
      assert.equal(typeof c.trap, "boolean", id);
      if (!c.trap) continue;
      traps += 1;
      assert.ok(isEdge[id](c.inputs), `${id} ${s}: ${JSON.stringify(c.inputs)}`);
      assert.equal(c.options[c.answerIndex], EXPECT[id](c), `${id} ${s}`);
      assert.match(C.explainOptions(c)[c.answerIndex], /: correct\. /);
    }
    assert.ok(traps > SEEDS.length * 0.15 && traps < SEEDS.length * 0.35, `${id}: ${traps} edge cases of ${SEEDS.length}`);
  }
});

const EPI = (o) => C.epiphysiodesisTiming({ sex: "boys", ageYears: 10, ageMonths: 0, lldMm: 20, physis: "femur", femurMm: 400, tibiaMm: 320, ...o });

test("Epiphysiodesis: hand-computed example, boy 10 y 0 m, 20 mm, distal femur 400 mm", () => {
  const r = EPI({});
  assert.equal(r.status, "found");
  assert.equal(r.multiplier, 1.31); assert.equal(r.kappa, 0.71); assert.equal(r.lengthMm, 400);
  assert.equal(r.deltaM, 26.2); // 20 x 1.31
  assert.equal(r.lm, 524); // 400 x 1.31
  assert.ok(Math.abs(r.share - 36.90) < 0.005); // 26.2 / 0.71
  assert.ok(Math.abs(r.mEps - 1.0758) < 0.00005); // 524 / (524 - 36.90)
  assert.deepEqual([r.atYears, r.atMonths, r.atMultiplier, r.atMonth, r.monthsFromNow], [14, 2, 1.07, 170, 50]);
  // 14 y 1 m is still 1.08, above M_eps
  assert.equal(C.PALEY_MONTHS.boys[169], 1.08);
});

test("Epiphysiodesis: the time has already passed when M_eps is above the current multiplier", () => {
  // boy 14 y 0 m (1.08), 60 mm, femur 300: dm 64.8, 324 / (324 - 91.27) = 1.392
  const r = EPI({ ageYears: 14, lldMm: 60, femurMm: 300 });
  assert.equal(r.status, "passed");
  assert.ok(r.mEps > r.multiplier);
  assert.ok(Math.abs(r.mEps - 324 / (324 - 64.8 / 0.71)) < 1e-9);
});

test("Epiphysiodesis: both physes use femur plus tibia and kappa 0.67; tibia alone uses 0.57", () => {
  const r = EPI({ physis: "both", lldMm: 30 });
  assert.equal(r.kappa, 0.67); assert.equal(r.lengthMm, 720);
  const want = (720 * 1.31) / (720 * 1.31 - (30 * 1.31) / 0.67);
  assert.ok(Math.abs(r.mEps - want) < 1e-9);
  // first boys month at or below 1.0663 is 14 y 5 m (1.06)
  assert.deepEqual([r.status, r.atYears, r.atMonths, r.atMultiplier], ["found", 14, 5, 1.06]);
  const t = EPI({ physis: "tibia", femurMm: 9999 }); // femur is not used, so its value is ignored
  assert.equal(t.kappa, 0.57); assert.equal(t.lengthMm, 320); assert.equal(t.femurMm, null);
  assert.ok(Math.abs(t.mEps - 419.2 / (419.2 - 26.2 / 0.57)) < 1e-9);
  // brute force against the copied table: the first usable month at or after today with multiplier <= M_eps
  for (const physis of ["femur", "tibia", "both"]) for (let lld = 1; lld <= 60; lld += 7) {
    const x = EPI({ physis, lldMm: lld });
    if (x.status !== "found") continue;
    const j = MONTHS.boys.findIndex((m, k) => k >= 120 && m !== null && m <= x.mEps);
    assert.equal(x.atMonth, j, `${physis} ${lld}`);
  }
});

test("Epiphysiodesis: months with no usable value are skipped", () => {
  // boy 10 y 0 m, 36 mm, femur 400: M_eps = 524 / (524 - 47.16 / 0.71) = 1.1452, between 12 y 8 m (1.15) and 12 y 10 m (1.14)
  const r = EPI({ lldMm: 36 });
  assert.ok(r.mEps > 1.14 && r.mEps < 1.15, String(r.mEps));
  assert.equal(C.PALEY_MONTHS.boys[153], null); // 12 y 9 m: no row in the source
  assert.deepEqual([r.atMonth, r.atYears, r.atMonths, r.atMultiplier], [154, 12, 10, 1.14]);
});

test("Epiphysiodesis: no multiplier, no discrepancy, no solution and invalid input", () => {
  assert.deepEqual(EPI({ ageYears: 12, ageMonths: 9 }), { valid: true, status: "noMultiplier", reason: "no value in source for this month" });
  assert.equal(EPI({ sex: "girls", ageYears: 15 }).reason, "beyond table");
  assert.equal(EPI({ lldMm: 0 }).status, "noDiscrepancy");
  // a large discrepancy against a short bone: L x M - dm / kappa is zero or less
  const n = EPI({ lldMm: 200, femurMm: 150, ageYears: 2 });
  assert.equal(n.status, "noSolution"); assert.ok(n.denominator <= 0); assert.equal(n.mEps, null);
  for (const bad of [{ physis: "hip" }, { physis: undefined }, { femurMm: 149 }, { femurMm: 501 }, { femurMm: 400.5 }, { physis: "tibia", tibiaMm: 119 }, { physis: "both", tibiaMm: 421 }, { sex: "x" }, { lldMm: -1 }])
    assert.equal(EPI(bad).valid, false, JSON.stringify(bad));
  assert.deepEqual(C.EPI_KAPPA, { femur: 0.71, tibia: 0.57, both: 0.67 });
});

test("Epiphysiodesis: the page offers fictional presets only, with no free entry, and keeps the two caveats", () => {
  const part = page.slice(page.indexOf('id="epi"'), page.indexOf("</section>", page.indexOf('id="epi"')));
  assert.match(part, /Three fictional examples/);
  assert.match(part, /Mills and Nelson suggest using skeletal age after 10 years\./);
  assert.match(part, /Mills and Nelson note that clinical judgement must still decide which epiphysiodesis, if any, is appropriate\./);
  assert.doesNotMatch(part, /<input|<form/);
  assert.doesNotMatch(page, /name="(femurMm|tibiaMm|physis)"/);
  assert.match(part, /aria-live="polite"/);
  assert.equal(C.EPI_PRESETS.length, 3);
  for (const p of C.EPI_PRESETS) assert.equal(C.epiphysiodesisTiming(p.values).valid, T, p.id);
});
