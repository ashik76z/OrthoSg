// Builds every literature page and the home-page literature blocks from content/literature/*.json.
//   node tools/literature/build.mjs                  write all outputs
//   node tools/literature/build.mjs --check          fail if committed outputs differ from the data (CI)
// Releasing and approving live in tools/literature/release.mjs. Silence never publishes a summary:
// every page, the home page, search data and structured data use the public view (quarantine.mjs), in which
// a summary appears only when content/site/approvals.json approves its exact current wording.
// Zero dependencies (Node 20+). Fails closed: any invalid issue blocks every output.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { check, renderPage, renderIndex } from "./lib.mjs";
import { publicIssue, decide, hasInterpretation, recordId } from "./quarantine.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DATA = join(ROOT, "content", "literature");
const args = process.argv.slice(2);
const CHECK = args.includes("--check");
if (args.includes("--publish")) fail("--publish was retired on 26 Dec 2026: use node tools/literature/release.mjs (approve or metadata).");

const config = JSON.parse(readFileSync(join(DATA, "config.json"), "utf8"));
const files = readdirSync(DATA).filter((f) => /^\d{4}-\d{2}\.json$/.test(f)).sort().reverse();
if (!files.length) fail("no issues in content/literature");
const issues = files.map((f) => ({ f, d: JSON.parse(readFileSync(join(DATA, f), "utf8")) }));

for (const { f, d } of issues) if (`${d.issue_month}.json` !== f) fail(`${f}: issue_month ${d.issue_month} does not match the file name`);

const register = JSON.parse(readFileSync(join(ROOT, "content", "site", "approvals.json"), "utf8"));
// Main never holds unapproved interpretation: a published issue carries a summary only with a current approval.
for (const { f, d } of issues) if (d.status === "published") for (const a of d.articles)
  if (hasInterpretation(a) && !decide(d.issue_month, a, register).show)
    fail(`BUILD BLOCKED: ${f} PMID ${a.pmid} holds a summary without a current approval (${decide(d.issue_month, a, register).reason}; record ${recordId(d.issue_month, a.pmid)}). Release it as a citation only (node tools/literature/release.mjs metadata ${d.issue_month}) or record the approval.`);

const errors = issues.flatMap(({ f, d }) => check(d).map((e) => `${f}: ${e}`));
if (errors.length) fail("BUILD BLOCKED\n  " + errors.join("\n  "));

// PMIDs must not repeat across issues.
const seen = new Map();
for (const { d } of issues) for (const a of d.articles) {
  if (seen.has(a.pmid)) fail(`BUILD BLOCKED: PMID ${a.pmid} appears in ${seen.get(a.pmid)} and ${d.issue_month}`);
  seen.set(a.pmid, d.issue_month);
}

const all = issues.map((x) => publicIssue(x.d, register));           // newest first, public view
const out = new Map();                         // path -> content
out.set("literature/index.html", renderIndex(all, { canonical: `${config.site}/literature` }));
for (const d of all) out.set(`literature/${d.issue_month}/index.html`, renderPage(all, d, { canonical: `${config.site}/literature/${d.issue_month}` }));

// ---- home page blocks (public view only) ----
const TIER = { Guideline: 0, I: 0, II: 1, III: 2, IV: 3, V: 4 };
const LVCLASS = (l) => ["lv1", "lv1", "lv2", "lv3", "lv3"][TIER[l]];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const MONTH = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const fmtMonth = (ym) => `${MONTH[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
const fmtDay = (d) => `${+d.slice(8, 10)} ${MON[+d.slice(5, 7) - 1]}`;
const fmtDate = (d) => `${fmtDay(d)} ${d.slice(0, 4)}`;
const shortTitle = (t) => { const v = t.replace(/\.$/, "").split(/:\s/)[0]; return v.length > 90 ? v.slice(0, 88).replace(/\s\S*$/, "") + "…" : v; };
const live = all.filter((d) => d.status === "published");
const latest = live[0] ?? all[0];
const approved = latest.articles.filter((a) => !a.withheld).sort((a, b) => TIER[a.level_of_evidence] - TIER[b.level_of_evidence]);
const arts = [...approved, ...latest.articles.filter((a) => a.withheld)];
const m = latest.audit_metadata;
const released = latest.reviewed_at ? latest.reviewed_at.slice(0, 10) : null;
const note = latest.status !== "published" ? " Draft." : approved.length === arts.length ? " Each summary was approved by a clinician for its exact wording."
  : approved.length ? ` ${approved.length} of ${arts.length} summaries approved by a clinician; the rest are citations only until approved.`
  : " Shown as citations only: the summaries are withheld until a clinician approves the exact wording.";

const PUBMED = (id) => `https://pubmed.ncbi.nlm.nih.gov/${id}/`;
const f0 = arts[0], rest = arts.slice(1);
const feat = f0.withheld ? `      <article class="lit-feat">
        <p class="lit-feat-k"><span>${esc(f0.journal_abbrev)} · ${esc(f0.published_date.slice(0, 4))} · citation only</span></p>
        <h3><a href="/literature/${esc(latest.issue_month)}#p-${esc(f0.pmid)}">${esc(shortTitle(f0.title))}</a></h3>
        <p class="lit-src"><a href="/literature/${esc(latest.issue_month)}#p-${esc(f0.pmid)}">Citation in this issue</a><a href="${PUBMED(esc(f0.pmid))}" rel="noopener noreferrer">PubMed ${esc(f0.pmid)} <span aria-hidden="true">↗</span></a></p>
      </article>` : `      <article class="lit-feat">
        <p class="lit-feat-k"><span class="lv ${LVCLASS(f0.level_of_evidence)}" title="Level of evidence ${esc(f0.level_of_evidence)}">${esc(f0.level_of_evidence)}</span> <span>${esc(f0.home_meta)} · ${esc(f0.journal_abbrev)}</span></p>
        <h3><a href="/literature/${esc(latest.issue_month)}#p-${esc(f0.pmid)}">${esc(f0.home_title)}</a></h3>
        <p class="lit-feat-b">${esc(f0.home_finding)}</p>
        <p class="lit-src"><a href="/literature/${esc(latest.issue_month)}#p-${esc(f0.pmid)}">Summary, PICO and limitations</a><a href="${PUBMED(esc(f0.pmid))}" rel="noopener noreferrer">PubMed ${esc(f0.pmid)} <span aria-hidden="true">↗</span></a></p>
      </article>`;
