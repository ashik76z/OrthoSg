// OrthoSG weekly viva cards: loading, validation, approval gate and weekly rotation.
// Used by tools/viva/build.mjs and tools/viva/viva.test.mjs. Zero dependencies (Node 20+).
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";

export const CYCLE = 13; // weeks in one round
export const APPROVER = "A/Prof Mohd Ashik";
const MON = "Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec";
export const STATEMENT_RE = new RegExp(`^Approved for publication by A/Prof Mohd Ashik, ([1-9]|[12]\\d|3[01]) (${MON}) 20\\d\\d$`);
const FILE_RE = /^w(\d\d)-(\d)-([a-z0-9-]+)\.json$/;
const TARGETS = ["q1", "q2", "q3", "q4", "q5", "distinction"];
export const KINDS = ["landmark", "systematic_review", "guideline", "review", "topic_page", "primary_study"];
const REF_KEYS = ["label", "doi", "pmid", "url", "for", "kind", "support", "strength"];
const KEYS = ["week", "order", "slug", "title", "approval", "exam_angle", "stem", "questions", "distinction", "safety_trap", "references"];

// Words and patterns that must never reach a public card: institutions, teaching logistics, rooms, people, dates and times.
export const STRIP = [
  [/\bKKH\b|KK Women|Women'?s and Children'?s Hospital/i, "institution"],
  [/\bSingHealth\b|\bDuke-NUS\b|\bNUS\b|\bNUH\b|\bYLLSoM\b|\bNTU\b|\bLKC\b|Lee Kong Chian/i, "institution"],
  [/\bPhase III\b|Front-Loading|\bPanopto\b|\bElentra\b|\bM drive\b|Microsoft Teams|\bTeams meeting\b|Google Keep/i, "teaching logistics"],
  [/Meeting Room|Women'?s Tower|\bLevel \d\b|\bvenue\b/i, "venue"],
  [/\bpresenter\b|\bconsultant\b|\bsupervising\b|teaching schedule/i, "teaching role"],
  [/\b(Dr\.?|Prof\.?|A\/Prof|Assoc\.? Prof|Mr|Mrs|Ms)\s+[A-Z][a-z]/, "personal title and name"],
  [new RegExp(`\\b\\d{1,2} (${MON})[a-z]* (19|20)\\d\\d\\b`), "date"],
  [/\b([01]\d|2[0-3]):[0-5]\d\b|\b\d{1,2}(:[0-5]\d)?\s*(am|pm|SGT)\b/i, "clock time"],
  [/\b[STFGM]\d{7}[A-Z]\b/, "NRIC-like identifier"],
];
// the one name allowed: the approver, inside approval.statement only
export const leaks = (text) => STRIP.filter(([re]) => re.test(text)).map(([, why]) => why);

const strings = (v, out = []) => {
  if (typeof v === "string") out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => strings(x, out));
  else if (v && typeof v === "object") Object.values(v).forEach((x) => strings(x, out));
  return out;
};

