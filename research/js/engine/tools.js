// OrthoSG Research Studio — deterministic tool logic (no network, no storage, no randomness).
import { PATHWAYS } from '../data/pathways.js';

export const byId = (id) => PATHWAYS.find((p) => p.id === id);

/* ---------------- 1. Research Question Builder ---------------- */
export const QTYPES = {
  effect: { label: 'Does an intervention change an outcome?', fw: 'PICO(T)', fields: [['P', 'Population'], ['I', 'Intervention'], ['C', 'Comparator'], ['O', 'Outcome'], ['T', 'Time point']],
    opt: ['T'], template: (f) => `In ${f.P}, does ${f.I}, compared with ${f.C}, change ${f.O}${f.T ? ` at ${f.T}` : ''}?`, path: ['sr', 'retro', 'rct'] },
  association: { label: 'Is an exposure associated with an outcome?', fw: 'PECO', fields: [['P', 'Population'], ['E', 'Exposure'], ['C', 'Comparator (unexposed)'], ['O', 'Outcome'], ['T', 'Time point']],
    opt: ['T'], template: (f) => `Among ${f.P}, is ${f.E}, compared with ${f.C}, associated with ${f.O}${f.T ? ` at ${f.T}` : ''}?`, path: ['retro', 'casecontrol', 'cross'] },
  frequency: { label: 'How common is something?', fw: 'CoCoPop', fields: [['Co', 'Condition'], ['Cx', 'Context and time period'], ['Pop', 'Population']],
    template: (f) => `What is the prevalence or incidence of ${f.Co} among ${f.Pop} in ${f.Cx}?`, path: ['cross', 'retro'] },
  accuracy: { label: 'How accurate is a test?', fw: 'Population, index test, reference standard, target condition', fields: [['P', 'Population with suspected condition'], ['I', 'Index test'], ['R', 'Reference standard'], ['D', 'Target condition']],
    template: (f) => `In ${f.P}, how accurate is ${f.I} compared with ${f.R} for detecting ${f.D}?`, path: ['diagnostic', 'sr'] },
  measurement: { label: 'How reliable is a measurement?', fw: 'Measurement, raters, subjects, property', fields: [['M', 'Measurement'], ['R', 'Raters'], ['S', 'Subjects or images'], ['Pr', 'Property (reliability, agreement)']],
    template: (f) => `What is the ${f.Pr} of ${f.M} between ${f.R} measuring ${f.S}?`, path: ['reliability', 'measurement'] },
  experience: { label: 'What are people’s experiences?', fw: 'SPIDER', fields: [['S', 'Sample'], ['PI', 'Phenomenon of interest'], ['D', 'Design (e.g. interviews)'], ['E', 'Evaluation (what you want to understand)'], ['R', 'Research type']],
    opt: ['D', 'E', 'R'], template: (f) => `How do ${f.S} experience ${f.PI}?`, path: ['qual', 'survey'] },
  scope: { label: 'What evidence exists on a topic?', fw: 'PCC', fields: [['P', 'Population'], ['C1', 'Concept'], ['C2', 'Context']],
    template: (f) => `What evidence exists on ${f.C1} in ${f.P} in ${f.C2}?`, path: ['scoping', 'biblio'] },
  service: { label: 'Are we meeting a standard?', fw: 'Standard, criterion, population', fields: [['S', 'Standard (source)'], ['Cr', 'Measurable criterion'], ['P', 'Population and period']],
    template: (f) => `In ${f.P}, how often is ${f.Cr} met, as required by ${f.S}?`, path: ['audit', 'qi'] },
  ai: { label: 'How good is an AI-generated output?', fw: 'Task, model, inputs, reference standard, outcome', fields: [['T', 'Task'], ['M', 'Model or tool (with version)'], ['In', 'Inputs (question set)'], ['R', 'Reference standard'], ['O', 'Outcome (e.g. accuracy, harm)']],
    template: (f) => `For ${f.In}, how does ${f.M} perform on ${f.T}, judged by ${f.O} against ${f.R}?`, path: ['aieval', 'pem'] }
};

