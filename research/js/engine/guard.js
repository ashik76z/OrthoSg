// OrthoSG deterministic identifier guard. Runs before any copy or export of user-completed text.
// Reports categories and counts only: matched values are never returned, echoed, logged or stored.
// Automated detection cannot guarantee anonymisation; the page says so wherever this runs.

const MONTHS = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';
// Whole month names or the usual short forms only, for the looser date forms below ("3 decades 20" is not a date).
const MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

// Normalise look-alike characters and separators so spacing and punctuation variants are caught.
export function normalise(text) {
  return String(text ?? '')
    .normalize('NFKC')
    .replace(/[​-‍⁠﻿­]/g, '')        // zero-width and soft hyphen
    .replace(/[‐-―−﹘﹣－]/g, '-')  // dash variants
    .replace(/[  -   　]/g, ' ');  // space variants
}

// Words that follow a label but are not names (avoid flagging "Patient: children under 15").
const NOT_NAMES = new Set(['children', 'child', 'adolescents', 'adolescent', 'infants', 'infant', 'adults', 'none', 'unknown', 'na', 'n', 'male', 'female',
  'boy', 'girl', 'age', 'aged', 'population', 'group', 'cohort', 'information', 'education', 'experience', 'experiences', 'reported', 'outcome', 'outcomes',
  'level', 'safety', 'consent', 'parents', 'families', 'family', 'the', 'a', 'an', 'not', 'to', 'tbc', 'tbd', 'anonymised', 'deidentified', 'de']);
const GENERIC = new Set(['a', 'an', 'the', 'at', 'local', 'his', 'her', 'their', 'any', 'my', 'our', 'in', 'of', 'from', 'to', 'attends', 'attending', 'same', 'one', 'each', 'every', 'government', 'public', 'private', 'mainstream', 'special', 'neighbourhood']);

