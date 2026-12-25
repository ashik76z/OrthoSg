'use strict';
// OrthoSG teaching calculators (Batch A and B). Pure functions only: no page, no storage, no network.
// Every threshold and figure here is quoted from a source opened on 19 Dec 2026 (see SOURCES).
// Approval status of each rule: content/site/approvals.json. Regions between review: markers are what a reviewer signs.
// Not for clinical decisions.
(function (root) {
  const SOURCES = {
    kocher1999: { cite: 'Kocher MS, Zurakowski D, Kasser JR. Differentiating between septic arthritis and transient synovitis of the hip in children: an evidence-based clinical prediction algorithm. J Bone Joint Surg Am 1999;81(12):1662-70.', pmid: '10608376', doi: '10.2106/00004623-199912000-00002' },
    kocher2004: { cite: 'Kocher MS, Mandiga R, Zurakowski D, Barnewolt C, Kasser JR. Validation of a clinical prediction rule for the differentiation between septic arthritis and transient synovitis of the hip in children. J Bone Joint Surg Am 2004;86(8):1629-35.', pmid: '15292409', doi: '10.2106/00004623-200408000-00005' },
    luhmann2004: { cite: 'Luhmann SJ, Jones A, Schootman M, Gordon JE, Schoenecker PL, Luhmann JD. Differentiation between septic arthritis and transient synovitis of the hip in children with clinical prediction algorithms. J Bone Joint Surg Am 2004;86(5):956-62.', pmid: '15118038', doi: '10.2106/00004623-200405000-00011' },
    caird2006: { cite: 'Caird MS, Flynn JM, Leung YL, Millman JE, D\u2019Italia JG, Dormans JP. Factors distinguishing septic arthritis from transient synovitis of the hip in children. A prospective study. J Bone Joint Surg Am 2006;88(6):1251-7.', pmid: '16757758', doi: '10.2106/JBJS.E.00216' },
    stiell1992: { cite: 'Stiell IG, Greenberg GH, McKnight RD, Nair RC, McDowell I, Worthington JR. A study to develop clinical decision rules for the use of radiography in acute ankle injuries. Ann Emerg Med 1992;21(4):384-90.', pmid: '1554175', doi: '10.1016/s0196-0644(05)82656-3' },
    stiell1993: { cite: 'Stiell IG, Greenberg GH, McKnight RD, et al. Decision rules for the use of radiography in acute ankle injuries. Refinement and prospective validation. JAMA 1993;269(9):1127-32.', pmid: '8433468', doi: '10.1001/jama.269.9.1127' },
    tiemstra2012: { cite: 'Tiemstra JD. Update on acute ankle sprains. Am Fam Physician 2012;85(12):1170-6.', pmid: '22962897', doi: null },
    bachmann2003: { cite: 'Bachmann LM, Kolb E, Koller MT, Steurer J, ter Riet G. Accuracy of Ottawa ankle rules to exclude fractures of the ankle and mid-foot: systematic review. BMJ 2003;326(7386):417.', pmid: '12595378', doi: '10.1136/bmj.326.7386.417' },
    dowling2009: { cite: 'Dowling S, Spooner CH, Liang Y, et al. Accuracy of Ottawa Ankle Rules to exclude fractures of the ankle and midfoot in children: a meta-analysis. Acad Emerg Med 2009;16(4):277-87.', pmid: '19187397', doi: '10.1111/j.1553-2712.2008.00333.x' },
    stiell1995: { cite: 'Stiell IG, Greenberg GH, Wells GA, et al. Derivation of a decision rule for the use of radiography in acute knee injuries. Ann Emerg Med 1995;26(4):405-13.', pmid: '7574120', doi: '10.1016/s0196-0644(95)70106-0' },
    stiell1996: { cite: 'Stiell IG, Greenberg GH, Wells GA, et al. Prospective validation of a decision rule for the use of radiography in acute knee injuries. JAMA 1996;275(8):611-5.', pmid: '8594242', doi: null },
    bulloch2003: { cite: 'Bulloch B, Neto G, Plint A, et al. Validation of the Ottawa Knee Rule in children: a multicenter study. Ann Emerg Med 2003;42(1):48-55.', pmid: '12827123', doi: '10.1067/mem.2003.196' },
    johansen1990: { cite: 'Johansen K, Daines M, Howey T, Helfet D, Hansen ST. Objective criteria accurately predict amputation following lower extremity trauma. J Trauma 1990;30(5):568-72.', pmid: '2342140', doi: '10.1097/00005373-199005000-00007' },
    fodor2012: { cite: 'Fodor L, Sobec R, Sita-Alb L, Fodor M, Ciuce C. Mangled lower extremity: can we trust the amputation scores? Int J Burns Trauma 2012;2(1):51-8.', pmid: '22928167', doi: null },
    schiro2015: { cite: 'Schir\u00f2 GR, Sessa S, Piccioli A, Maccauro G. Primary amputation vs limb salvage in mangled extremity: a systematic review of the current scoring system. BMC Musculoskelet Disord 2015;16:372.', pmid: '26796522', doi: '10.1186/s12891-015-0832-7' },
    bosse2001: { cite: 'Bosse MJ, MacKenzie EJ, Kellam JF, et al. A prospective evaluation of the clinical utility of the lower-extremity injury-severity scores. J Bone Joint Surg Am 2001;83(1):3-14.', pmid: '11205855', doi: '10.2106/00004623-200101000-00002' },
    fagelman2002: { cite: 'Fagelman MF, Epps HR, Rang M. Mangled extremity severity score in children. J Pediatr Orthop 2002;22(2):182-4.', pmid: '11856926', doi: null },
    loder1993: { cite: 'Loder RT, Richards BS, Shapiro PS, Reznick LR, Aronson DD. Acute slipped capital femoral epiphysis: the importance of physeal stability. J Bone Joint Surg Am 1993;75(8):1134-40.', pmid: '8354671', doi: '10.2106/00004623-199308000-00002' },
    lim2023: { cite: 'Lim JH, Song H, Kang GR, Kim S, Jung ST. Relationship between slip severity and BMI in patients with slipped capital femoral epiphysis treated with in situ screw fixation. J Pers Med 2023;13(4):604.', pmid: '37108990', doi: '10.3390/jpm13040604' },
    enweluzo2024: { cite: 'Enweluzo GO, Ohadugha AG, Ezenwa-Ahanene IC, Udechukwu OI, Edem UI. Management outcome of congenital talipes equinovarus (clubfoot) using Ponseti protocol at Lagos University Teaching Hospital. J West Afr Coll Surg 2024;14(3):270-4.', pmid: '38988436', doi: '10.4103/jwas.jwas_106_23' },
    paley2000: { cite: 'Paley D, Bhave A, Herzenberg JE, Bowen JR. Multiplier method for predicting limb-length discrepancy. J Bone Joint Surg Am 2000;82(10):1432-46.', pmid: '11057472', doi: '10.2106/00004623-200010000-00010' },
    mills2016: { cite: 'Mills G, Nelson S. An improved spreadsheet for calculating limb length discrepancy and epiphysiodesis timing using the multiplier method. J Child Orthop 2016;10(4):313-9.', pmid: '27357078', doi: '10.1007/s11832-016-0754-4' },
    // Kelly 2008 was not opened: PMID not confirmed, so only the DOI is linked.
    kelly2008: { cite: 'Kelly PM, Dim\u00e9glio A. Lower-limb growth: how predictable are predictions? J Child Orthop 2008;2(6):407-15.', pmid: null, doi: '10.1007/s11832-008-0119-8' },
    goriainov2010: { cite: 'Goriainov V, Judd J, Uglow M. Does the Pirani score predict relapse in clubfoot? J Child Orthop 2010;4(5):439-44.', pmid: '21966308', doi: '10.1007/s11832-010-0287-1' },
  };


  const bool = (v) => v === true;

  /* review:calc-kocher */
  // Kocher 1999: predicted probability of septic arthritis by number of the four predictors present
  const KOCHER_PROB = ['less than 0.2%', '3.0%', '40.0%', '93.1%', '99.6%'];
  // Caird 2006 abstract gives figures for three, four and five factors only
  const CAIRD_PROB = { 3: '83%', 4: '93%', 5: '98%' };
  function kocher(i) {
    const items = [bool(i.fever), bool(i.nonWeightBearing), bool(i.esr40), bool(i.wbc12)];
    const count = items.filter(Boolean).length;
    const out = { count, probability: KOCHER_PROB[count] };
    if (i.crp20 !== undefined) {
      const caird = count + (bool(i.crp20) ? 1 : 0);
      out.cairdCount = caird;
      out.cairdProbability = CAIRD_PROB[caird] ?? null;
    }
    return out;
  }
  /* /review:calc-kocher */

  /* review:calc-ottawa-ankle */
  // Ottawa ankle rules as refined (Stiell 1993), in the wording of Tiemstra 2012
  function ottawaAnkle(i) {
    const unable = bool(i.unableToBearWeight);
    const ankle = bool(i.malleolarPain) && (bool(i.lateralMalleolus) || bool(i.medialMalleolus) || unable);
    const foot = bool(i.midfootPain) && (bool(i.fifthMetatarsalBase) || bool(i.navicular) || unable);
    return { ankleSeries: ankle, footSeries: foot };
  }
  /* /review:calc-ottawa-ankle */

  /* review:calc-ottawa-knee */
  // Ottawa knee rule (Stiell 1995): any one finding
  function ottawaKnee(i) {
    const found = [
      bool(i.age55) && 'aged 55 or over',
      bool(i.fibularHead) && 'tenderness at the head of the fibula',
      bool(i.isolatedPatella) && 'isolated tenderness of the patella',
      bool(i.cannotFlex90) && 'unable to flex to 90 degrees',
      bool(i.unableToBearWeight) && 'unable to bear weight both immediately and in the emergency department (four steps)',
    ].filter(Boolean);
    return { radiography: found.length > 0, found };
  }
  /* /review:calc-ottawa-knee */

  /* review:calc-mess */
  // MESS: points as tabulated by Schiro 2015 (Table 2); threshold from Johansen 1990 (7 or more).
  // Ischaemia points double when ischaemia has lasted more than six hours (Fodor 2012, table of the MESS).
  // Schiro 2015 leaves the doubling out, and Johansen's full text has not been read, so this rule needs sign-off.
  const MESS = {
    energy: { low: 1, medium: 2, high: 3, veryHigh: 4 },
    ischaemia: { perfused: 1, pulseAbsent: 2, coolParalysedInsensate: 3 },
    shock: { sbpAbove90: 0, transient: 1, persistent: 2 },
    age: { under30: 0, from30to50: 1, over50: 2 },
  };
  const MESS_DOUBLE_AFTER_HOURS = 6;
  const MESS_MAX_HOURS = 24;
  function mess(i) {
    const parts = {};
    for (const k of Object.keys(MESS)) {
      if (!(i[k] in MESS[k])) return { complete: false, score: null };
      parts[k] = MESS[k][i[k]];
    }
    const hours = i.ischaemiaHours;
    if (!Number.isInteger(hours) || hours < 0 || hours > MESS_MAX_HOURS) return { complete: false, score: null };
    const doubled = hours > MESS_DOUBLE_AFTER_HOURS;
    if (doubled) parts.ischaemia *= 2;
    const score = parts.energy + parts.ischaemia + parts.shock + parts.age;
    return { complete: true, score, parts, doubled, atOrAboveJohansenThreshold: score >= 7 };
  }
  /* /review:calc-mess */

  /* review:calc-scfe */
  // Southwick slip angle (Lim 2023): head-shaft angle on the frog-leg lateral, minus the opposite normal hip,
  // or minus a 12 degree control angle when both hips have slipped. Mild <30, moderate 30 to 50, severe >50.
  const SOUTHWICK_CONTROL = 12;
  const int = (v) => (Number.isInteger(v) ? v : null);
  function southwick(i) {
    const affected = int(i.affected);
    const reference = i.bilateral === true ? SOUTHWICK_CONTROL : int(i.reference);
    if (affected === null || reference === null || affected < 0 || affected > 90 || reference < 0 || reference > 90) return { valid: false };
    const difference = affected - reference;
    const grade = difference < 0 ? null : difference < 30 ? 'mild' : difference <= 50 ? 'moderate' : 'severe';
    return { valid: true, reference, difference, grade };
  }

  // Loder 1993: unstable if the child cannot bear weight even with crutches
  function loder(i) {
    if (i.canBearWeight !== true && i.canBearWeight !== false) return { stability: null };
    return i.canBearWeight
      ? { stability: 'stable', osteonecrosis: '0 of 25 stable hips (0%)' }
      : { stability: 'unstable', osteonecrosis: '14 of 30 unstable hips (47%)' };
  }
  /* /review:calc-scfe */

  /* review:calc-pirani */
  // Pirani (as described by Enweluzo 2024): six signs, each 0, 0.5 or 1; hindfoot and midfoot 0 to 3; total 0 to 6.
  // Scored in halves internally so totals never carry floating-point error.
  const PIRANI_HINDFOOT = ['posteriorCrease', 'emptyHeel', 'rigidEquinus'];
  const PIRANI_MIDFOOT = ['lateralBorder', 'medialCrease', 'talarHead'];
  const HALVES = { '0': 0, '0.5': 1, '1': 2 };
  function pirani(i) {
    const all = [...PIRANI_HINDFOOT, ...PIRANI_MIDFOOT];
    if (!all.every((k) => String(i[k]) in HALVES)) return { complete: false };
    const sum = (keys) => keys.reduce((a, k) => a + HALVES[String(i[k])], 0) / 2;
    const hindfoot = sum(PIRANI_HINDFOOT), midfoot = sum(PIRANI_MIDFOOT);
    return { complete: true, hindfoot, midfoot, total: hindfoot + midfoot };
  }
  /* /review:calc-pirani */

  /* review:calc-paley */
  // Paley multiplier, congenital LLD only: discrepancy at maturity = current discrepancy x multiplier (Paley 2000 abstract).
  // Monthly multipliers copied verbatim from Mills and Nelson 2016, Table 1 ("from the Multiplier app"), PMC4940249,
  // opened 20 Dec 2026. Index = age in whole months: boys 0 to 204 (17 y 0 m), girls 0 to 168 (14 y 0 m).
  // null: the 12 y 9 m row is absent from the source table for both sexes.
  // Not checked against Paley 2000's own table, which could not be opened. Values approved by the site owner on 20 Dec 2026.
  const PALEY_MONTHS = {
    boys: [
      5.08, 4.93, 4.77, 4.62, 4.47, 4.31, 4.16, 4.01, 3.85, 3.7, 3.55, 3.39, // 0 y
      3.24, 3.19, 3.13, 3.08, 3.02, 2.97, 2.92, 2.86, 2.81, 2.75, 2.7, 2.64, // 1 y
      2.59, 2.56, 2.53, 2.5, 2.47, 2.44, 2.41, 2.38, 2.35, 2.32, 2.29, 2.26, // 2 y
      2.23, 2.21, 2.19, 2.17, 2.15, 2.13, 2.12, 2.1, 2.08, 2.06, 2.04, 2.02, // 3 y
      2.0, 1.99, 1.97, 1.96, 1.94, 1.93, 1.91, 1.9, 1.88, 1.87, 1.85, 1.84, // 4 y
      1.82, 1.81, 1.8, 1.78, 1.77, 1.76, 1.75, 1.73, 1.72, 1.71, 1.7, 1.68, // 5 y
      1.67, 1.66, 1.65, 1.65, 1.64, 1.63, 1.62, 1.61, 1.6, 1.6, 1.59, 1.58, // 6 y
      1.57, 1.56, 1.55, 1.55, 1.54, 1.53, 1.52, 1.51, 1.5, 1.5, 1.49, 1.48, // 7 y
      1.47, 1.46, 1.46, 1.45, 1.44, 1.43, 1.43, 1.42, 1.41, 1.4, 1.4, 1.39, // 8 y
      1.38, 1.37, 1.37, 1.36, 1.36, 1.35, 1.35, 1.34, 1.33, 1.33, 1.32, 1.32, // 9 y
      1.31, 1.3, 1.3, 1.29, 1.29, 1.28, 1.28, 1.27, 1.26, 1.26, 1.25, 1.25, // 10 y
      1.24, 1.24, 1.23, 1.23, 1.22, 1.22, 1.21, 1.21, 1.2, 1.2, 1.19, 1.19, // 11 y
      1.18, 1.18, 1.17, 1.17, 1.16, 1.16, 1.16, 1.15, 1.15, null, 1.14, 1.13, // 12 y
      1.13, 1.13, 1.12, 1.12, 1.11, 1.11, 1.11, 1.1, 1.1, 1.09, 1.09, 1.08, // 13 y
      1.08, 1.08, 1.07, 1.07, 1.07, 1.06, 1.06, 1.06, 1.05, 1.05, 1.05, 1.04, // 14 y
      1.04, 1.04, 1.04, 1.03, 1.03, 1.03, 1.03, 1.02, 1.02, 1.02, 1.02, 1.01, // 15 y
      1.01, 1.01, 1.01, 1.01, 1.01, 1.01, 1.01, 1.0, 1.0, 1.0, 1.0, 1.0, // 16 y
      1.0, // 17 y
    ],
    girls: [
      4.63, 4.49, 4.35, 4.22, 4.08, 3.94, 3.8, 3.66, 3.52, 3.39, 3.25, 3.11, // 0 y
      2.97, 2.92, 2.87, 2.83, 2.78, 2.73, 2.68, 2.63, 2.58, 2.54, 2.49, 2.44, // 1 y
      2.39, 2.36, 2.33, 2.31, 2.28, 2.25, 2.22, 2.19, 2.16, 2.14, 2.11, 2.08, // 2 y
      2.05, 3.03, 2.01, 2.0, 1.98, 1.96, 1.94, 1.92, 1.9, 1.89, 1.87, 1.85, // 3 y
      1.83, 1.82, 1.8, 1.79, 1.77, 1.76, 1.75, 1.73, 1.72, 1.7, 1.69, 1.67, // 4 y
      1.66, 1.65, 1.64, 1.62, 1.61, 1.6, 1.59, 1.57, 1.56, 1.55, 1.54, 1.52, // 5 y
      1.51, 1.5, 1.5, 1.49, 1.48, 1.48, 1.47, 1.46, 1.46, 1.45, 1.44, 1.44, // 6 y
      1.43, 1.42, 1.41, 1.41, 1.4, 1.39, 1.38, 1.37, 1.36, 1.36, 1.35, 1.34, // 7 y
      1.33, 1.32, 1.32, 1.31, 1.31, 1.3, 1.3, 1.29, 1.28, 1.28, 1.27, 1.27, // 8 y
      1.26, 1.25, 1.25, 1.24, 1.24, 1.23, 1.23, 1.22, 1.21, 1.21, 1.2, 1.2, // 9 y
      1.19, 1.19, 1.18, 1.18, 1.17, 1.17, 1.16, 1.16, 1.15, 1.15, 1.14, 1.14, // 10 y
      1.13, 1.13, 1.12, 1.12, 1.11, 1.11, 1.1, 1.1, 1.09, 1.09, 1.08, 1.08, // 11 y
      1.07, 1.07, 1.06, 1.06, 1.06, 1.05, 1.05, 1.05, 1.04, null, 1.04, 1.03, // 12 y
      1.03, 1.03, 1.03, 1.02, 1.02, 1.02, 1.02, 1.01, 1.01, 1.01, 1.01, 1.0, // 13 y
      1.0, // 14 y
    ],
  };
  // Printed values that are not usable. Girls 3 y 1 m is printed as 3.03 between 2.05 and 2.01, an evident misprint;
  // it is kept above exactly as printed and never used.
  const PALEY_UNUSABLE = { boys: [], girls: [37] };
  const PALEY_NO_VALUE = 'no value in source for this month';
  const PALEY_BEYOND = 'beyond table';
  // multiplier at a month index, or null when the source gives no usable value there
  function paleyAt(sex, idx) {
    const t = PALEY_MONTHS[sex];
    if (!t || idx < 0 || idx >= t.length) return null;
    const m = t[idx];
    return m === null || PALEY_UNUSABLE[sex].includes(idx) ? null : m;
  }
  // whole millimetres; multiplying by the multiplier in hundredths keeps x.5 exact
  const paleyMm = (lld, m) => Math.round((lld * Math.round(m * 100)) / 100);
  function paleyCongenital(i) {
    const table = PALEY_MONTHS[i.sex];
    const y = int(i.ageYears), mo = int(i.ageMonths), lld = int(i.lldMm);
    if (!table || y === null || mo === null || lld === null || y < 0 || y > 17 || mo < 0 || mo > 11 || lld < 0 || lld > 200) return { valid: false };
    const idx = y * 12 + mo;
    if (idx >= table.length) return { valid: true, multiplier: null, reason: PALEY_BEYOND };
    const m = paleyAt(i.sex, idx);
    if (m === null) return { valid: true, multiplier: null, reason: PALEY_NO_VALUE };
    return { valid: true, multiplier: m, predictedMm: paleyMm(lld, m) };
  }
  /* /review:calc-paley */

  // Ottawa ankle: the ticked findings that made each series positive (empty when that series is negative)
  function ottawaAnkleReasons(i) {
    const r = ottawaAnkle(i);
    const ticked = (keys) => keys.filter((k) => bool(i[k]));
    return {
      ankle: r.ankleSeries ? ['malleolarPain', ...ticked(['lateralMalleolus', 'medialMalleolus', 'unableToBearWeight'])] : [],
      foot: r.footSeries ? ['midfootPain', ...ticked(['fifthMetatarsalBase', 'navicular', 'unableToBearWeight'])] : [],
    };
  }

  // ---- Practise mode: random cases built only from each calculator's own inputs, answered by its own rule ----
  // mulberry32: small seeded generator, so a seed always gives the same case
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pick = (r, list) => list[Math.floor(r() * list.length)];
  const intIn = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  const coin = (r, p) => r() < p;
  const uniq = (list) => [...new Set(list)];
  // answer plus the nearest other values from an ordered scale (ties broken by the generator), shown in scale order
  function nearest(r, scale, answer, n) {
    const at = scale.indexOf(answer);
    const others = scale.map((v, k) => ({ v, d: Math.abs(k - at), t: r() })).filter((o) => o.v !== answer)
      .sort((a, b) => a.d - b.d || a.t - b.t).slice(0, n - 1).map((o) => o.v);
    const options = scale.filter((v) => v === answer || others.includes(v));
    return { options, answerIndex: options.indexOf(answer) };
  }
  const halves = (lo, hi) => Array.from({ length: (hi - lo) * 2 + 1 }, (_, k) => lo + k / 2);
  const range = (lo, hi) => Array.from({ length: hi - lo + 1 }, (_, k) => lo + k);

  const KOCHER_KEYS = ['fever', 'nonWeightBearing', 'esr40', 'wbc12'];
  const ANKLE_KEYS = ['malleolarPain', 'midfootPain', 'lateralMalleolus', 'medialMalleolus', 'fifthMetatarsalBase', 'navicular', 'unableToBearWeight'];
  const KNEE_KEYS = ['age55', 'fibularHead', 'isolatedPatella', 'cannotFlex90', 'unableToBearWeight'];
  const ANKLE_OPTIONS = ['Neither series', 'Ankle series only', 'Foot series only', 'Ankle and foot series'];
  const KNEE_OPTIONS = ['Yes: the rule is positive', 'No: the rule is negative'];
  const GRADES = ['mild', 'moderate', 'severe'];
  // Paley practice distractors: the same discrepancy times a neighbouring month's multiplier (a year either side first)
  const PALEY_OFFSETS = [-12, 12, -6, 6, -24, 24, -3, 3, -18, 18, -36, 36, -1, 1];
  const scfeLabel = (g, s) => `${g[0].toUpperCase()}${g.slice(1)}, ${s}`;

  // About one case in four is an edge case ("trap"): it sits on a boundary of the rule's own logic,
  // and is still answered by the rule itself.
  const TRAP_RATE = 0.25;
  const CASES = {
    /* review:calc-kocher */
    kocher(r) {
      // edge: only C-reactive protein, which is Caird's fifth factor and not one of Kocher's four
      const trap = coin(r, TRAP_RATE);
      const inputs = {};
      for (const k of [...KOCHER_KEYS, 'crp20']) inputs[k] = trap ? k === 'crp20' : coin(r, 0.5);
      const res = kocher(inputs);
      const variant = pick(r, ['count', 'probability', 'caird']);
      if (variant === 'probability') {
        return { inputs, variant, trap, question: 'What predicted probability of septic arthritis did Kocher\u2019s 1999 cohort give for this child?', ...nearest(r, KOCHER_PROB, res.probability, 4), drivers: KOCHER_KEYS.filter((k) => inputs[k]) };
      }
      if (variant === 'caird') {
        const o = nearest(r, range(0, 5), res.cairdCount, 4);
        return { inputs, variant, trap, question: 'With C-reactive protein counted, how many of Caird\u2019s five factors are present?', options: o.options.map(String), answerIndex: o.answerIndex, drivers: [...KOCHER_KEYS, 'crp20'].filter((k) => inputs[k]) };
      }
      const o = nearest(r, range(0, 4), res.count, 4);
      return { inputs, variant, trap, question: 'How many of Kocher\u2019s four predictors are present?', options: o.options.map(String), answerIndex: o.answerIndex, drivers: KOCHER_KEYS.filter((k) => inputs[k]) };
    },
    /* /review:calc-kocher */
    /* review:calc-ottawa-ankle */
    ottawaAnkle(r) {
      const trap = coin(r, TRAP_RATE);
      const inputs = {};
      for (const k of ANKLE_KEYS) inputs[k] = coin(r, k.endsWith('Pain') ? 0.55 : 0.3);
      if (trap) {
        // edges: tenderness without the zone's pain, or zone pain with only the other zone's tenderness
        const kind = pick(r, ['ankle', 'foot', 'cross']);
        if (kind === 'ankle') { inputs.malleolarPain = false; inputs[pick(r, ['lateralMalleolus', 'medialMalleolus'])] = true; }
        else if (kind === 'foot') { inputs.midfootPain = false; inputs[pick(r, ['fifthMetatarsalBase', 'navicular'])] = true; }
        else {
          inputs.malleolarPain = true;
          inputs.lateralMalleolus = false; inputs.medialMalleolus = false; inputs.unableToBearWeight = false;
          inputs[pick(r, ['fifthMetatarsalBase', 'navicular'])] = true;
        }
      }
      const res = ottawaAnkle(inputs), why = ottawaAnkleReasons(inputs);
      const answerIndex = (res.ankleSeries ? 1 : 0) + (res.footSeries ? 2 : 0);
      return { inputs, trap, question: 'Which series does the rule call for?', options: ANKLE_OPTIONS.slice(), answerIndex, drivers: uniq([...why.ankle, ...why.foot]) };
    },
    /* /review:calc-ottawa-ankle */
    /* review:calc-ottawa-knee */
    ottawaKnee(r) {
      // edge: exactly one finding, which is enough on its own
      const trap = coin(r, TRAP_RATE);
      const inputs = {};
      for (const k of KNEE_KEYS) inputs[k] = trap ? false : coin(r, 0.2);
      if (trap) inputs[pick(r, KNEE_KEYS)] = true;
      const drivers = KNEE_KEYS.filter((k) => inputs[k]);
      return { inputs, trap, question: 'Does the rule call for radiography?', options: KNEE_OPTIONS.slice(), answerIndex: ottawaKnee(inputs).radiography ? 0 : 1, drivers };
    },
    /* /review:calc-ottawa-knee */
    /* review:calc-mess */
    mess(r) {
      // edge: a score of 6 or 7, either side of the threshold of 7 used in Johansen's series
      const trap = coin(r, TRAP_RATE);
      const inputs = {};
      do {
        for (const k of Object.keys(MESS)) inputs[k] = pick(r, Object.keys(MESS[k]));
        inputs.ischaemiaHours = pick(r, [1, 3, 5, 6, 7, 9]);
      } while (trap && ![6, 7].includes(mess(inputs).score));
      const o = nearest(r, range(2, 14), mess(inputs).score, 4);
      return { inputs, trap, question: 'What is the MESS?', options: o.options.map(String), answerIndex: o.answerIndex, drivers: [...Object.keys(MESS), 'ischaemiaHours'] };
    },
    /* /review:calc-mess */
    /* review:calc-scfe */
    scfe(r) {
      // edge: a slip angle of exactly 30 or exactly 50 degrees, the edges of the moderate band
      const trap = coin(r, TRAP_RATE);
      const bilateral = coin(r, 0.25);
      const reference = bilateral ? SOUTHWICK_CONTROL : intIn(r, 0, 20);
      const affected = Math.min(90, reference + (trap ? pick(r, [30, 50]) : intIn(r, 0, 70)));
      const canBearWeight = pick(r, ['yes', 'no']);
      const inputs = bilateral ? { affected, bilateral, canBearWeight } : { affected, reference, bilateral, canBearWeight };
      const grade = southwick({ affected, reference, bilateral }).grade;
      const stab = loder({ canBearWeight: canBearWeight === 'yes' }).stability;
      const other = stab === 'stable' ? 'unstable' : 'stable';
      const g = GRADES.indexOf(grade);
      const near = [g - 1, g + 1].filter((k) => k >= 0 && k < 3).map((k) => GRADES[k]);
      if (near.length === 2 && coin(r, 0.5)) near.reverse();
      const pool = [[grade, other], [near[0], stab], [near[0], other]];
      const order = (a) => GRADES.indexOf(a[0]) * 2 + (a[1] === 'stable' ? 0 : 1);
      const pairs = [[grade, stab], ...pool].sort((a, b) => order(a) - order(b));
      const options = pairs.map(([a, b]) => scfeLabel(a, b));
      return { inputs, trap, question: 'What are the Southwick grade and the Loder stability?', options, answerIndex: options.indexOf(scfeLabel(grade, stab)), drivers: bilateral ? ['affected', 'bilateral', 'canBearWeight'] : ['affected', 'reference', 'canBearWeight'] };
    },
    /* /review:calc-scfe */
    /* review:calc-pirani */
    pirani(r) {
      // edge: a total of 0.5 or 5.5, one half-point from either end of the scale
      const trap = coin(r, TRAP_RATE);
      const signs = [...PIRANI_HINDFOOT, ...PIRANI_MIDFOOT];
      const inputs = {};
      if (trap) {
        const base = pick(r, ['0', '1']);
        for (const k of signs) inputs[k] = base;
        inputs[pick(r, signs)] = '0.5';
      } else for (const k of signs) inputs[k] = pick(r, ['0', '0.5', '1']);
      const o = nearest(r, halves(0, 6), pirani(inputs).total, 4);
      return { inputs, trap, question: 'What is the Pirani total?', options: o.options.map(String), answerIndex: o.answerIndex, drivers: [...PIRANI_HINDFOOT, ...PIRANI_MIDFOOT] };
    },
    /* /review:calc-pirani */
    /* review:calc-paley */
    paley(r) {
      // edge: the last month in the table, where the multiplier is 1.0
      const trap = coin(r, TRAP_RATE);
      for (;;) {
        const sex = pick(r, ['boys', 'girls']);
        const usable = PALEY_MONTHS[sex].map((_, k) => k).filter((k) => paleyAt(sex, k) !== null);
        const idx = trap ? PALEY_MONTHS[sex].length - 1 : pick(r, usable);
        const inputs = { sex, ageYears: Math.floor(idx / 12), ageMonths: idx % 12, lldMm: trap ? intIn(r, 30, 60) : intIn(r, 10, 60) };
        const answer = paleyCongenital(inputs).predictedMm;
        const wrong = [];
        for (const d of PALEY_OFFSETS) {
          const m = paleyAt(sex, idx + d);
          if (m === null) continue;
          const mm = paleyMm(inputs.lldMm, m);
          if (mm !== answer && !wrong.includes(mm)) wrong.push(mm);
          if (wrong.length === 3) break;
        }
        if (wrong.length < 3) continue;
        const nums = [answer, ...wrong].sort((a, b) => a - b);
        return { inputs, trap, question: 'What is the predicted discrepancy at maturity, to the nearest millimetre?', options: nums.map((n) => `${n} mm`), answerIndex: nums.indexOf(answer), drivers: ['sex', 'ageYears', 'ageMonths', 'lldMm'] };
      }
    },
    /* /review:calc-paley */
  };
  const PRACTICE_IDS = Object.keys(CASES);
  function practiceCase(calcId, seed) {
    const make = CASES[calcId];
    if (!make) return null;
    return { calc: calcId, seed: seed >>> 0, ...make(rng(seed)) };
  }

  // ---- Why each practice option is right or wrong, built only from the rule's own logic and the page's labels ----
  const KOCHER_LABEL = { fever: 'history of fever', nonWeightBearing: 'non-weight-bearing', esr40: 'ESR at least 40 mm/h', wbc12: 'white cell count above 12.0 \u00d7 10\u2079/L' };
  const ANKLE_LABEL = { malleolarPain: 'malleolar zone pain', midfootPain: 'midfoot zone pain', lateralMalleolus: 'lateral malleolus tenderness', medialMalleolus: 'medial malleolus tenderness', fifthMetatarsalBase: 'fifth metatarsal base tenderness', navicular: 'navicular tenderness', unableToBearWeight: 'inability to bear weight' };
  const ANKLE_PARTS = {
    ankle: { name: 'ankle series', zone: 'malleolarPain', finds: ['lateralMalleolus', 'medialMalleolus', 'unableToBearWeight'], needs: 'malleolar zone pain plus lateral or medial malleolus tenderness, or inability to bear weight' },
    foot: { name: 'foot series', zone: 'midfootPain', finds: ['fifthMetatarsalBase', 'navicular', 'unableToBearWeight'], needs: 'midfoot zone pain plus tenderness at the fifth metatarsal base or navicular, or inability to bear weight' },
  };
  const MESS_LABEL = {
    energy: { low: 'low', medium: 'medium', high: 'high', veryHigh: 'very high' },
    ischaemia: { perfused: 'perfused', pulseAbsent: 'pulse absent', coolParalysedInsensate: 'cool, paralysed, insensate' },
    shock: { sbpAbove90: 'systolic above 90 mmHg', transient: 'transient hypotension', persistent: 'persistent hypotension' },
    age: { under30: 'under 30', from30to50: '30 to 50', over50: 'over 50' },
  };
  const PIRANI_LABEL = { posteriorCrease: 'posterior crease', emptyHeel: 'empty heel', rigidEquinus: 'rigid equinus', lateralBorder: 'lateral border', medialCrease: 'medial crease', talarHead: 'talar head' };
  const GRADE_BAND = { mild: 'under 30\u00b0', moderate: '30\u00b0 to 50\u00b0', severe: 'over 50\u00b0' };
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const ym = (idx) => `${Math.floor(idx / 12)} y ${idx % 12} m`;
  const dec = (x, dp) => String(Number(x.toFixed(dp)));
  // "<option>: correct. <why>" for the answer, "<option>: <why>" for every other option
  const lines = (c, fn) => c.options.map((o, k) => (k === c.answerIndex ? `${o}: correct. ${fn(o, k, true)}` : `${o}: ${fn(o, k, false)}`));

  // what this case has towards one Ottawa ankle series
  function ankleHas(inputs, part) {
    const zone = bool(inputs[part.zone]);
    const f = part.finds.filter((k) => bool(inputs[k])).map((k) => ANKLE_LABEL[k]);
    if (zone && f.length) return `${ANKLE_LABEL[part.zone]} with ${f.join(' and ')}`;
    if (zone) return `${ANKLE_LABEL[part.zone]} but none of the findings that go with it`;
    if (f.length) return `${f.join(' and ')} but no ${ANKLE_LABEL[part.zone]}`;
    return `no ${ANKLE_LABEL[part.zone]} and none of its findings`;
  }

  const EXPLAIN = {
    /* review:calc-kocher */
    kocher(c) {
      const r = kocher(c.inputs);
      const present = KOCHER_KEYS.filter((k) => bool(c.inputs[k])).map((k) => KOCHER_LABEL[k]);
      const have = present.length ? `Present: ${present.join('; ')}.` : 'None of the four is present.';
      const crp = bool(c.inputs.crp20);
      if (c.variant === 'probability') {
        return lines(c, (o, k, right) => {
          const n = KOCHER_PROB.indexOf(o);
          return right ? `The band for ${plural(n, 'predictor', 'predictors')}. ${have}` : `the band for ${plural(n, 'predictor', 'predictors')}; this case has ${r.count}.`;
        });
      }
      if (c.variant === 'caird') {
        const made = `${plural(r.count, 'Kocher predictor', 'Kocher predictors')} ${crp ? 'plus C-reactive protein above 20 mg/L' : 'and no C-reactive protein above 20 mg/L'}`;
        return lines(c, (o, k, right) => (right ? `${made[0].toUpperCase()}${made.slice(1)}. ${have}` : `this case has ${r.cairdCount}: ${made}.`));
      }
      return lines(c, (o, k, right) => {
        if (right) return `${have}${crp ? ' C-reactive protein is Caird\u2019s fifth factor, not one of Kocher\u2019s four.' : ''}`;
        const extra = crp && Number(o) === r.count + 1 ? ' C-reactive protein is Caird\u2019s fifth factor, not one of Kocher\u2019s four.' : '';
        return `this case has ${r.count} of Kocher\u2019s four predictors.${extra}`;
      });
    },
    /* /review:calc-kocher */
    /* review:calc-ottawa-ankle */
    ottawaAnkle(c) {
      const res = ottawaAnkle(c.inputs);
      const on = { ankle: res.ankleSeries, foot: res.footSeries };
      return lines(c, (o, k, right) => {
        if (right) {
          return ['ankle', 'foot'].map((p) => `${p === 'ankle' ? 'Ankle' : 'Foot'} series ${on[p] ? 'called for' : 'not called for'}: ${ankleHas(c.inputs, ANKLE_PARTS[p])}.`).join(' ');
        }
        const claims = { ankle: (k & 1) === 1, foot: (k & 2) === 2 };
        const why = [];
        for (const p of ['ankle', 'foot']) {
          const part = ANKLE_PARTS[p];
          if (claims[p] && !on[p]) why.push(`the ${part.name} needs ${part.needs}; this case has ${ankleHas(c.inputs, part)}`);
          if (!claims[p] && on[p]) why.push(`the ${part.name} is called for: ${ankleHas(c.inputs, part)}`);
        }
        return `${why.join('; ')}.`;
      });
    },
    /* /review:calc-ottawa-ankle */
    /* review:calc-ottawa-knee */
    ottawaKnee(c) {
      const found = ottawaKnee(c.inputs).found;
      return lines(c, (o, k, right) => {
        const yes = k === 0;
        if (yes) return right ? `Any one finding is enough. Present: ${found.join('; ')}.` : 'the rule needs at least one of the five findings; this case has none.';
        return right ? 'None of the five findings is present.' : `any one finding makes the rule positive. Present: ${found.join('; ')}.`;
      });
    },
    /* /review:calc-ottawa-knee */
    /* review:calc-mess */
    mess(c) {
      const r = mess(c.inputs);
      const keys = Object.keys(MESS);
      const label = (k) => `${MESS_LABEL[k][c.inputs[k]]}${k === 'ischaemia' ? `, ${c.inputs.ischaemiaHours} h${r.doubled ? ', points doubled' : ''}` : ''}`;
      const full = keys.map((k) => `${k} ${r.parts[k]} (${label(k)})`).join(' + ');
      const short = keys.map((k) => `${k} ${r.parts[k]}`).join(' + ');
      const side = (n) => (n >= 7 ? 'at or above' : 'below');
      return lines(c, (o, k, right) => {
        if (right) return `${full[0].toUpperCase()}${full.slice(1)} = ${r.score}, ${side(r.score)} the threshold of 7 used in Johansen\u2019s series.`;
        const n = Number(o);
        const crosses = side(n) !== side(r.score) ? `; ${o} would be ${side(n)} the threshold of 7, and this case is ${side(r.score)} it` : '';
        return `${short} = ${r.score}, not ${o}${crosses}.`;
      });
    },
    /* /review:calc-mess */
    /* review:calc-scfe */
    scfe(c) {
      const i = c.inputs;
      const s = southwick({ affected: i.affected, reference: i.reference, bilateral: i.bilateral });
      const can = i.canBearWeight === 'yes';
      const angle = `${i.affected}\u00b0 \u2212 ${s.reference}\u00b0${i.bilateral ? ' (the 12\u00b0 control angle, as both hips have slipped)' : ''} = ${s.difference}\u00b0`;
      return lines(c, (o, k, right) => {
        if (right) return `Slip angle ${angle}, in the ${GRADE_BAND[s.grade]} band (${s.grade}); the child ${can ? 'can bear weight, so stable' : 'cannot bear weight even with crutches, so unstable'}.`;
        const [g, stab] = o.split(', ');
        const grade = g.toLowerCase();
        const why = [];
        if (grade !== s.grade) why.push(`${grade} is ${GRADE_BAND[grade]}; this slip angle is ${angle}`);
        if ((stab === 'stable') !== can) why.push(stab === 'stable' ? 'stable means the child can bear weight; this child cannot, even with crutches' : 'unstable means the child cannot bear weight even with crutches; this child can');
        return `${why.join('; ')}.`;
      });
    },
    /* /review:calc-scfe */
    /* review:calc-pirani */
    pirani(c) {
      const r = pirani(c.inputs);
      const each = (keys) => keys.map((k) => `${PIRANI_LABEL[k]} ${c.inputs[k]}`).join(', ');
      return lines(c, (o, k, right) => {
        if (right) return `Hindfoot ${r.hindfoot} (${each(PIRANI_HINDFOOT)}) + midfoot ${r.midfoot} (${each(PIRANI_MIDFOOT)}) = ${r.total}.`;
        const n = Number(o);
        const alone = n === r.hindfoot ? ' That is the hindfoot score alone.' : n === r.midfoot ? ' That is the midfoot score alone.' : '';
        return `hindfoot ${r.hindfoot} + midfoot ${r.midfoot} = ${r.total}, not ${o}.${alone}`;
      });
    },
    /* /review:calc-pirani */
    /* review:calc-paley */
    paley(c) {
      const { sex, ageYears, ageMonths, lldMm } = c.inputs;
      const idx = ageYears * 12 + ageMonths;
      const m = paleyAt(sex, idx), mm = paleyMm(lldMm, m);
      const child = sex === 'girls' ? 'girl' : 'boy';
      return lines(c, (o, k, right) => {
        if (right) return `${lldMm} mm \u00d7 ${m.toFixed(2)}, the multiplier for a ${child} of ${ym(idx)}, is ${dec((lldMm * Math.round(m * 100)) / 100, 2)} mm, so ${mm} mm to the nearest millimetre.`;
        const n = parseInt(o, 10);
        for (const d of PALEY_OFFSETS) {
          const j = idx + d, mj = paleyAt(sex, j);
          if (mj !== null && paleyMm(lldMm, mj) === n) return `${lldMm} mm \u00d7 ${mj.toFixed(2)} uses the multiplier for ${ym(j)}; this ${child} is ${ym(idx)}.`;
        }
        return `this ${child}\u2019s multiplier is ${m.toFixed(2)}, which gives ${mm} mm.`;
      });
    },
    /* /review:calc-paley */
  };
  // one short line per option of a practice case; the line for the marked answer says "correct"
  function explainOptions(c) {
    const fn = c && EXPLAIN[c.calc];
    return fn ? fn(c) : [];
  }

  // ---- Epiphysiodesis timing (Mills and Nelson 2016, appendix), congenital discrepancy only. Teaching draft. ----
  // Delta_m = Delta x M; M_eps = (L x M) / (L x M - Delta_m / kappa); kappa as Mills and Nelson give it for the
  // Multiplier and Paley Growth apps. The timing is the first month in the same sex's table whose multiplier is
  // M_eps or less. Uses the same monthly multipliers.
  /* review:calc-epi */
  const EPI_KAPPA = { femur: 0.71, tibia: 0.57, both: 0.67 };
  const EPI_RANGE = { femurMm: [150, 500], tibiaMm: [120, 420] };
  const TINY = 1e-9;
  function epiphysiodesisTiming(i) {
    const base = paleyCongenital(i);
    const physis = i.physis;
    if (!base.valid || !(physis in EPI_KAPPA)) return { valid: false };
    const useF = physis !== 'tibia', useT = physis !== 'femur';
    const inRange = (v, [lo, hi]) => v !== null && v >= lo && v <= hi;
    const femur = int(i.femurMm), tibia = int(i.tibiaMm);
    if ((useF && !inRange(femur, EPI_RANGE.femurMm)) || (useT && !inRange(tibia, EPI_RANGE.tibiaMm))) return { valid: false };
    if (base.multiplier === null) return { valid: true, status: 'noMultiplier', reason: base.reason };
    const M = base.multiplier, hundredths = Math.round(M * 100);
    const lld = i.lldMm, kappa = EPI_KAPPA[physis];
    const lengthMm = (useF ? femur : 0) + (useT ? tibia : 0);
    const out = { valid: true, physis, kappa, multiplier: M, femurMm: useF ? femur : null, tibiaMm: useT ? tibia : null, lengthMm };
    if (lld === 0) return { ...out, status: 'noDiscrepancy' };
    const deltaM = (lld * hundredths) / 100;
    const lm = (lengthMm * hundredths) / 100;
    const share = deltaM / kappa;
    const denominator = lm - share;
    Object.assign(out, { deltaM, lm, share, denominator });
    if (denominator <= 0) return { ...out, status: 'noSolution', mEps: null };
    const mEps = lm / denominator;
    out.mEps = mEps;
    if (mEps > M + TINY) return { ...out, status: 'passed' };
    // usable multipliers never rise with age, so the first match at or after today is the first in the table
    const now = i.ageYears * 12 + i.ageMonths, table = PALEY_MONTHS[i.sex];
    for (let j = now; j < table.length; j++) {
      const m = paleyAt(i.sex, j); // null for a month with no usable value: skipped
      if (m !== null && m <= mEps + TINY) {
        return { ...out, status: 'found', atMonth: j, atYears: Math.floor(j / 12), atMonths: j % 12, atMultiplier: m, monthsFromNow: j - now };
      }
    }
    return { ...out, status: 'notInTable' };
  }
  // Fictional examples for the walk-through. The page offers these and no free entry.
  const EPI_PRESETS = [
    { id: 'a', name: 'Example A', values: { sex: 'boys', ageYears: 8, ageMonths: 0, lldMm: 30, physis: 'femur', femurMm: 330, tibiaMm: 260 } },
    { id: 'b', name: 'Example B', values: { sex: 'girls', ageYears: 9, ageMonths: 0, lldMm: 25, physis: 'both', femurMm: 350, tibiaMm: 280 } },
    { id: 'c', name: 'Example C', values: { sex: 'boys', ageYears: 13, ageMonths: 0, lldMm: 40, physis: 'tibia', femurMm: 430, tibiaMm: 350 } },
  ];
  /* /review:calc-epi */

  // ---- Shareable set-up in the URL hash: #kocher?fever=1&esr40=1 (nothing is stored) ----
  function encodeHash(id, pairs) {
    const q = new URLSearchParams(pairs).toString();
    return `#${id}${q ? `?${q}` : ''}`;
  }
  function parseHash(hash) {
    const m = /^#?([a-z][a-z0-9-]*)(?:\?(.*))?$/i.exec(String(hash || ''));
    if (!m) return null;
    return { id: m[1], params: [...new URLSearchParams(m[2] || '')] };
  }

  const api = { SOURCES, KOCHER_PROB, CAIRD_PROB, MESS, SOUTHWICK_CONTROL, PIRANI_HINDFOOT, PIRANI_MIDFOOT, kocher, ottawaAnkle, ottawaKnee, mess, southwick, loder, pirani, PALEY_MONTHS, PALEY_UNUSABLE, paleyCongenital, ottawaAnkleReasons, PRACTICE_IDS, practiceCase, explainOptions, EPI_KAPPA, EPI_RANGE, EPI_PRESETS, epiphysiodesisTiming, encodeHash, parseHash };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OSG_CALC = Object.freeze(api);
})(typeof window !== 'undefined' ? window : globalThis);
