// Builds every literature page and the home-page literature blocks from content/literature/*.json.
//   node tools/literature/build.mjs                  write all outputs
//   node tools/literature/build.mjs --check          fail if committed outputs differ from the data (CI)
//   node tools/literature/build.mjs --publish 2027-01               mark an issue reviewed by the owner (label "clinically-reviewed")
//   node tools/literature/build.mjs --publish 2027-01 --automated   publish after automated checks only (hold window passed)
// Zero dependencies (Node 20+). Fails closed: any invalid issue blocks every output.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { check, renderPage } from "./lib.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DATA = join(ROOT, "content", "literature");
const args = process.argv.slice(2);
const CHECK = args.includes("--check");
const pubIdx = args.indexOf("--publish");
const PUBLISH = pubIdx >= 0 ? args[pubIdx + 1] : null;

const config = JSON.parse(readFileSync(join(DATA, "config.json"), "utf8"));
const files = readdirSync(DATA).filter((f) => /^\d{4}-\d{2}\.json$/.test(f)).sort().reverse();
if (!files.length) fail("no issues in content/literature");
const issues = files.map((f) => ({ f, d: JSON.parse(readFileSync(join(DATA, f), "utf8")) }));

for (const { f, d } of issues) if (`${d.issue_month}.json` !== f) fail(`${f}: issue_month ${d.issue_month} does not match the file name`);

if (PUBLISH) {
  const it = issues.find((x) => x.d.issue_month === PUBLISH) ?? fail(`no issue ${PUBLISH}`);
  const automated = args.includes("--automated");
  it.d.status = "published";
  it.d.review_type = automated ? "automated" : "clinician";
  it.d.reviewed_by = automated ? null : config.reviewer_label;
  it.d.reviewed_at = new Date().toISOString();
  writeFileSync(join(DATA, it.f), JSON.stringify(it.d, null, 2) + "\n");
}

const errors = issues.flatMap(({ f, d }) => check(d).map((e) => `${f}: ${e}`));
if (errors.length) fail("BUILD BLOCKED\n  " + errors.join("\n  "));

// PMIDs must not repeat across issues.
const seen = new Map();
for (const { d } of issues) for (const a of d.articles) {
  if (seen.has(a.pmid)) fail(`BUILD BLOCKED: PMID ${a.pmid} appears in ${seen.get(a.pmid)} and ${d.issue_month}`);
  seen.set(a.pmid, d.issue_month);
}

const all = issues.map((x) => x.d);           // newest first
const latest = all[0];
const out = new Map();                         // path -> content
out.set("literature/index.html", renderPage(all, latest, { canonical: `${config.site}/literature` }));
for (const d of all) out.set(`literature/${d.issue_month}/index.html`, renderPage(all, d, { canonical: `${config.site}/literature/${d.issue_month}` }));