// stable JSON with sorted keys, so the hash does not depend on key order or spacing
const canon = (v) => Array.isArray(v) ? `[${v.map(canon).join(",")}]`
  : v && typeof v === "object" ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(",")}}`
  : JSON.stringify(v);
// hash of everything the reader sees: the whole card except its approval block
export const contentHash = (card) => {
  const { approval, ...rest } = card;
  return "sha256:" + createHash("sha256").update(canon(rest)).digest("hex");
};

export const isApproved = (card) => card.approval?.status === "approved"
  && STATEMENT_RE.test(card.approval.statement ?? "") && card.approval.content_hash === contentHash(card);

// returns a list of problems; empty means the card is valid
export function validate(card, file = "") {
  const p = [];
  const need = (ok, m) => { if (!ok) p.push(m); };
  need(card && typeof card === "object" && !Array.isArray(card), "not an object");
  if (p.length) return p;
  need(JSON.stringify(Object.keys(card)) === JSON.stringify(KEYS), `keys must be exactly ${KEYS.join(", ")}`);
  need(Number.isInteger(card.week) && card.week >= 1 && card.week <= CYCLE, `week must be 1 to ${CYCLE}`);
  need(Number.isInteger(card.order) && card.order >= 1 && card.order <= 9, "order must be 1 to 9");
  need(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(card.slug ?? ""), "slug must be lower-case words joined by hyphens");
  const m = FILE_RE.exec(file.split("/").pop());
  if (file) need(m && +m[1] === card.week && +m[2] === card.order && m[3] === card.slug, `file name must be w${String(card.week).padStart(2, "0")}-${card.order}-${card.slug}.json`);
  for (const k of ["title", "exam_angle", "stem", "distinction", "safety_trap"]) need(typeof card[k] === "string" && card[k].trim().length >= 10, `${k} is missing or too short`);
  need(Array.isArray(card.questions) && card.questions.length === 5, "needs exactly 5 questions");
  (card.questions ?? []).forEach((q, i) => {
    need(q && q.id === `q${i + 1}`, `question ${i + 1}: id must be q${i + 1}`);
    need(["clinical", "basic_science"].includes(q?.type), `question ${i + 1}: type must be clinical or basic_science`);
    need(typeof q?.prompt === "string" && q.prompt.trim().length >= 20 && /[.?]$/.test(q.prompt.trim()), `question ${i + 1}: prompt must be a full sentence`);
  });
  need((card.questions ?? []).some((q) => q?.type === "basic_science"), "needs at least one basic science question");
  need(Array.isArray(card.references), "references must be a list (it may be empty)");
  (card.references ?? []).forEach((r, i) => {
    need(typeof r?.label === "string" && r.label.length > 5, `reference ${i + 1}: label`);
    need(r?.doi === null || /^10\.\d{4,}\/\S+$/.test(r?.doi ?? ""), `reference ${i + 1}: doi must be null or a DOI`);
    need(r?.pmid === null || /^\d{1,9}$/.test(r?.pmid ?? ""), `reference ${i + 1}: pmid must be null or digits`);
    need(/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}\//i.test(r?.url ?? "") && !/google\.com\/url/.test(r?.url ?? ""), `reference ${i + 1}: url must be a direct https link`);
    if (r?.pmid) need(r.url === `https://pubmed.ncbi.nlm.nih.gov/${r.pmid}/` || !/pubmed/.test(r.url), `reference ${i + 1}: PubMed url must match the pmid`);
    // optional evidence mapping: which prompts it supports, what kind of source, what it shows, how directly
    if (r?.for !== undefined) need(Array.isArray(r.for) && r.for.length && r.for.every((t) => TARGETS.includes(t)) && new Set(r.for).size === r.for.length, `reference ${i + 1}: for must list q1 to q5 or distinction`);
    if (r?.kind !== undefined) need(KINDS.includes(r.kind), `reference ${i + 1}: kind must be one of ${KINDS.join(", ")}`);
    if (r?.support !== undefined) need(typeof r.support === "string" && r.support.trim().length >= 20 && r.support.length <= 400, `reference ${i + 1}: support must be one sentence of 20 to 400 characters`);
    if (r?.strength !== undefined) need(["strong", "partial"].includes(r.strength), `reference ${i + 1}: strength must be strong or partial`);
    const extra = Object.keys(r ?? {}).filter((k) => !REF_KEYS.includes(k));
    need(!extra.length, `reference ${i + 1}: unknown field ${extra.join(", ")}`);
  });
  const a = card.approval ?? {};
  need(["draft", "approved"].includes(a.status), "approval.status must be draft or approved");
  if (a.status === "draft") need(a.statement === null, "a draft card has no approval statement");
  if (a.status === "approved") {
    need(STATEMENT_RE.test(a.statement ?? ""), `approval.statement must read "Approved for publication by ${APPROVER}, D Mmm YYYY"`);
    need(a.content_hash === contentHash(card), `approval.content_hash does not match the card; the wording changed after approval (now ${contentHash(card)})`);
  }
  const { approval, ...pub } = card;
  for (const s of strings(pub)) for (const why of leaks(s)) p.push(`${why} found in "${s.slice(0, 60)}"`);
  return p;
}