const VAGUE = /\b(outcomes?|results?|better|worse|effective(?:ness)?|good|bad|improve(?:ment|d)?|success(?:ful)?|impact|quality)\b/i;
const CAUSAL = /\b(cause[sd]?|leads? to|reduces?|prevents?|improves?|effect of)\b/i;
const ADULT = /\b(adults?|elderly|older people)\b/i, CHILD = /\b(child(?:ren)?|paediatric|pediatric|adolescents?|infants?|toddlers?)\b/i;
const AGE = /\b(\d+|under|over|aged|age|years?|months?|adolescen|infan|toddler|neonat|school-age)/i;

export function buildQuestion(type, fields) {
  const T = QTYPES[type];
  if (!T) return null;
  const f = {}; const missing = [];
  for (const [k, label] of T.fields) {
    const v = (fields?.[k] || '').trim();
    f[k] = v || ((T.opt || []).includes(k) ? '' : `[${label}]`);
    if (!v && !(T.opt || []).includes(k)) missing.push(label);
  }
  const text = T.template(f);
  const all = Object.values(fields || {}).join(' ');
  const flags = [];
  if (missing.length) flags.push({ sev: 'major', msg: `Missing: ${missing.join(', ')}.` });
  if (type === 'effect' && !(fields?.C || '').trim()) flags.push({ sev: 'major', msg: 'An effect question needs a comparator. Without one, you can describe outcomes but not compare them.' });
  const oField = fields?.O || '';
  if (oField && VAGUE.test(oField) && oField.split(/\s+/).length < 4) flags.push({ sev: 'major', msg: 'The outcome is vague. Name what is measured, how and when (Prompt C3).' });
  if ((type === 'effect' || type === 'association') && !(fields?.T || '').trim()) flags.push({ sev: 'minor', msg: 'No time point. Outcomes at 3 weeks and 2 years can answer different questions.' });
  const pop = fields?.P || fields?.Pop || fields?.S || '';
  if (pop && !AGE.test(pop)) flags.push({ sev: 'minor', msg: 'State the age range or band: paediatric evidence depends on skeletal maturity.' });
  if (ADULT.test(all) && CHILD.test(all)) flags.push({ sev: 'major', msg: 'Adult and paediatric populations are mixed. Decide whether adults are in scope, and plan to report children separately.' });
  if (type !== 'effect' && CAUSAL.test(all)) flags.push({ sev: 'minor', msg: 'Causal wording detected. Unless the design randomises, phrase it as an association.' });
  return { text, framework: T.fw, flags, paths: T.path.map(byId).filter(Boolean) };
}

/* ---------------- 2. Study Design Navigator ---------------- */
export const AIMS = [
  ['known', 'What is already known?', ['sr', 'scoping', 'umbrella', 'biblio']],
  ['frequency', 'How common is something?', ['cross', 'retro', 'prosp']],
  ['association', 'Is there an association?', ['retro', 'casecontrol', 'cross', 'prosp']],
  ['effect', 'Does an intervention change outcomes?', ['sr', 'retro', 'rct', 'pilot', 'qi']],
  ['accuracy', 'How accurate is a test?', ['diagnostic', 'sr']],
  ['reliability', 'How reliable is a measurement?', ['reliability', 'measurement']],
  ['experience', 'What are people’s experiences?', ['qual', 'survey', 'mixed']],
  ['improve', 'Can a service be improved?', ['audit', 'qi', 'mixed']],
  ['ai', 'How reliable is an AI-generated answer?', ['aieval', 'pem']],
  ['materials', 'How good is information for families?', ['pem', 'ohi']],
  ['case', 'Is there an unusual case or technique to share?', ['casereport', 'technique']],
  ['consensus', 'What do experts agree on?', ['delphi', 'scoping']],
  ['predict', 'Can we predict an outcome?', ['prediction', 'retro']]
];
export const NAV_Q = {
  data: ['What data could you use?', [['records', 'Existing clinical records or images'], ['new', 'New data I would collect'], ['literature', 'Published literature only'], ['views', 'People’s views or experiences'], ['online', 'Public online content or AI outputs']]],
  months: ['How long do you have?', [['3', 'About 3 months'], ['6', 'About 6 months'], ['12', '12 months or more']]],
  participants: ['Can you recruit participants?', [['yes', 'Yes, with support'], ['no', 'No'], ['na', 'Not needed']]],
  stats: ['Statistical support?', [['yes', 'A statistician is available'], ['some', 'Some advice'], ['no', 'None']]],
  approvals: ['Approvals within your time?', [['likely', 'Probably manageable'], ['unsure', 'Not sure'], ['unlikely', 'Unlikely in time']]],
  rare: ['Is the outcome rare?', [['no', 'No or not applicable'], ['yes', 'Yes, rare']]]
};
const NEEDS_PEOPLE = new Set(['prosp', 'rct', 'pilot', 'qual', 'survey', 'delphi', 'meded', 'mixed']);
const NEEDS_PATIENT_DATA = new Set(['retro', 'prosp', 'casecontrol', 'diagnostic', 'rct', 'pilot', 'casereport', 'technique', 'prediction', 'cross', 'audit', 'qi', 'qual', 'measurement']);
const LONG = new Set(['rct', 'prosp', 'prediction', 'mixed', 'pilot']);
const STATS_HEAVY = new Set(['prediction', 'casecontrol', 'measurement', 'diagnostic', 'rct']);
const LIT_ONLY = new Set(['sr', 'scoping', 'umbrella', 'biblio']);
const ONLINE = new Set(['aieval', 'pem', 'ohi']);
const VIEWS = new Set(['qual', 'survey', 'delphi', 'mixed', 'meded']);

