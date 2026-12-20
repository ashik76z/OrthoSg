'use strict';
// OrthoSG teaching calculators (Batch A and B). Pure functions only: no page, no storage, no network.
// Every threshold and figure here is quoted from a source opened on 19 Dec 2026 (see SOURCES).
// DRAFT FOR CLINICIAN REVIEW. Not for clinical decisions.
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
    schiro2015: { cite: 'Schir\u00f2 GR, Sessa S, Piccioli A, Maccauro G. Primary amputation vs limb salvage in mangled extremity: a systematic review of the current scoring system. BMC Musculoskelet Disord 2015;16:372.', pmid: '26796522', doi: '10.1186/s12891-015-0832-7' },
    bosse2001: { cite: 'Bosse MJ, MacKenzie EJ, Kellam JF, et al. A prospective evaluation of the clinical utility of the lower-extremity injury-severity scores. J Bone Joint Surg Am 2001;83(1):3-14.', pmid: '11205855', doi: '10.2106/00004623-200101000-00002' },
    fagelman2002: { cite: 'Fagelman MF, Epps HR, Rang M. Mangled extremity severity score in children. J Pediatr Orthop 2002;22(2):182-4.', pmid: '11856926', doi: null },
    loder1993: { cite: 'Loder RT, Richards BS, Shapiro PS, Reznick LR, Aronson DD. Acute slipped capital femoral epiphysis: the importance of physeal stability. J Bone Joint Surg Am 1993;75(8):1134-40.', pmid: '8354671', doi: '10.2106/00004623-199308000-00002' },
    lim2023: { cite: 'Lim JH, Song H, Kang GR, Kim S, Jung ST. Relationship between slip severity and BMI in patients with slipped capital femoral epiphysis treated with in situ screw fixation. J Pers Med 2023;13(4):604.', pmid: '37108990', doi: '10.3390/jpm13040604' },
    enweluzo2024: { cite: 'Enweluzo GO, Ohadugha AG, Ezenwa-Ahanene IC, Udechukwu OI, Edem UI. Management outcome of congenital talipes equinovarus (clubfoot) using Ponseti protocol at Lagos University Teaching Hospital. J West Afr Coll Surg 2024;14(3):270-4.', pmid: '38988436', doi: '10.4103/jwas.jwas_106_23' },
    paley2000: { cite: 'Paley D, Bhave A, Herzenberg JE, Bowen JR. Multiplier method for predicting limb-length discrepancy. J Bone Joint Surg Am 2000;82(10):1432-46.', pmid: '11057472', doi: '10.2106/00004623-200010000-00010' },
    mills2016: { cite: 'Mills G, Nelson S. An improved spreadsheet for calculating limb length discrepancy and epiphysiodesis timing using the multiplier method. J Child Orthop 2016;10(4):313-9.', pmid: '27357078', doi: '10.1007/s11832-016-0754-4' },
    goriainov2010: { cite: 'Goriainov V, Judd J, Uglow M. Does the Pirani score predict relapse in clubfoot? J Child Orthop 2010;4(5):439-44.', pmid: '21966308', doi: '10.1007/s11832-010-0287-1' },
  };


  const bool = (v) => v === true;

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

  // Ottawa ankle rules as refined (Stiell 1993), in the wording of Tiemstra 2012
  function ottawaAnkle(i) {
    const unable = bool(i.unableToBearWeight);
    const ankle = bool(i.malleolarPain) && (bool(i.lateralMalleolus) || bool(i.medialMalleolus) || unable);
    const foot = bool(i.midfootPain) && (bool(i.fifthMetatarsalBase) || bool(i.navicular) || unable);
    return { ankleSeries: ankle, footSeries: foot };
  }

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

  // MESS: points as tabulated by Schiro 2015 (Table 2); threshold from Johansen 1990 (7 or more)
  const MESS = {
    energy: { low: 1, medium: 2, high: 3, veryHigh: 4 },
    ischaemia: { perfused: 1, pulseAbsent: 2, coolParalysedInsensate: 3 },
    shock: { sbpAbove90: 0, transient: 1, persistent: 2 },
    age: { under30: 0, from30to50: 1, over50: 2 },
  };
  function mess(i) {
    const parts = {};
    for (const k of Object.keys(MESS)) {
      if (!(i[k] in MESS[k])) return { complete: false, score: null };
      parts[k] = MESS[k][i[k]];
    }
    const score = parts.energy + parts.ischaemia + parts.shock + parts.age;
    return { complete: true, score, parts, atOrAboveJohansenThreshold: score >= 7 };
  }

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

  // Paley multiplier, congenital LLD only: discrepancy at maturity = current discrepancy x multiplier (Paley 2000 abstract).
  // Whole-year multipliers copied from Mills and Nelson 2016, Table 1 ("from the Multiplier app"), opened 19 Dec 2026.
  // UNVERIFIED against Paley 2000's own table, which could not be opened. Girls: Table 1 gives no value after 14.
  const PALEY_MULTIPLIER = {
    boys:  [5.08, 3.24, 2.59, 2.23, 2.00, 1.82, 1.67, 1.57, 1.47, 1.38, 1.31, 1.24, 1.18, 1.13, 1.08, 1.04, 1.01, 1.00],
    girls: [4.63, 2.97, 2.39, 2.05, 1.83, 1.66, 1.51, 1.43, 1.33, 1.26, 1.19, 1.13, 1.07, 1.03, 1.00],
  };
  function paleyCongenital(i) {
    const table = PALEY_MULTIPLIER[i.sex];
    const age = int(i.age), lld = int(i.lldMm);
    if (!table || age === null || lld === null || age < 0 || age > 17 || lld < 0 || lld > 200) return { valid: false };
    const m = table[age];
    if (m === undefined) return { valid: true, multiplier: null };
    return { valid: true, multiplier: m, predictedMm: Math.round(lld * m) };
  }

  const api = { SOURCES, KOCHER_PROB, CAIRD_PROB, MESS, SOUTHWICK_CONTROL, PIRANI_HINDFOOT, PIRANI_MIDFOOT, kocher, ottawaAnkle, ottawaKnee, mess, southwick, loder, pirani, PALEY_MULTIPLIER, paleyCongenital };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OSG_CALC = Object.freeze(api);
})(typeof window !== 'undefined' ? window : globalThis);