// Optional per-card marking guides (pilot): content/viva/guides/<card file>.json.
// Each prompt: pass, higher, optional unsourced, and verified sources (exact reference URLs or legacy PMIDs).
// A guide has its own approval block and hash; a card with a guide counts as approved only when both are approved.
export function validateGuide(g, card) {
  const p = [], need = (ok, m) => { if (!ok) p.push(m); };
  need(JSON.stringify(Object.keys(g ?? {})) === JSON.stringify(["slug", "approval", "prompts"]), "guide keys must be exactly slug, approval, prompts");
  need(card && g?.slug === card.slug, "guide slug must match its card");
  const pm = new Set((card?.references ?? []).map((r) => r.pmid).filter(Boolean));
  for (const [t, x] of Object.entries(g?.prompts ?? {})) {
    need(TARGETS.includes(t), `guide prompt ${t} is not q1 to q5 or distinction`);
    for (const k of ["pass", "higher"]) need(typeof x?.[k] === "string" && x[k].trim().length >= 20, `guide ${t}.${k} is missing or too short`);
    const urls = new Set((card?.references ?? []).filter(r => (r.for ?? []).includes(t)).map(r => r.url));
    const legacy = Array.isArray(x?.pmids);
    const linked = Array.isArray(x?.sources);
    need(legacy !== linked, `guide ${t}: provide either legacy pmids or exact source URLs`);
    if (legacy) need(x.pmids.length > 0 && x.pmids.every(id => pm.has(id)), `guide ${t}: every pmid must be a reference on the card`);
    if (linked) need(x.sources.length > 0 && new Set(x.sources).size === x.sources.length && x.sources.every(url => urls.has(url)), `guide ${t}: every URL must be a reference on the card mapped to this prompt`);
    const extra = Object.keys(x ?? {}).filter((k) => !["pass", "higher", "unsourced", "pmids", "sources"].includes(k));
    need(!extra.length, `guide ${t}: unknown field ${extra.join(", ")}`);
  }
  const a = g?.approval ?? {};
  need(["draft", "approved"].includes(a.status), "guide approval.status must be draft or approved");
  if (a.status === "draft") need(a.statement === null, "a draft guide has no approval statement");
  if (a.status === "approved") need(isApproved(g), "guide approval statement or hash does not match");
  for (const s of strings(g.prompts)) for (const why of leaks(s)) p.push(`${why} found in guide "${s.slice(0, 60)}"`);
  return p;
}

export function loadGuides(root, cards) {
  const dir = join(root, "content/viva/guides"), guides = {}, problems = [];
  let files = [];
  try { files = readdirSync(dir).filter((f) => f.endsWith(".json")); } catch { return { guides, problems }; }
  for (const f of files) {
    let g; try { g = JSON.parse(readFileSync(join(dir, f), "utf8")); } catch (e) { problems.push(`guides/${f}: not valid JSON`); continue; }
    const card = cards.find((c) => `w${String(c.week).padStart(2, "0")}-${c.order}-${c.slug}.json` === f);
    if (!card) { problems.push(`guides/${f}: no card with that file name`); continue; }
    for (const m of validateGuide(g, card)) problems.push(`guides/${f}: ${m}`);
    guides[card.slug] = g;
  }
  return { guides, problems };
}

export function loadCards(root) {
  const dir = join(root, "content/viva");
  const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  const cards = [], problems = [];
  for (const f of files) {
    let c;
    try { c = JSON.parse(readFileSync(join(dir, f), "utf8")); } catch (e) { problems.push(`${f}: not valid JSON (${e.message})`); continue; }
    for (const m of validate(c, f)) problems.push(`${f}: ${m}`);
    cards.push(c);
  }
  const slugs = new Set();
  for (const c of cards) { if (slugs.has(c.slug)) problems.push(`slug used twice: ${c.slug}`); slugs.add(c.slug); }
  for (let w = 1; w <= CYCLE; w++) {
    const orders = cards.filter((c) => c.week === w).map((c) => c.order).sort((x, y) => x - y);
    if (!orders.length) problems.push(`week ${w} has no card`);
    else if (orders.some((o, i) => o !== i + 1)) problems.push(`week ${w}: orders must run 1, 2, 3 without gaps (found ${orders.join(", ")})`);
  }
  cards.sort((x, y) => x.week - y.week || x.order - y.order);
  return { cards, problems };
}

// ---- rotation, identical to the browser code in viva/viva.js ----
// Singapore week number since the epoch; rolls over at Monday 00:00 SGT (same as the Arcade)
export const sgtWeek = (now) => Math.floor(((now + 8 * 3600e3) / 864e5 + 3) / 7);
export const mondayOf = (w) => new Date((w * 7 - 3) * 864e5 - 8 * 3600e3);
// which syllabus week (1 to 13) and which card within it; extra cards for a week appear in later rounds
export function pick(cardsByWeek, w) {
  const slot = ((w % CYCLE) + CYCLE) % CYCLE;
  const round = Math.floor(w / CYCLE);
  const list = cardsByWeek[slot + 1] ?? [];
  return { week: slot + 1, round, card: list.length ? list[((round % list.length) + list.length) % list.length] : null };
}
// ---- self-marking, identical to the browser code in viva/viva.js ----
// The closed 4 to 8 viva scale; the lowest mark on a card sets when to see it again.
export const REVIEW_DAYS = {4:2,5:4,6:7,7:14,8:28};
export const reviewDays = (marks) => { const m = marks.filter((x) => Number.isInteger(x) && x >= 4 && x <= 8); return m.length ? REVIEW_DAYS[Math.min(...m)] : null; };

export const byWeek = (cards) => cards.reduce((o, c) => ((o[c.week] ??= []).push(c), o), {});