export function navigate(a) {
  const aim = AIMS.find((x) => x[0] === a.aim);
  if (!aim) return null;
  const cands = aim[2].map((id, order) => ({ p: byId(id), order, issues: [] }));
  for (const c of cands) {
    const id = c.p.id;
    if (a.data === 'literature' && !LIT_ONLY.has(id)) c.issues.push({ hard: true, t: 'Needs data beyond the published literature.' });
    if (a.data === 'online' && !ONLINE.has(id) && !LIT_ONLY.has(id)) c.issues.push({ hard: true, t: 'Needs clinical or participant data, not online content.' });
    if (a.data === 'views' && !VIEWS.has(id) && !LIT_ONLY.has(id)) c.issues.push({ hard: false, t: 'Usually uses measured data rather than views.' });
    if (a.data === 'records' && NEEDS_PEOPLE.has(id) && id !== 'mixed') c.issues.push({ hard: false, t: 'Normally needs newly collected data, not existing records.' });
    if (a.participants === 'no' && NEEDS_PEOPLE.has(id)) c.issues.push({ hard: true, t: 'Requires recruiting participants.' });
    if (a.months === '3' && LONG.has(id)) c.issues.push({ hard: true, t: 'Rarely completed within 3 months.' });
    if (a.months === '3' && (id === 'sr' || id === 'qual' || id === 'umbrella')) c.issues.push({ hard: false, t: 'Tight in 3 months; narrow the scope.' });
    if (a.months === '6' && LONG.has(id)) c.issues.push({ hard: false, t: 'Usually longer than 6 months unless joining an existing study.' });
    if (a.stats === 'no' && STATS_HEAVY.has(id)) c.issues.push({ hard: false, t: 'Needs statistical support you do not yet have.' });
    if (a.approvals === 'unlikely' && NEEDS_PATIENT_DATA.has(id)) c.issues.push({ hard: true, t: 'Depends on approvals you think are unlikely in time.' });
    if (a.approvals === 'unsure' && NEEDS_PATIENT_DATA.has(id)) c.issues.push({ hard: false, t: 'Depends on approvals: confirm the route early.' });
    if (a.rare === 'yes' && id === 'casecontrol') c.order -= 2;
    if (a.rare === 'yes' && (id === 'cross' || id === 'prosp')) c.issues.push({ hard: false, t: 'A rare outcome gives few events in a cohort or snapshot.' });
  }
  const rank = (c) => c.issues.filter((i) => i.hard).length * 100 + c.issues.length * 10 + c.order;
  const sorted = [...cands].sort((x, y) => rank(x) - rank(y));
  const still = [];
  for (const [k, [q]] of Object.entries(NAV_Q)) if (!a[k]) still.push(q);
  return {
    aim: aim[1],
    ranked: sorted.map((c) => ({ id: c.p.id, name: c.p.name, kind: c.p.kind, why: c.p.choose, avoid: c.p.avoid, issues: c.issues.map((i) => i.t), blocked: c.issues.some((i) => i.hard), next: c.p.next })),
    still,
    note: 'Recommendations follow explicit rules about your answers, not a score. Discuss the result with your supervisor.'
  };
}