const SEP = '[\\s.\\-/_]?';
const RULES = [
  { type: 'NRIC', label: 'NRIC/FIN', re: new RegExp(`(?<![a-z0-9])[stfgm]${SEP}(?:\\d${SEP}){6}\\d${SEP}[a-z](?![a-z0-9])`, 'gi') },
  { type: 'NRIC', label: 'NRIC/FIN', re: /(?<![a-z0-9])[stfgm]?[x*]{3,5}\d{3}[a-z](?![a-z0-9])|\b(?:nric|fin|ic)\s?(?:no\.?|number)?\s*[:#-]?\s*\d{3}[a-z]\b/gi },
  { type: 'EMAIL', label: 'Email address', re: /[\w.+-]+\s?(?:@|\(at\)|\[at\])\s?[\w-]+(?:\.[\w-]+)+/gi },
  { type: 'PHONE', label: 'Telephone number', re: /(?<![\w+])\+\d{1,3}[\s.\-]?\d(?:[\s.\-]?\d){6,11}(?!\d)|(?<!\d)(?:\+?\s?65[\s.\-]?)?[3689]\d{3}[\s.\-]?\d{4}(?!\d)/g },
  { type: 'DOB', label: 'Date of birth', re: new RegExp(`\\b(?:d\\.?\\s?o\\.?\\s?b\\.?|date\\s+of\\s+birth|born(?:\\s+on)?|birth\\s?date)\\b[\\s:,-]*(?:\\d{1,4}[\\s./-]\\d{1,2}[\\s./-]\\d{1,4}|\\d{1,2}(?:st|nd|rd|th)?\\s${MONTHS}\\s?\\d{2,4}|${MONTHS}\\s\\d{1,2},?\\s\\d{2,4})?`, 'gi') },
  { type: 'DATE', label: 'Exact calendar date', re: new RegExp(`\\b\\d{1,2}[./-]\\d{1,2}[./-](?:19|20)?\\d{2}\\b|\\b(?:19|20)\\d{2}-\\d{1,2}-\\d{1,2}\\b|\\b\\d{1,2}(?:st|nd|rd|th)?\\s${MONTHS}\\s(?:19|20)\\d{2}\\b|\\b${MONTHS}\\s\\d{1,2},?\\s(?:19|20)\\d{2}\\b|\\b(?:19|20)\\d{2}[./]\\d{1,2}[./]\\d{1,2}\\b|\\b\\d{1,2}[\\s./-]?${MON}[\\s./-]?(?:(?:19|20)\\d{2}|['’]?\\d{2})(?![\\d%]|\\.\\d)`, 'gi') },
  { type: 'MRN', label: 'Hospital record or case number', re: /\b(?:mrn|hrn|m\.r\.n\.?|hosp(?:ital)?\.?\s?(?:no|number|#)|case\s?(?:no|number|#)|ip\s?no|patient\s?(?:id|no|number)|record\s?(?:no|number)|visit\s?(?:no|number))\.?\s*[:#-]?\s*[a-z]{0,3}\d[\d\s-]{3,}/gi },
  { type: 'LONGNUM', label: 'Long identifier-like number', re: /(?<!\d|\d\.)\d{7,}(?!\d|\.\d)/g },
  { type: 'NAME', label: 'Labelled or titled personal name', re: /\b(?:(?:patient|pt|name|mother|father|parent|guardian|nok|next\s+of\s+kin|child)(?:'?s)?\s*(?:name)?(?:\s*[:=]|\s+-)\s*([a-z][a-z'’-]+)(?:\s+[a-z][a-z'’-]+){0,3}|(?:mr|mrs|ms|mdm|madam)\.?\s+([a-z][a-z'’-]+)(?:\s+[a-z][a-z'’-]+){0,3}|(?:Miss|Master)\s+([A-Z][a-z'’-]+)(?:\s+[A-Z][a-z'’-]+){0,3})/gi,
    skip: (m) => { const w = (m[1] || m[2] || m[3] || '').toLowerCase(); return NOT_NAMES.has(w) || /^(?:miss|master)\s+[a-z]/.test(m[0]) && m[0][0] === m[0][0].toLowerCase(); } },
  { type: 'ADDRESS', label: 'Address or postal code', re: /\b(?:blk|block)\s*\d+[a-z]?\b|#\s?\d{1,3}-\d{1,5}\b|\bsingapore\s*\(?\d{6}\)?|\bs\s?\(\d{6}\)|\bs\d{6}\b|\bpostal(?:\s?code)?\s*[:#-]?\s*\d{6}\b/gi },
  { type: 'WARD', label: 'Ward or bed', re: /\b(?:ward|bed|rm|room)\s*[a-z]?\d{1,3}[a-z]?\b/gi },
  { type: 'SCHOOL', label: 'Named school', re: /\b((?:[a-z][\w'’.-]+\s){1,4})(?:primary|secondary|international|junior|high|girls'?|boys'?)\s(?:school|college)\b/gi,
    skip: (m) => m[1].trim().split(/\s+/).every((w) => GENERIC.has(w.toLowerCase())) }
];

// Placeholder tokens we insert ourselves must never trip the guard.
const SAFE = /\[(?:TO FILL[^\]]*|VERIFY[^\]]*|NAME|NRIC|MRN|DOB|ADDRESS|PHONE|SCHOOL|PATIENT|PARENT)\]/g;

// Public reference numbers (PubMed, trial and review registries) are not patient identifiers.
const PUBLIC_IDS = /\bpmid\s*:?\s*\d{1,8}\b|\bpmc\s?\d{4,8}\b|\bpubmed\.ncbi\.nlm\.nih\.gov\/\d{1,8}\b|\bnct\d{8}\b|\bcrd\d{8,13}\b|\bisrctn\s?\d{8}\b/gi;

export function scan(text) {
  const t = normalise(text).replace(SAFE, ' ').replace(PUBLIC_IDS, ' ');
  const found = [];
  const spans = [];
  for (const r of RULES) {
    r.re.lastIndex = 0;
    let m;
    while ((m = r.re.exec(t))) {
      if (!m[0]) { r.re.lastIndex++; continue; }
      if (r.skip && r.skip(m)) continue;
      const s = m.index, e = s + m[0].length;
      if (spans.some(([a, b]) => s < b && e > a)) continue; // overlapping, already reported under a more specific rule
      // Bare DOB cue with no date is still flagged: the label alone signals someone is about to add a birth date.
      spans.push([s, e]);
      found.push(r.type);
    }
  }
  const counts = {};
  for (const ty of found) counts[ty] = (counts[ty] || 0) + 1;
  return Object.entries(counts).map(([type, n]) => ({ type, label: RULES.find((r) => r.type === type).label, count: n }));
}

// Check several named fields. Returns field labels and categories only.
export function check(fields) {
  const hits = [];
  for (const [label, value] of Object.entries(fields || {})) {
    if (!value) continue;
    for (const h of scan(value)) hits.push({ field: label, ...h });
  }
  return { ok: hits.length === 0, hits };
}

export const GUARD_READY = true;
export const RULE_TYPES = RULES.map((r) => r.type);