// ---- home page blocks ----
const TIER = { Guideline: 0, I: 0, II: 1, III: 2, IV: 3, V: 4 };
const LVCLASS = (l) => ["lv1", "lv1", "lv2", "lv3", "lv3"][TIER[l]];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const MONTH = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const fmtMonth = (ym) => `${MONTH[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
const fmtDay = (d) => `${+d.slice(8, 10)} ${MON[+d.slice(5, 7) - 1]}`;
const arts = [...latest.articles].sort((a, b) => TIER[a.level_of_evidence] - TIER[b.level_of_evidence]);
const m = latest.audit_metadata;
const draftNote = latest.status !== "published" ? " Draft." : latest.review_type === "automated" ? " Summaries written with AI assistance and checked automatically; not individually reviewed by a clinician." : "";

const PUBMED = (id) => `https://pubmed.ncbi.nlm.nih.gov/${id}/`;
const f0 = arts[0], rest = arts.slice(1);
const litBlock = `  <div class="wrap lit-grid">
    <div class="lit-intro">
      <p class="kicker">From the literature digest</p>
      <h2 id="lit-title" class="sec-title">New in the literature</h2>
      <p class="lit-month">${esc(fmtMonth(latest.issue_month))}</p>
      <p>${arts.length} of ${m.candidates_fetched} papers added to PubMed between ${esc(fmtDay(m.window_from))} and ${esc(fmtDay(m.window_to))} ${esc(m.window_to.slice(0, 4))}, chosen for study design and relevance to clinic. Each summary is based on the abstract alone.${draftNote}</p>
      <p class="lit-key">Level of evidence runs from I, the strongest study designs, to V.</p>
      <a class="btn ghost" href="/literature">Read the digest</a>
    </div>
    <div class="lit-main">
      <article class="lit-feat">
        <p class="lit-feat-k"><span class="lv ${LVCLASS(f0.level_of_evidence)}" title="Level of evidence ${esc(f0.level_of_evidence)}">${esc(f0.level_of_evidence)}</span> <span>${esc(f0.home_meta)} · ${esc(f0.journal_abbrev)}</span></p>
        <h3><a href="/literature#p-${esc(f0.pmid)}">${esc(f0.home_title)}</a></h3>
        <p class="lit-feat-b">${esc(f0.home_finding)}</p>
        <p class="lit-src"><a href="/literature#p-${esc(f0.pmid)}">Summary, PICO and limitations</a><a href="${PUBMED(esc(f0.pmid))}" rel="noopener noreferrer">PubMed ${esc(f0.pmid)} <span aria-hidden="true">↗</span></a></p>
      </article>
      <ol class="papers">
${rest.map((a) => `        <li><a href="/literature#p-${esc(a.pmid)}"><span class="lv ${LVCLASS(a.level_of_evidence)}" title="Level of evidence ${esc(a.level_of_evidence)}">${esc(a.level_of_evidence)}</span><span class="p-t">${esc(a.home_title)}</span><span class="p-m">${esc(a.home_meta)}</span></a></li>`).join("\n")}
      </ol>
    </div>
  </div>
`;
// The Daily Round paper (no-JavaScript fallback): the second paper, so it does not repeat the featured one
const p0 = arts[1] ?? arts[0];
const pickBlock = `      <li class="rd" data-kind="paper" id="pick-paper">
        <p class="rd-k"><span class="rd-n">02</span> The paper</p>
        <h3><a href="/literature#p-${esc(p0.pmid)}" data-f="link"><span class="lv ${LVCLASS(p0.level_of_evidence)}" title="Level of evidence ${esc(p0.level_of_evidence)}">${esc(p0.level_of_evidence)}</span> <span data-f="title">${esc(p0.home_title)}</span></a></h3>
        <p class="rd-b" data-f="body">${esc(p0.home_finding)}</p>
        <p class="rd-t">About 2 minutes · Literature<span class="rd-done" data-f="done"></span></p>
      </li>`;
const jsBlock = `  const PAPERS = [\n${arts.map((a) => `    ${JSON.stringify({ id: a.pmid, lv: a.level_of_evidence, c: LVCLASS(a.level_of_evidence), t: a.home_title, b: a.home_finding })}`).join(",\n")}\n  ];`;

const replaceBetween = (text, start, end, body, name) => {
  const i = text.indexOf(start), j = text.indexOf(end);
  if (i < 0 || j < i) fail(`markers for ${name} not found`);
  return text.slice(0, i + start.length) + "\n" + body + (body.endsWith("\n") ? "" : "\n") + text.slice(text.lastIndexOf("\n", j) + 1);
};
let home = readFileSync(join(ROOT, "index.html"), "utf8");
home = replaceBetween(home, "<!-- lit:start (generated by tools/literature/build.mjs; edit content/literature/*.json) -->", "<!-- lit:end -->", litBlock, "index lit");
home = replaceBetween(home, "<!-- litpick:start -->", "<!-- litpick:end -->", pickBlock, "index litpick");
out.set("index.html", home);
let homeJs = readFileSync(join(ROOT, "home.js"), "utf8");
homeJs = replaceBetween(homeJs, "// lit:start (generated by tools/literature/build.mjs)", "// lit:end", jsBlock, "home.js");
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