/* ---------------- 3. Adaptive research planner ---------------- */
export const PHASES = [['q', 'Question and search'], ['p', 'Protocol'], ['w', 'Approvals (your estimate)'], ['d', 'Data collection or extraction'], ['a', 'Analysis'], ['x', 'Writing and checks']];
export const EXPERIENCE = { first: { label: 'First project', factor: 1.3 }, some: { label: 'Some experience', factor: 1 }, experienced: { label: 'Experienced', factor: 0.85 } };
export const SLACK = 0.85; // the plan aims to use at most 85% of the available weeks, leaving slack (a planning assumption)

export function addDays(date, days) { const d = new Date(date.getTime()); d.setUTCDate(d.getUTCDate() + Math.round(days)); return d; }
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fmt = (d) => `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`;

export function plan({ path, months = 6, hours = 6, start, wait = 0, experience = 'some', scale = 1 }) {
  const P = byId(path);
  if (!P) return null;
  const h = Math.max(1, Number(hours) || 1);
  const f = (EXPERIENCE[experience] || EXPERIENCE.some).factor * (Number(scale) || 1);
  const begin = start instanceof Date && !isNaN(start) ? start : new Date(Date.UTC(2027, 0, 4));
  const w = Math.max(0, Number(wait) || 0);
  const phases = []; let t = 0; const hrs = {};
  for (const [k, label] of PHASES) {
    let weeks;
    if (k === 'w') weeks = w;
    else { hrs[k] = Math.round((P.effort[k] || 0) * f); weeks = hrs[k] / h; }
    phases.push({ k, label, startW: t, endW: t + weeks, weeks, hours: k === 'w' ? null : hrs[k] });
    t += weeks;
  }
  const total = t;
  const avail = months * 52 / 12;
  const ratio = total / avail;
  const verdict = ratio <= SLACK ? 'fits' : ratio <= 1 ? 'tight' : 'exceeds';
  const at = (wk) => fmt(addDays(begin, wk * 7));
  const G = (key) => phases.find((p) => p.k === key).endW;
  const gates = [
    { g: 'Gate 1', title: 'Is the question worth asking?', w: G('q') },
    { g: 'Gate 2', title: 'Can we start collecting data?', w: G('w') },
    { g: 'Gate 3', title: 'Do the numbers hold up?', w: G('a') },
    { g: 'Gate 4', title: 'Is it ready to send?', w: G('x') }
  ].map((x) => ({ ...x, date: at(x.w) }));
  const advice = [];
  if (verdict !== 'fits') {
    advice.push('Narrow the question (one primary outcome, one comparison).');
    if (P.effort.d > 40) advice.push('Reduce data burden: fewer variables, a shorter period, or a co-extractor.');
    advice.push('Ask whether you can join an existing project rather than start a new one.');
  }
  if (!w && NEEDS_PATIENT_DATA.has(P.id)) advice.push('Approval wait is set to zero. Ask your supervisor for a realistic estimate and enter it.');
  return {
    path: P.name, phases: phases.map((p) => ({ ...p, start: at(p.startW), end: at(p.endW) })), gates,
    totalWeeks: Math.round(total * 10) / 10, availableWeeks: Math.round(avail * 10) / 10, verdict, advice,
    assumptions: [`Effort hours per phase are illustrative for a ${P.name.toLowerCase()} and scaled by ${f.toFixed(2)} for experience and your adjustment.`,
      `${h} hours per week, every week. Exams and leave are not modelled.`, `Approval wait: ${w ? `${w} weeks (your estimate)` : 'not entered'}. While waiting you can search, draft the Introduction and pilot forms, but not access restricted data.`,
      `"Fits" means the plan uses no more than ${Math.round(SLACK * 100)}% of your time, leaving slack.`]
  };
}