const litBlock = `  <div class="wrap lit-grid">
    <div class="lit-intro">
      <p class="kicker">From the literature digest</p>
      <h2 id="lit-title" class="sec-title">New in the literature</h2>
      <p class="lit-month">${esc(fmtMonth(latest.issue_month))}</p>
      <p>${arts.length} of ${m.candidates_fetched} papers added to PubMed between ${esc(fmtDay(m.window_from))} and ${esc(fmtDay(m.window_to))} ${esc(m.window_to.slice(0, 4))}, chosen for study design and relevance to clinic.${note}</p>
      ${released ? `<p class="lit-archive" data-lit-issued="${esc(released)}">Latest issue, released ${esc(fmtDate(released))}.</p>` : ""}
      ${approved.length ? `<p class="lit-key">Level of evidence runs from I, the strongest study designs, to V.</p>` : ""}
      <a class="btn ghost" href="/literature/${esc(latest.issue_month)}">Read this issue</a>
    </div>
    <div class="lit-main">
${feat}
      <ol class="papers">
${rest.map((a) => a.withheld
  ? `        <li><a href="/literature/${esc(latest.issue_month)}#p-${esc(a.pmid)}"><span class="lv" title="Citation only">Cit.</span><span class="p-t">${esc(shortTitle(a.title))}</span><span class="p-m">${esc(a.journal_abbrev)} ${esc(a.published_date.slice(0, 4))}</span></a></li>`
  : `        <li><a href="/literature/${esc(latest.issue_month)}#p-${esc(a.pmid)}"><span class="lv ${LVCLASS(a.level_of_evidence)}" title="Level of evidence ${esc(a.level_of_evidence)}">${esc(a.level_of_evidence)}</span><span class="p-t">${esc(a.home_title)}</span><span class="p-m">${esc(a.home_meta)}</span></a></li>`).join("\n")}
      </ol>
    </div>
  </div>
  <script src="/lit-archive.js" defer></script>
`;

const replaceBetween = (text, start, end, body, name) => {
  const i = text.indexOf(start), j = text.indexOf(end);
  if (i < 0 || j < i) fail(`markers for ${name} not found`);
  return text.slice(0, i + start.length) + "\n" + body + (body.endsWith("\n") ? "" : "\n") + text.slice(text.lastIndexOf("\n", j) + 1);
};
let home = readFileSync(join(ROOT, "index.html"), "utf8");
home = replaceBetween(home, "<!-- lit:start (generated by tools/literature/build.mjs; edit content/literature/*.json) -->", "<!-- lit:end -->", litBlock, "index lit");
out.set("index.html", home);
// home.js Daily Round paper: approved summaries only. With none approved the Daily Round shows a citation.
const roundPapers = arts.map((a) => a.withheld
  ? { id: a.pmid, lv: "", c: "", t: shortTitle(a.title), b: `${a.journal_abbrev} ${a.published_date.slice(0, 4)}. Citation only; the summary is awaiting clinician approval.` }
  : { id: a.pmid, lv: a.level_of_evidence, c: LVCLASS(a.level_of_evidence), t: a.home_title, b: a.home_finding });
let homeJs = readFileSync(join(ROOT, "home.js"), "utf8");
homeJs = replaceBetween(homeJs, "  // lit:start (generated by tools/literature/build.mjs)", "  // lit:end", `  const PAPERS = [\n${roundPapers.map((p) => `    ${JSON.stringify(p)}`).join(",\n")}\n  ];\n`, "home.js lit");
out.set("home.js", homeJs);

// ---- write or compare ----
let drift = [];
for (const [rel, content] of out) {
  const p = join(ROOT, rel);
  if (CHECK) { if (!existsSync(p) || readFileSync(p, "utf8") !== content) drift.push(rel); continue; }
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, content);
}
if (CHECK && drift.length) fail(`Generated files are out of date: ${drift.join(", ")}. Run node tools/literature/build.mjs and commit.`);
console.log(`${CHECK ? "check ok" : "built"}: ${[...out.keys()].join(", ")} | latest ${latest.issue_month} (${latest.status})`);

function fail(msg) { console.error(msg); process.exit(1); }
