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
import { writeFileSync } from "node:fs";
import { parse, checkArticle, norm } from "./verify-lib.mjs";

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

const failures = [];
const fail = (pmid, msg) => failures.push(`${pmid}: ${msg}`);
const am = issue.audit_metadata;

const ids = issue.articles.map((a) => a.pmid).join(",");
const r = await get(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=${ids}&retmode=xml&tool=orthosg${KEY}`);
if (!r.ok) { console.error(`PubMed efetch failed: HTTP ${r.status}`); process.exit(1); }
const records = new Map((await r.text()).split("<PubmedArticle>").slice(1).map(parse).map((x) => [x.pmid, x]));

const WRITE = process.argv.includes("--write-notices");
let noticeChange = false;
for (const a of issue.articles) {
  const p = records.get(a.pmid);
  for (const m of checkArticle(a, p, am)) fail(a.pmid, m);
  if (!p) continue;
  // retractions, corrections, expressions of concern: recorded on the article, which withholds its summary whatever its approval
  if (JSON.stringify(p.notices) !== JSON.stringify(a.notices ?? [])) { console.log(`::warning::${a.pmid}: PubMed notices ${JSON.stringify(p.notices)}`); if (WRITE) { if (p.notices.length) a.notices = p.notices; else delete a.notices; noticeChange = true; } else if (p.notices.length) fail(a.pmid, `PubMed lists ${p.notices.map((n) => n.type).join(", ")}; run with --write-notices to record it`); }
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

if (WRITE && noticeChange) writeFileSync(join(DATA, `${month}.json`), JSON.stringify(issue, null, 2) + "\n");
if (failures.length) { console.error(`VERIFY FAILED for ${month} (${failures.length})\n  ` + failures.join("\n  ")); process.exit(1); }
console.log(`verify ok: ${month}, ${issue.articles.length} articles matched PubMed and Crossref; all summary numbers found in abstracts`);