/* ---------------- 5. Evidence Matrix Builder ---------------- */
export const MATRICES = {
  intervention: ['Study ID (author year)', 'DOI or PMID (only if verified)', 'Design', 'Country and setting', 'Population (age range; skeletal maturity)', 'Paediatric data separable? (Y/N)', 'N patients (N limbs)', 'Intervention', 'Comparator', 'Outcome and definition', 'Time point', 'Result as reported (effect, CI)', 'Unit of analysis', 'Risk of bias tool and judgement', 'Funding and conflicts', 'Applicability notes', 'Extractor and verifier', 'Verification status (Verified / Abstract-only / [VERIFY])'],
  prognosis: ['Study ID', 'DOI or PMID (verified)', 'Design', 'Population', 'Prognostic factor and measurement', 'Outcome and definition', 'Follow-up', 'Adjusted estimate (CI) and covariates', 'Unadjusted estimate', 'Missing data handling', 'Risk of bias judgement', 'Applicability', 'Verification status'],
  diagnostic: ['Study ID', 'DOI or PMID (verified)', 'Design and sampling', 'Population and setting', 'Index test and threshold', 'Reference standard', 'Target condition', 'TP', 'FP', 'FN', 'TN', 'Flow and timing issues', 'QUADAS-3 domain judgements', 'Verification status'],
  qualitative: ['Study ID', 'DOI or PMID (verified)', 'Methodological approach', 'Participants and sampling', 'Data collection', 'Analysis method', 'Key findings (authors’ interpretation)', 'Illustrative quote location (page)', 'Reflexivity reported?', 'Appraisal judgement', 'Verification status'],
  ai: ['Study ID', 'DOI or PMID (verified)', 'Model and version', 'Access date and settings', 'Task', 'Input set and source', 'Reference standard', 'Raters (number, blinding)', 'Outcome metrics', 'Harm assessment', 'Variability handling', 'Results as reported', 'Reporting guideline used', 'Verification status'],
  scoping: ['Source ID', 'Source type', 'Year', 'Country', 'Population', 'Concept details', 'Context', 'Methods used', 'Key findings relevant to review question', 'Gaps noted by authors', 'Charting by and checked by']
};
export const toCSV = (cols) => cols.map((c) => `"${c.replace(/"/g, '""')}"`).join(',') + '\r\n';

/* ---------------- 6. Statistical Planning Assistant ---------------- */
export const STAT_Q = {
  aim: ['What is the analysis for?', [['describe', 'Describe or estimate (e.g. a proportion)'], ['compare', 'Compare groups'], ['associate', 'Estimate an association adjusted for confounders'], ['agree', 'Agreement or reliability'], ['accuracy', 'Diagnostic accuracy'], ['predict', 'Predict individual risk'], ['change', 'Change over time or before–after']]],
  outcome: ['Primary outcome type', [['continuous', 'Continuous (e.g. angle, score)'], ['binary', 'Binary (yes/no)'], ['ordinal', 'Ordinal (e.g. grade)'], ['count', 'Count'], ['time', 'Time to event'], ['category', 'Categorical (unordered)']]],
  dependence: ['Are observations independent?', [['independent', 'Yes, one per patient'], ['bilateral', 'Some patients contribute two limbs'], ['repeated', 'Repeated measures over time'], ['paired', 'Paired (same patient, two conditions)'], ['clustered', 'Clustered (by surgeon, centre or group)']]],
  size: ['Expected size', [['small', 'Small or very few events'], ['moderate', 'Moderate'], ['unknown', 'Unknown']]]
};

