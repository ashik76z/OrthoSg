// Independent check of a literature issue against PubMed and Crossref. Runs in CI on every pull request.
//   node tools/literature/verify-pubmed.mjs 2027-01      (default: newest issue)
// For every article it re-fetches the PubMed record and fails closed unless:
//   - DOI, title and journal match the PubMed record exactly (title compared after normalising case/punctuation)
//   - the PubMed Entrez date falls inside the issue's search window
//   - the DOI resolves at Crossref with a matching title
//   - a level of evidence marked "as stated by the journal" appears in the abstract
//   - every number written in our summary fields appears in the abstract (no invented or derived figures)
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DATA = join(ROOT, "content", "literature");
const month = process.argv[2] ?? readdirSync(DATA).filter((f) => /^\d{4}-\d{2}\.json$/.test(f)).sort().pop().slice(0, 7);
const issue = JSON.parse(readFileSync(join(DATA, `${month}.json`), "utf8"));
const KEY = process.env.NCBI_API_KEY ? `&api_key=${encodeURIComponent(process.env.NCBI_API_KEY)}` : "";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": "OrthoSG-literature-check (https://www.orthosg.org)" } });
      if (r.status === 429 || r.status >= 500) { await sleep(1500 * (i + 1)); continue; }
      return r;
    } catch { await sleep(1500 * (i + 1)); }
  }
  throw new Error(`network failure: ${url}`);
}

const decode = (s) => s.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&amp;/g, "&");
const norm = (s) => decode(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();
const one = (xml, re) => { const m = xml.match(re); return m ? decode(m[1]).trim() : null; };
const UNITS = ["zero","one","two","three","four","five","six","seven","eight","nine","ten","eleven","twelve","thirteen","fourteen","fifteen","sixteen","seventeen","eighteen","nineteen"];
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
// "Twenty-seven hips" in an abstract counts as 27.
const wordsToDigits = (s) => s.replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[-\s](one|two|three|four|five|six|seven|eight|nine))?\b|\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)\b/gi,
  (m, t, u, w) => String(t ? TENS[t.toLowerCase()] + (u ? UNITS.indexOf(u.toLowerCase()) : 0) : UNITS.indexOf(w.toLowerCase())));
const numbers = (s) => (String(s).replace(/(\d),(\d{3})/g, "$1$2").match(/\d+(?:\.\d+)?/g) ?? []).filter((n) => !/^(19|20)\d\d$/.test(n));

function parse(xml) {
  const pmid = one(xml, /<PMID[^>]*>(\d+)<\/PMID>/);
  const title = one(xml, /<ArticleTitle[^>]*>([\s\S]*?)<\/ArticleTitle>/);
  const journal = one(xml, /<ISOAbbreviation>([\s\S]*?)<\/ISOAbbreviation>/);
  const doi = one(xml, /<ArticleId IdType="doi">([^<]+)<\/ArticleId>/) ?? one(xml, /<ELocationID EIdType="doi"[^>]*>([^<]+)<\/ELocationID>/);
  const ent = xml.match(/<PubMedPubDate PubStatus="entrez">\s*<Year>(\d{4})<\/Year>\s*<Month>(\d{1,2})<\/Month>\s*<Day>(\d{1,2})<\/Day>/);
  const entrez = ent ? `${ent[1]}-${ent[2].padStart(2, "0")}-${ent[3].padStart(2, "0")}` : null;
  const abstract = [...xml.matchAll(/<AbstractText[^>]*>([\s\S]*?)<\/AbstractText>/g)].map((m) => decode(m[1])).join(" ");
  return { pmid, title, journal, doi, entrez, abstract };
}

const ROMAN = { I: "I", II: "II", III: "III", IV: "IV", V: "V" };
const failures = [];
const fail = (pmid, msg) => failures.push(`${pmid}: ${msg}`);
const am = issue.audit_metadata;

const ids = issue.articles.map((a) => a.pmid).join(",");
const r = await get(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=${ids}&retmode=xml&tool=orthosg${KEY}`);
if (!r.ok) { console.error(`PubMed efetch failed: HTTP ${r.status}`); process.exit(1); }
const records = new Map((await r.text()).split("<PubmedArticle>").slice(1).map(parse).map((x) => [x.pmid, x]));

for (const a of issue.articles) {
  const p = records.get(a.pmid);
  if (!p) { fail(a.pmid, "not found in PubMed"); continue; }
  if (!p.doi || p.doi.toLowerCase() !== a.doi.toLowerCase()) fail(a.pmid, `DOI ${a.doi} does not match PubMed (${p.doi})`);
  if (norm(p.title ?? "") !== norm(a.title)) fail(a.pmid, `title does not match PubMed: "${p.title}"`);
  if (p.journal !== a.journal_abbrev) fail(a.pmid, `journal ${a.journal_abbrev} does not match PubMed (${p.journal})`);
  if (!p.entrez || p.entrez < am.window_from || p.entrez > am.window_to) fail(a.pmid, `Entrez date ${p.entrez} outside window ${am.window_from} to ${am.window_to}`);
  if (!p.abstract) fail(a.pmid, "PubMed record has no abstract");
  if (a.loe_source === "journal" && !new RegExp(`level\\s*(of\\s*evidence)?\\s*[:\\-–]?\\s*${ROMAN[a.level_of_evidence] ?? "@@"}\\b`, "i").test(p.abstract) && !new RegExp(`LEVEL OF EVIDENCE[^.]*?\\b${ROMAN[a.level_of_evidence] ?? "@@"}\\b`, "i").test(p.abstract))
    fail(a.pmid, `level ${a.level_of_evidence} marked "as stated by the journal" but not found in the abstract`);
  const absNums = new Set(numbers(wordsToDigits(p.abstract)).flatMap((n) => [n, String(+n)]));
  const fields = { sample_size: a.sample_size, takeaway: a.monday_clinic_takeaway, home_meta: a.home_meta, home_finding: a.home_finding, ...Object.fromEntries(Object.entries(a.pico).map(([k, v]) => [`pico.${k}`, v])), limitations: a.key_limitations.join(" ") };
  for (const [k, v] of Object.entries(fields)) {
    const missing = numbers(v ?? "").filter((n) => !absNums.has(n) && !absNums.has(String(+n)));
    if (missing.length) fail(a.pmid, `${k} contains ${missing.join(", ")}, not found in the abstract`);
  }
  // Crossref: DOI resolves and the title agrees
  const c = await get(`https://api.crossref.org/works/${encodeURIComponent(a.doi)}?mailto=noreply@orthosg.org`);
  if (c.status !== 200) fail(a.pmid, `Crossref returned HTTP ${c.status} for ${a.doi}`);
  else {
    const ct = norm(((await c.json()).message?.title ?? [""])[0]);
    const words = new Set(norm(a.title).split(" ")), cw = ct.split(" ").filter(Boolean);
    const overlap = cw.length ? cw.filter((w) => words.has(w)).length / Math.max(cw.length, words.size) : 0;
    if (overlap < 0.85) fail(a.pmid, `Crossref title differs (overlap ${overlap.toFixed(2)})`);
  }
  await sleep(KEY ? 120 : 400);
}

if (failures.length) { console.error(`VERIFY FAILED for ${month} (${failures.length})\n  ` + failures.join("\n  ")); process.exit(1); }
console.log(`verify ok: ${month}, ${issue.articles.length} articles matched PubMed and Crossref; all summary numbers found in abstracts`);