export function statPlan({ aim, outcome, dependence, size }) {
  if (!aim || !outcome) return null;
  const req = []; const assumptions = []; const report = []; const flags = []; const options = [];
  const dep = dependence || 'independent';
  const effectFor = { continuous: 'mean difference', binary: 'risk difference or ratio, or odds ratio', ordinal: 'proportional odds or median difference', count: 'rate ratio', time: 'hazard ratio and survival curves', category: 'proportions by category' };
  if (aim === 'describe') { options.push(outcome === 'binary' ? 'Proportion with a confidence interval (choose an interval method suited to small samples if needed).' : outcome === 'continuous' ? 'Mean (SD) or median (IQR), chosen by distribution and purpose, with a confidence interval for the key estimate.' : 'Counts and proportions with confidence intervals.'); report.push('The estimate with its 95% confidence interval and the denominator.'); }
  if (aim === 'compare' || aim === 'change') { options.push(`An estimate of the ${effectFor[outcome] || 'difference'} with a confidence interval, using a method that matches the design and dependence. The test is secondary to the estimate.`); report.push('Effect size and 95% CI in each group, not only a p-value.'); }
  if (aim === 'associate') { options.push(`Regression appropriate to the outcome (${outcome === 'continuous' ? 'linear' : outcome === 'binary' ? 'logistic or log-binomial' : outcome === 'time' ? 'Cox or other survival model' : outcome === 'count' ? 'Poisson or negative binomial' : outcome === 'ordinal' ? 'ordinal logistic' : 'multinomial'}), with adjustment variables chosen in advance from a causal diagram.`); req.push('A pre-specified list of confounders with reasons, not variables selected by p-values.'); flags.push('Multivariable modelling: involve a statistician.'); }
  if (aim === 'agree') { options.push(outcome === 'continuous' ? 'ICC (state model, type and definition), Bland–Altman limits of agreement and standard error of measurement.' : 'Kappa (weighted for ordinal), with percentage agreement and attention to prevalence effects.'); report.push('Coefficient with 95% CI and all model choices (GRRAS).'); }
  if (aim === 'accuracy') { options.push('Sensitivity and specificity with confidence intervals from a 2×2 table; predictive values only with the prevalence they apply to.'); report.push('STARD flow diagram and the 2×2 table.'); }
  if (aim === 'predict') { options.push('Prediction model development or validation using prediction-specific methods (discrimination, calibration, clinical utility).'); flags.push('Prediction modelling: statistician-led; sample size needs prediction-specific methods.'); }
  if (dep === 'bilateral') { req.push('Decide the unit of analysis (patients or limbs) and handle within-patient correlation, for example one limb per patient by a pre-specified rule or a clustered model.'); flags.push('Bilateral data: confirm approach with a statistician.'); }
  if (dep === 'repeated') { req.push('Use a method for repeated measures (for example mixed-effects models) rather than separate tests at each time point.'); flags.push('Repeated measures: statistician input.'); }
  if (dep === 'paired') req.push('Use paired methods that analyse within-patient differences.');
  if (dep === 'clustered') { req.push('Account for clustering (by surgeon, centre or group) with cluster-robust or multilevel methods.'); flags.push('Clustered data: statistician input.'); }
  if (size === 'small') { req.push('With few events, avoid models with many covariates; consider exact or penalised methods and report imprecision honestly.'); flags.push('Small samples or few events: discuss with a statistician before modelling.'); }
  assumptions.push('Choose methods from the design, the question and the data structure. Do not choose them from a normality test or the variable type alone.');
  if (outcome === 'continuous') assumptions.push('Check the distribution of residuals or differences, not just the raw variable; consider transformation or robust methods if needed.');
  assumptions.push('Plan missing data handling and sensitivity analyses before seeing results.');
  assumptions.push('Distinguish clinical importance (for example, a minimal important difference from the literature) from statistical significance.');
  if (aim !== 'describe') assumptions.push('If you test several outcomes or subgroups, plan how multiplicity will be handled or labelled exploratory.');
  const sampleInputs = { describe: ['Expected proportion or SD', 'Required precision (CI width)'], compare: ['Baseline risk or SD', 'Smallest important difference', 'Alpha and power', 'Allocation ratio'], associate: ['Expected events', 'Number of parameters', 'Outcome prevalence'], agree: ['Expected coefficient', 'Number of raters and repeats', 'Required precision'], accuracy: ['Expected sensitivity and specificity', 'Prevalence', 'Required precision'], predict: ['Outcome prevalence', 'Number of candidate predictors', 'Expected model performance'], change: ['SD of change', 'Correlation between time points', 'Smallest important change'] }[aim] || [];
  return { options, req, assumptions, report: report.length ? report : ['Estimates with confidence intervals and denominators.'], flags, sampleInputs, prompts: ['L1', 'K1', aim === 'agree' ? 'L4' : dep !== 'independent' ? 'L2' : 'L3', 'W3'] };
}

/* ---------------- 7. Reviewer 2 Simulator ---------------- */
export const R2_FEATURES = [
  ['outcome', 'Primary outcome defined operationally (what, how, when, by whom)', '*'],
  ['comparator', 'Comparison group clearly defined', ['retro', 'prosp', 'casecontrol', 'rct', 'pilot', 'meded', 'sr']],
  ['confounders', 'Confounders listed in advance with reasons', ['retro', 'prosp', 'casecontrol', 'cross']],
  ['size', 'Sample size or precision justified with sourced assumptions', '*'],
  ['missing', 'Missing data plan', ['retro', 'prosp', 'casecontrol', 'cross', 'survey', 'rct', 'meded']],
  ['dependence', 'Bilateral, repeated or clustered data handled', ['retro', 'prosp', 'reliability', 'rct', 'meded', 'diagnostic']],
  ['blind', 'Outcome assessment or rating blinded', ['retro', 'prosp', 'diagnostic', 'reliability', 'aieval', 'pem', 'ohi', 'rct', 'meded']],
  ['reference', 'Reference standard applied to all and defined', ['diagnostic', 'aieval', 'pem']],
  ['protocol', 'Protocol registered or archived before data', ['sr', 'umbrella', 'rct', 'prosp', 'scoping']],
  ['twoReviewers', 'Two independent reviewers for screening and extraction', ['sr', 'scoping', 'umbrella']],
  ['rob', 'Design-appropriate risk-of-bias tool', ['sr', 'umbrella']],
  ['versions', 'Model versions, dates and settings recorded; prompts fixed', ['aieval', 'pem']],
  ['raters', 'More than one rater with agreement reported', ['aieval', 'pem', 'ohi', 'reliability', 'qual']],
  ['consent', 'Consent and image de-identification documented', ['casereport', 'technique']],
  ['standard', 'Audit standard and target taken from a cited source', ['audit', 'qi']],
  ['sampling', 'Reproducible sampling frame and response rate', ['survey', 'cross', 'ohi']],
  ['reflexivity', 'Methodological approach and reflexivity described', ['qual', 'mixed']],
  ['guideline', 'Reporting guideline identified', '*']
];
const OBJ = {
  outcome: ['major', 'The primary outcome is not defined precisely enough to be reproduced, so results cannot be compared or replicated.', 'Write an operational definition with timing and assessor (Prompt C3).'],
  comparator: ['major', 'Without a clearly defined comparison group, differences cannot be attributed to the exposure or intervention.', 'Define the comparator and how it was chosen.'],
  confounders: ['major', 'Confounding by indication is likely: treatment choice probably reflected severity, which also affects outcome.', 'Pre-specify confounders from a causal diagram; acknowledge unmeasured ones.'],
  size: ['major', 'There is no justification that the sample is large enough to answer the question with useful precision.', 'Report the assumptions and the precision achievable (Prompts K1, K2).'],
  missing: ['major', 'Missing data may be related to the outcome; excluding incomplete cases may bias results.', 'Describe missingness and plan sensitivity analyses (Prompt L3).'],
  dependence: ['major', 'Observations from the same patient, rater or cluster are treated as independent, which understates uncertainty.', 'Choose the unit of analysis and a method that accounts for correlation (Prompt L2).'],
  blind: ['minor', 'Unblinded assessment risks information bias.', 'Blind assessors to group or source, or explain why not.'],
  reference: ['major', 'The reference standard is unclear or not applied to everyone, risking verification bias.', 'Define the reference standard and its application.'],
  protocol: ['minor', 'Without a protocol registered or archived in advance, readers cannot judge selective reporting.', 'Register or archive the protocol before data collection.'],
  twoReviewers: ['major', 'Single-reviewer screening and extraction increases errors and missed studies.', 'Use two independent reviewers or verify a stated sample.'],
  rob: ['major', 'Risk of bias is not assessed with a design-appropriate tool, so conclusions may overstate certainty.', 'Use RoB 2, ROBINS-I V2 or QUADAS-3 as appropriate.'],
  versions: ['major', 'Model versions, dates and prompts are not fixed or recorded, so the study cannot be reproduced.', 'Record versions, dates and settings; archive prompts and outputs (Prompt H3).'],
  raters: ['major', 'A single rater’s judgements are not shown to be reproducible.', 'Use at least two raters and report agreement (Prompt L4).'],
  consent: ['major', 'Consent and de-identification are not documented.', 'Document consent and check images (Prompt I2).'],
  standard: ['major', 'The audit target has no cited source, so "compliance" cannot be interpreted.', 'Use the standard’s own target or document team agreement (Prompt H4).'],
  sampling: ['major', 'The sampling frame and response rate are unclear, so representativeness cannot be judged.', 'Define the frame, denominator and non-response.'],
  reflexivity: ['minor', 'The methodological approach and the researchers’ position are not described.', 'State the approach and a reflexivity statement (Prompt H5).'],
  guideline: ['minor', 'No reporting guideline is named, so completeness of reporting is hard to judge.', 'Identify the guideline in the registry on this page.']
};

export function reviewer2(path, ticked) {
  const P = byId(path); if (!P) return null;
  const set = new Set(ticked || []);
  const applicable = R2_FEATURES.filter(([, , paths]) => paths === '*' || paths.includes(path));
  const missing = applicable.filter(([k]) => !set.has(k)).map(([k]) => ({ key: k, sev: OBJ[k][0], objection: OBJ[k][1], preempt: OBJ[k][2] }));
  missing.sort((a, b) => (a.sev === b.sev ? 0 : a.sev === 'major' ? -1 : 1));
  const inherent = P.biases.map((b) => `Expect questions about ${b.charAt(0).toLowerCase() + b.slice(1)}.`);
  const majors = missing.filter((m) => m.sev === 'major').length;
  const verdict = majors >= 3 ? 'Likely verdict: major revision or rejection until the major issues are addressed.' : majors >= 1 ? 'Likely verdict: major revision.' : missing.length ? 'Likely verdict: minor revision.' : 'No checklist gaps. A real reviewer may still raise the inherent limitations below.';
  return { applicable: applicable.map(([k, label]) => ({ key: k, label })), objections: missing, inherent, verdict };
}

/* ---------------- 8. Manuscript Readiness Checker ---------------- */
export const READINESS = [
  ['numbers', 'Every number in text, tables, figures and abstract matches the software output', true],
  ['refs', 'Every reference opened and confirmed to support its claim (Prompt P1, P3)', true],
  ['ids', 'No identifiable information in text, tables, figures, metadata or supplementary files', true],
  ['approvals', 'Approvals, consent decisions and registrations documented as applicable', true],
  ['ai', 'AI use logged and disclosed according to the journal’s current policy', true],
  ['checklist', 'Reporting checklist completed with page numbers', false],
  ['flow', 'Flow diagram counts reconcile (Prompt O3)', false],
  ['limits', 'Limitations state the likely direction and importance of bias', false],
  ['claims', 'Conclusion matches the design (no causal claims from observational data)', true],
  ['authors', 'All authors meet authorship criteria and approved the final version', true],
  ['instructions', 'Journal instructions checked against the manuscript (Prompt Q2)', false],
  ['figures', 'Figures legible, accessible and de-identified', false]
];
export function readiness(status) {
  const open = READINESS.filter(([k]) => status?.[k] !== 'yes').map(([k, label, critical]) => ({ k, label, critical, state: status?.[k] || 'no' }));
  const crit = open.filter((x) => x.critical);
  return { open, critical: crit, ready: open.length === 0, message: open.length === 0 ? 'All items confirmed. Ask your supervisor for a final read.' : crit.length ? `${crit.length} critical item${crit.length > 1 ? 's' : ''} unresolved. Do not submit yet.` : `${open.length} item${open.length > 1 ? 's' : ''} to finish before submission.` };
}

/* ---------------- 9. Supervisor Meeting Builder ---------------- */
export const MEETING = {
  stages: ['Choosing a question', 'Protocol and approvals', 'Searching or data collection', 'Analysis', 'Writing', 'Submission or revision'],
  blockers: ['Waiting for an approval decision', 'Unsure about the method', 'Data are incomplete or inconsistent', 'Need statistical advice', 'Behind schedule', 'Unsure about authorship or roles', 'Unsure whether an AI use is allowed'],
  decisions: ['Agree the final research question', 'Agree the primary outcome definition', 'Agree the unit of analysis', 'Agree adjustment variables', 'Approve the protocol for submission', 'Agree the target journal', 'Agree a revised timeline']
};
export function meetingAgenda({ stage, done = [], blockers = [], decisions = [], note = '', minutes = 30 }) {
  const items = [];
  if (decisions.length) items.push(['Decisions needed', decisions]);
  if (blockers.length) items.push(['Blockers', blockers]);
  if (done.length) items.push(['Progress since last meeting', done]);
  const t = Math.max(15, Number(minutes) || 30);
  const lines = [`SUPERVISION MEETING: ${stage || '[stage]'} (${t} minutes)`, ''];
  let n = 1;
  for (const [h, list] of items) { lines.push(`${n++}. ${h}`); list.forEach((x) => lines.push(`   - ${x}`)); }
  if (note) { lines.push(`${n++}. Other`); lines.push(`   - ${note}`); }
  lines.push(`${n++}. Actions: owner, due date, evidence of completion`);
  lines.push('', 'NOTES TEMPLATE', 'Decision | Owner | Due | Evidence of completion', '— | — | — | —');
  return lines.join('\n');
}
