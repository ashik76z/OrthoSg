// OrthoSG literature digest: validation and page rendering. Zero dependencies (Node 20+).
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { shellHeader, shellFooter, SHELL_ASSETS } from "../site/shell.mjs";
import { siteRef } from "../site/entity.mjs";
import { hasInterpretation, dmy } from "./quarantine.mjs";
export { publicIssue, metadataOnly, archiveState, ARCHIVE_DAYS } from "./quarantine.mjs";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const MONTH = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const fmtDate = (d) => { const [y, m, day] = d.split("-"); return [day ? String(+day) : null, MON[+m - 1], y].filter(Boolean).join(" "); };
const fmtMonth = (ym) => { const [y, m] = ym.split("-"); return `${MONTH[+m - 1]} ${y}`; };
const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const TIER = { Guideline: 0, I: 0, II: 1, III: 2, IV: 3, V: 4 };
// the review status an issue states on its page, repeated in its structured data
// Citation metadata may be released automatically; a summary appears only once Ashik has approved its exact wording.
const approvedOf = (x) => x.articles.filter((a) => !a.withheld).length;
const reviewStatus = (x) => { const n = approvedOf(x), all = x.articles.length;
  if (!n) return `Citations only, checked against PubMed and Crossref. ${all === 1 ? "The summary is" : "Summaries are"} withheld until a clinician approves the exact wording.`;
  return `${n === all ? "Every summary" : `${n} of ${all} summaries`} approved by a clinician for this exact wording${n < all ? "; the rest are citations only until approved" : ""}.`; };
export const WITHHELD_LINE = "Citation only. The summary is withheld until a clinician approves the exact wording.";
const DESIGNS = ["RCT","Prospective Cohort","Retrospective Cohort","Systematic Review / Meta-Analysis","Clinical Practice Guideline","Registry Study","Other"];
const TAGS = ["Trauma","Hip & DDH","Spine","Foot & Ankle","Limb Deformity","Neuromuscular","Sports","Infection & Tumour","General Paeds"];
// Advice phrased as an instruction from us is not allowed; attribute to the authors instead.
const BANNED = /\b(you should|we recommend|must be|always use|never use|is the treatment of choice|change your practice)\b/i;

// ---------- fail-closed checks ----------
export function check(issue) {
  const e = [];
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(issue.issue_month)) e.push("issue_month");
  if (!["draft", "published"].includes(issue.status)) e.push(`status ${issue.status}`);
  if (issue.status === "published") {
    // "automated" (publication after a silent hold window) is no longer a way to publish interpretation.
    if (!["clinician", "metadata"].includes(issue.review_type)) e.push("a published issue needs review_type clinician or metadata (automated publication of summaries was retired on 26 Dec 2026)");
    if (!issue.reviewed_at) e.push("a published issue needs reviewed_at");
    if (issue.review_type === "clinician" && !issue.reviewed_by) e.push("a clinician-reviewed issue needs reviewed_by");
    if (issue.review_type === "metadata" && issue.reviewed_by) e.push("a citation-only release must not name a reviewer");
  }
  const am = issue.audit_metadata ?? {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(am.window_from ?? "") || !/^\d{4}-\d{2}-\d{2}$/.test(am.window_to ?? "") || am.window_from > am.window_to) e.push("audit_metadata window_from/window_to");
  const arts = issue.articles ?? [];
  if (arts.length < 3 || arts.length > 6) e.push(`article count ${arts.length} (need 3 to 6)`);
  const seen = new Set();
  for (const a of arts) {
    const id = a.pmid;
    if (!/^\d{7,9}$/.test(id)) e.push(`pmid ${id}`);
    if (seen.has(id)) e.push(`duplicate pmid ${id}`); seen.add(id);
    if (!/^10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+$/.test(a.doi)) e.push(`doi ${a.doi}`);
    for (const k of ["title", "authors_short", "journal_abbrev"]) if (!a[k]) e.push(`${k} ${id}`);
    if (!/^\d{4}-\d{2}(-\d{2})?$/.test(a.published_date ?? "")) e.push(`published_date ${id}`);
    if (!hasInterpretation(a)) continue; // a citation-only entry carries nothing else to check
    if (!(a.level_of_evidence in TIER)) e.push(`level ${id}`);
    if (!["journal", "assigned"].includes(a.loe_source)) e.push(`loe_source ${id}`);
    if (!DESIGNS.includes(a.study_design)) e.push(`design ${id}`);
    if (!a.subspecialty_tags?.length || a.subspecialty_tags.some((t) => !TAGS.includes(t))) e.push(`tags ${id}`);
    const t = a.monday_clinic_takeaway ?? "";
    if (t.length < 30 || t.length > 320) e.push(`takeaway length ${id}`);
    if (BANNED.test(t)) e.push(`takeaway gives direct advice ${id}`);
    if (!a.key_limitations?.length) e.push(`limitations ${id}`);
    if (!a.home_title || a.home_title.length > 90) e.push(`home_title ${id}`);
    if (!a.home_meta || a.home_meta.length > 60) e.push(`home_meta ${id}`);
    if (!a.home_finding || a.home_finding.length < 30 || a.home_finding.length > 200 || BANNED.test(a.home_finding)) e.push(`home_finding ${id}`);
  }
  return e;
}


// Renders the page for issue `cur`; `issues` (newest first) feeds the past-issues list.
export function renderPage(issues, cur, { canonical }) {
const sample = cur.status !== "published";

// cur is the public view (quarantine.mjs publicIssue): approved summaries, and the rest as citations only.
const arts = cur.articles.filter((a) => !a.withheld).sort((a, b) => TIER[a.level_of_evidence] - TIER[b.level_of_evidence]);
const cites = cur.articles.filter((a) => a.withheld);
const released = cur.reviewed_at ? cur.reviewed_at.slice(0, 10) : null;
const tags = TAGS.filter((t) => arts.some((a) => a.subspecialty_tags.includes(t)));
const surname = (a) => a.authors_short.split(" ")[0];
const year = (a) => a.published_date.slice(0, 4);
const cite = (a) => `${a.authors_short.replace(/ et al\.?$/, ", et al.")} ${a.title.replace(/\.$/, "")}. ${a.journal_abbrev}. ${year(a)}. doi:${a.doi}. PMID: ${a.pmid}.`;

const TIERNAME = ["I", "II", "III", "IV", "V"];
const shortTitle = (t) => { const s = t.replace(/\.$/, "").split(/:\s/)[0]; return s.length > 90 ? s.slice(0, 88).replace(/\s\S*$/, "") + "…" : s; };

const row = (a) => `
<li><a href="#p-${esc(a.pmid)}" data-row="${esc(a.pmid)}">
  <span class="chip t${TIER[a.level_of_evidence]}">${esc(a.level_of_evidence)}</span>
  <span class="rt">${esc(shortTitle(a.title))}</span>
  <span class="rm">${esc(a.study_design)}${a.sample_size ? `, ${esc(a.sample_size.split(/[;(]/)[0].trim())}` : ""}</span>
  <span class="rs">${esc(a.subspecialty_tags[0])}</span>
</a></li>`;

const entry = (a) => `
<article class="paper" id="p-${esc(a.pmid)}" tabindex="-1"
  data-pmid="${esc(a.pmid)}" data-tier="${TIER[a.level_of_evidence]}" data-level="${esc(a.level_of_evidence)}"
  data-date="${esc(a.published_date)}" data-tags="${esc(a.subspecialty_tags.map(slug).join(" "))}"
  data-short="${esc(surname(a))}" data-title="${esc(shortTitle(a.title))}" data-cite="${esc(cite(a))}">
  <div class="rail" aria-hidden="true"><span class="chip t${TIER[a.level_of_evidence]}">${esc(a.level_of_evidence)}</span></div>
  <div class="body">
    <p class="kicker">Level ${esc(a.level_of_evidence)} <span>${a.loe_source === "journal" ? "as stated by the journal" : "assigned by us"}</span></p>
    <h3>${esc(a.title.replace(/\.$/, ""))}</h3>
    <p class="byline">${esc(a.authors_short)} <i>${esc(a.journal_abbrev)}</i> ${esc(fmtDate(a.published_date))}</p>
    <p class="approved-line">Approved for publication by ${esc(a.approval.by)}, ${esc(dmy(a.approval.on))}. Revision ${esc(a.approval.hash.slice(0, 7))}.</p>
    <dl class="facts">
      <div><dt>Design</dt><dd>${esc(a.study_design)}</dd></div>
      ${a.sample_size ? `<div><dt>Sample</dt><dd>${esc(a.sample_size)}</dd></div>` : ""}
      <div><dt>Area</dt><dd>${esc(a.subspecialty_tags.join(", "))}</dd></div>
    </dl>
    ${(a.flags ?? []).map((f) => `<p class="flag" role="note"><b>Discrepancy in the abstract.</b> ${esc(f)}</p>`).join("")}
    <div class="finding"><p>${esc(a.monday_clinic_takeaway)}</p></div>
    <button type="button" class="reveal" hidden>Show what it found</button>
    <details class="appraise">
      <summary>PICO and limitations</summary>
      <dl class="pico">
        <div><dt>Population</dt><dd>${esc(a.pico.population)}</dd></div>
        <div><dt>Intervention</dt><dd>${esc(a.pico.intervention)}</dd></div>
        <div><dt>Comparison</dt><dd>${esc(a.pico.comparator)}</dd></div>
        <div><dt>Outcome</dt><dd>${esc(a.pico.outcome)}</dd></div>
      </dl>
      <p class="limh">Limitations</p>
      <ul class="lims">${a.key_limitations.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>
    </details>
    <div class="actions">
      <div class="triage" role="group" aria-label="Add to my list">
        <button type="button" data-t="read" aria-pressed="false">Read</button>
        <button type="button" data-t="teach" aria-pressed="false">Teach</button>
        <button type="button" data-t="skip" aria-pressed="false">Skip</button>
      </div>
      <button type="button" class="link copycite">Copy citation</button>
      <a class="link" href="https://doi.org/${esc(a.doi)}" rel="noopener noreferrer">Full text</a>
      <a class="link" href="https://pubmed.ncbi.nlm.nih.gov/${esc(a.pmid)}/" rel="noopener noreferrer">PubMed</a>
    </div>
  </div>
</article>`;

const citeEntry = (a) => `
<li class="cite-only" id="p-${esc(a.pmid)}" tabindex="-1">
  <h3>${esc(a.title.replace(/\.$/, ""))}</h3>
  <p class="byline">${esc(a.authors_short)} <i>${esc(a.journal_abbrev)}</i> ${esc(fmtDate(a.published_date))}</p>
  ${(a.notices ?? []).map((n) => `<p class="flag" role="note"><b>${n.type === "retraction" ? "Retracted." : n.type === "correction" ? "Corrected." : "Expression of concern."}</b> ${esc(n.text)}</p>`).join("")}
  ${(cur.withdrawals ?? []).filter((w) => w.pmid === a.pmid).map((w) => `<p class="flag" role="note"><b>Summary withdrawn ${esc(dmy(w.on))}.</b> ${esc(w.reason)}</p>`).join("")}
  <p class="held">${a.record ? `<strong>${a.record.status === "withheld" ? "Withheld pending clinical review." : "Clinical review pending: this revision is not yet approved."}</strong> ${esc(a.record.reason)} Revision ${esc(a.record.revision.slice(0, 7))}.` : WITHHELD_LINE}</p>
  <p class="actions"><a class="link" href="https://doi.org/${esc(a.doi)}" rel="noopener noreferrer">Full text</a> <a class="link" href="https://pubmed.ncbi.nlm.nih.gov/${esc(a.pmid)}/" rel="noopener noreferrer">PubMed ${esc(a.pmid)}</a></p>
</li>`;

const css = `
.cites{list-style:none;margin:0;padding:24px 0 8px;display:grid;gap:16px}.cite-only{background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:22px 26px;scroll-margin-top:90px}
.cite-only h3{font:500 21px/1.3 var(--serif);margin:0}.held{margin:10px 0 0;font-size:15px;color:var(--muted)}.cite-only .actions{margin-top:8px;border:0;padding:0}
.approved-line{margin:6px 0 0;font-size:13px;color:var(--muted)}.lit-archive{margin:14px 0 0;font-size:15px;color:var(--muted)}.lit-archive.archived{color:#7a2e12;font-weight:600}
:root{--t0:#0d4a3e;--t1:#1d6b59;--t2:#4b8f7b;--t3:#8bb7a8;--t4:#c4d9d0}
*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:76px}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 var(--sans);-webkit-font-smoothing:antialiased;font-variant-numeric:lining-nums}
a{color:var(--green);text-underline-offset:3px}
:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
button{font:inherit;color:inherit;cursor:pointer}
.w{width:min(1120px,92%);margin:0 auto}
.draft{margin:0;background:#7a2e12;color:#fff;text-align:center;font-size:14px;padding:7px 4%}
.site{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 0;border-bottom:1px solid var(--line)}
.site a{text-decoration:none}.brand{font:700 21px var(--serif);color:var(--ink);letter-spacing:-.02em}.brand span{color:var(--accent)}
.site nav{display:flex;gap:22px;font-size:15px}.site nav a{color:var(--muted)}.site nav a:hover{color:var(--ink)}
/* hero: headline and index on the left, the pyramid on the right */
.hero{display:grid;grid-template-columns:1fr 1fr;gap:40px;align-items:center;padding:52px 0 36px}
h1{font:400 clamp(38px,5vw,62px)/1.04 var(--serif);letter-spacing:-.03em;margin:0}
.issue{display:block;color:var(--green)}
.lede{font-size:18px;color:var(--muted);max-width:46ch;margin:18px 0 0}
.stage{position:relative;aspect-ratio:1/0.78;touch-action:none}
canvas{position:absolute;inset:0;width:100%;height:100%;cursor:grab}canvas:active{cursor:grabbing}
.tip{position:absolute;pointer-events:none;background:var(--deep);color:#fff;font-size:14px;line-height:1.35;padding:8px 11px;border-radius:6px;max-width:250px;opacity:0;transition:opacity .15s;transform:translate(-50%,22px);box-shadow:0 8px 20px rgba(17,61,53,.25)}
.tip.on{opacity:1}.tip b{display:block;font-size:12px;font-weight:400;opacity:.8}
.stagecap{font-size:14px;color:var(--muted);text-align:center;margin:4px 0 0}
/* at a glance */
.glance{border-top:2px solid var(--ink);margin:8px 0 0;padding:0;list-style:none}
.glance li{border-bottom:1px solid var(--line)}
.glance a{display:grid;grid-template-columns:44px 1fr auto;grid-template-areas:"c t s" "c m s";gap:2px 14px;padding:14px 6px;text-decoration:none;color:var(--ink);align-items:center}
.glance a:hover,.glance a.lit{background:var(--card)}
.glance .chip{grid-area:c}.rt{grid-area:t;font:400 19px/1.3 var(--serif)}.rm{grid-area:m;font-size:14px;color:var(--muted)}.rs{grid-area:s;font-size:14px;color:var(--green)}
.glance li[hidden]{display:none}
.chip{display:inline-grid;place-items:center;min-width:36px;height:28px;padding:0 6px;border-radius:4px;font:700 14px var(--sans);color:#fff}
.t0{background:var(--t0)}.t1{background:var(--t1)}.t2{background:var(--t2)}.t3{background:var(--t3);color:var(--ink)}.t4{background:var(--t4);color:var(--ink)}
.glancehead{display:flex;justify-content:space-between;align-items:baseline;margin:34px 0 0}
h2{font:400 26px/1.2 var(--serif);margin:0;letter-spacing:-.01em}
.glancehead p{margin:0;font-size:14px;color:var(--muted)}
/* tools bar */
.tools{position:sticky;top:0;z-index:10;background:rgba(249,248,242,.94);backdrop-filter:blur(8px);border-bottom:1px solid var(--line);margin-top:44px}
.tools .w{display:flex;flex-wrap:wrap;align-items:center;gap:10px 22px;padding:12px 0}
.seg{display:flex;border:1px solid var(--line);border-radius:6px;overflow:hidden;background:var(--paper)}
.seg button{border:0;background:none;padding:6px 12px;font-size:14px;border-left:1px solid var(--line)}.seg button:first-child{border-left:0}
.seg button[aria-pressed=true]{background:var(--ink);color:#fff}
.switch{display:flex;align-items:center;gap:8px;font-size:14px;cursor:pointer;margin-left:auto}.switch input{width:16px;height:16px;accent-color:var(--green)}
/* papers */
.papers{max-width:820px;padding:10px 0 20px}
.paper{display:grid;grid-template-columns:56px 1fr;gap:0 18px;padding:36px 0;border-bottom:1px solid var(--line)}
.paper[hidden]{display:none}
.paper:focus{outline:none}.paper:focus .rail .chip{box-shadow:0 0 0 3px var(--bg),0 0 0 6px var(--accent)}.paper.hit .body{animation:hit 1.6s ease-out}@keyframes hit{0%{background:#f6dfd3}100%{background:transparent}}
.rail{padding-top:4px}.rail .chip{width:44px;height:44px;font-size:16px;border-radius:50%}
.kicker{margin:0 0 6px;font-size:14px;font-weight:700;color:var(--green)}.kicker span{font-weight:400;color:var(--muted)}
.paper h3{font:400 clamp(22px,2.4vw,27px)/1.25 var(--serif);letter-spacing:-.015em;margin:0;max-width:30em}
.byline{margin:8px 0 0;font-size:15px;color:var(--muted)}.byline i{margin:0 .4em}
.facts{display:flex;flex-wrap:wrap;gap:8px 30px;margin:16px 0 0}.facts dt{font-size:12px;color:var(--muted)}.facts dd{margin:0;font-size:15px}
.flag{background:var(--warnbg);border-left:3px solid var(--warn);color:#4a2700;padding:10px 14px;font-size:15px;margin:18px 0 0}
.finding{margin:20px 0 0;padding:16px 20px;background:var(--card);border-radius:0 8px 8px 0;border-left:3px solid var(--green)}
.finding p{margin:0;font:400 19px/1.5 var(--serif)}
.hide-sum .finding{display:none}
.reveal{margin:20px 0 0;border:1px dashed var(--green);background:none;color:var(--green);padding:9px 16px;border-radius:6px;font-size:15px}
.appraise{margin:16px 0 0}.appraise summary{cursor:pointer;font-weight:700;font-size:15px;color:var(--green);padding:4px 0}
.pico{display:grid;grid-template-columns:1fr 1fr;gap:14px 28px;margin:12px 0 0}
.pico dt{font-size:13px;font-weight:700;color:var(--muted)}.pico dd{margin:2px 0 0;font-size:16px}
.limh{font-size:13px;font-weight:700;color:var(--muted);margin:16px 0 2px}.lims{margin:0;padding-left:20px;font-size:16px}
.actions{display:flex;flex-wrap:wrap;align-items:center;gap:10px 20px;margin-top:20px}
.triage{display:flex;border:1px solid var(--line);border-radius:6px;overflow:hidden;background:var(--paper)}
.triage button{border:0;border-left:1px solid var(--line);background:none;padding:6px 14px;font-size:14px}.triage button:first-child{border-left:0}
.triage button[aria-pressed=true]{background:var(--accent);color:#fff}
.link{display:inline-flex;align-items:center;min-height:44px;font-size:14px;background:none;border:0;padding:0;color:var(--green);text-decoration:underline;text-underline-offset:3px}
/* my list dock */
.dock{position:fixed;right:20px;bottom:20px;z-index:20;background:var(--deep);color:#fff;border-radius:10px;padding:12px 14px;box-shadow:0 10px 30px rgba(17,61,53,.25);display:flex;align-items:center;gap:12px;font-size:14px;transform:translateY(140%);transition:transform .3s;visibility:hidden}
.dock .keep{display:inline-flex;align-items:center;gap:6px;min-height:44px}.dock button{min-height:44px}.dock.on{transform:none;visibility:visible}.dock button{border:1px solid #ffffff55;background:none;color:#fff;border-radius:6px;padding:6px 12px;font-size:14px}
.end{max-width:820px;padding:20px 0 90px;font-size:15px;color:var(--muted)}
.end h2{color:var(--ink);font-size:22px;margin:26px 0 8px}.end ol{padding-left:20px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
@media(max-width:880px){.hero{grid-template-columns:1fr;gap:10px;padding:30px 0 10px}.stage{order:-1;aspect-ratio:1/0.8;max-width:520px;width:100%;margin:0 auto}
.paper{grid-template-columns:1fr;padding:28px 0}.rail{display:none}.pico{grid-template-columns:1fr}.switch{margin-left:0}
.glance a{grid-template-columns:40px 1fr;grid-template-areas:"c t" "c m"}.rs{display:none}.site nav{gap:14px;font-size:14px;overflow-x:auto;scrollbar-width:none}.site nav a{white-space:nowrap}.dock{left:12px;right:12px;justify-content:space-between}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}.tip{transition:none}.paper.hit .body{animation:none;outline:3px solid var(--accent)}.dock{transition:none}}
@media print{.draft,.site,.tools,.stage,.stagecap,.dock,.triage,.copycite,.reveal{display:none}.hero{display:block}.paper{break-inside:avoid}.appraise{display:block}.hide-sum .finding{display:block}}
/* Style B (Dec 2026): warm editorial theme, approved in Figma 17 Dec 2026 */
:root{--t0:#14233a;--t1:#25615a;--t2:#4f7f77;--t3:#b8cec8;--t4:#e4dccf}
.hero{grid-template-columns:minmax(0,1fr) minmax(0,1.05fr);gap:56px;padding:64px 0 48px}
.eyebrow{margin:0 0 14px;font:700 12.5px/1.3 var(--sans);letter-spacing:.14em;text-transform:uppercase;color:var(--accent)}
h1{font-weight:500;letter-spacing:-.025em}.issue{color:var(--accent);font-style:italic;font-weight:400}
.facts-row{display:flex;flex-wrap:wrap;gap:8px;margin:22px 0 0;padding:0;list-style:none}.facts-row li{background:var(--paper);border:1px solid var(--line);border-radius:999px;padding:5px 13px;font-size:13px;font-weight:600}
.art{margin:0;border-radius:18px;overflow:hidden;background:var(--card);aspect-ratio:1200/1088}.art img{display:block;width:100%;height:100%;object-fit:cover}
.glance{border-top:0;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:14px;margin:18px 0 0;counter-reset:g}
.glance li{border:0;counter-increment:g}
.glance a{display:flex;flex-direction:column;align-items:flex-start;gap:8px;height:100%;padding:18px;background:var(--paper);border:1px solid var(--line);border-radius:14px}
.glance a::before{content:counter(g,decimal-leading-zero);font:300 30px/1 var(--serif);color:var(--accent)}
.glance a:hover,.glance a.lit{background:var(--paper);border-color:var(--ink)}
.rt{font:600 15px/1.35 var(--sans)}.rm,.rs{font-size:13px}
.pyramid-disclosure{margin-top:18px;margin-bottom:16px}.pyramid-disclosure>summary,.method-disclosure>summary{cursor:pointer;font-weight:700;min-height:44px;padding:12px 0}.method-disclosure h2{display:inline;font:inherit;margin:0}.pyramid-disclosure .pyr{margin-top:0}
.pyr{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr);gap:40px;align-items:center;margin-top:40px;padding:24px 32px;background:var(--paper);border:1px solid var(--line);border-radius:18px}
.pyr .stage{aspect-ratio:1/0.62}.pyr .stagecap{text-align:left;font-size:16px;margin:10px 0 0}
.tools{background:rgba(255,253,249,.95)}
.seg{border:0;gap:6px;background:none;overflow:visible}
.seg button,.seg button:first-child{border:1px solid var(--line);border-radius:999px;background:var(--paper);padding:7px 15px;font-weight:500}
.seg button[aria-pressed=true]{background:var(--ink);border-color:var(--ink)}
.papers{max-width:none;display:grid;gap:22px;padding:40px 0 20px;counter-reset:p}
.paper{counter-increment:p;grid-template-columns:150px 1fr;gap:0 40px;padding:36px 40px;background:var(--paper);border:1px solid var(--line);border-radius:18px}
.rail::before{content:counter(p,decimal-leading-zero);display:block;font:300 56px/1 var(--serif);color:var(--accent);margin-bottom:12px}
.rail .chip{width:auto;height:26px;border-radius:6px;font-size:13px;padding:0 10px}
.paper h3{font-weight:500}
.facts{gap:8px}.facts div{background:var(--bg);border-radius:8px;padding:6px 12px}
.finding{border-radius:10px;border-left:0;background:var(--bg)}
.pico{grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.pico div{background:var(--bg);border-radius:10px;padding:12px 14px}.pico dt{color:var(--accent);text-transform:uppercase;letter-spacing:.08em;font-size:11px}
.actions{border-top:1px solid var(--line);padding-top:18px}
.triage{border:0;gap:8px;overflow:visible;background:none}
.triage button,.triage button:first-child{border:1px solid var(--ink);border-radius:999px;padding:8px 18px;font-weight:600}
.triage button[aria-pressed=true]{background:var(--ink);color:#fff}
.link{font-weight:600;text-decoration:none}.link:hover{text-decoration:underline}
.end{max-width:none;padding:24px 0 90px}
.caution{background:#f9e6de;border-radius:14px;padding:22px 26px;color:var(--ink);font-size:16px;margin:0}.caution b{display:block;color:#9c3d1d;margin-bottom:4px}
.steps{list-style:none;padding:0!important;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;counter-reset:s}
.steps li{counter-increment:s;background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:20px;color:var(--ink)}
.steps li::before{content:counter(s);display:block;font:300 34px/1 var(--serif);color:var(--accent);margin-bottom:10px}
@media(max-width:1000px){.glance{grid-template-columns:repeat(2,minmax(0,1fr))}.steps,.pico{grid-template-columns:1fr 1fr}}
@media(max-width:880px){.hero{grid-template-columns:1fr;gap:24px;padding:32px 0 16px}.art{order:-1;aspect-ratio:16/10}.pyr{grid-template-columns:1fr;padding:20px}.paper{grid-template-columns:1fr;padding:24px 20px}.glance,.steps,.pico{grid-template-columns:1fr}}
@media print{.art,.pyr{display:none}.paper{border:0;padding:20px 0}}
`;

const js = `
(()=>{
const papers=[...document.querySelectorAll(".paper")],rows=new Map([...document.querySelectorAll("[data-row]")].map(r=>[r.dataset.row,r]));
const KEY="orthosg-lit-${cur.issue_month}";
// the list stays in this tab unless the reader ticks "Keep on this device"
let kept=null;try{kept=JSON.parse(localStorage.getItem(KEY))}catch{}
const keep=document.getElementById("keeplist");keep.checked=!!kept;
const store={set(v){try{if(keep.checked)localStorage.setItem(KEY,JSON.stringify(v));else localStorage.removeItem(KEY)}catch{}}};
let picks=kept||{};
keep.addEventListener("change",()=>store.set(picks));
const status=document.getElementById("status");const say=m=>{status.textContent="";setTimeout(()=>status.textContent=m,30)};
async function copy(t){try{await navigator.clipboard.writeText(t);return true}catch{const a=document.createElement("textarea");a.value=t;document.body.append(a);a.select();let ok=false;try{ok=document.execCommand("copy")}catch{}a.remove();return ok}}
const reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
function go(p){p.scrollIntoView({behavior:reduce?"auto":"smooth",block:"start"});p.classList.remove("hit");void p.offsetWidth;p.classList.add("hit");p.focus({preventScroll:true})}

// my list dock
const dock=document.getElementById("dock"),dockN=document.getElementById("dockn"),exp=document.getElementById("export");
function syncDock(){const n=papers.filter(p=>["read","teach"].includes(picks[p.dataset.pmid])).length;dockN.textContent=n+(n===1?" paper":" papers")+" on my list";dock.classList.toggle("on",n>0)}
exp.addEventListener("click",async()=>{const g={teach:[],read:[]};papers.forEach(p=>{const v=picks[p.dataset.pmid];if(g[v])g[v].push(p.dataset.cite)});
  const txt=["Paediatric orthopaedic literature, ${fmtMonth(cur.issue_month)}",...(g.teach.length?["","To teach:",...g.teach.map((c,i)=>(i+1)+". "+c)]:[]),...(g.read.length?["","To read:",...g.read.map((c,i)=>(i+1)+". "+c)]:[])].join("\\n");
  const ok=await copy(txt);exp.textContent=ok?"Copied":"Copy failed";say(ok?"List copied":"Copy failed");setTimeout(()=>exp.textContent="Copy list",1800)});
papers.forEach(p=>{
  const bs=p.querySelectorAll(".triage button"),sync=()=>bs.forEach(b=>b.setAttribute("aria-pressed",picks[p.dataset.pmid]===b.dataset.t));
  bs.forEach(b=>b.addEventListener("click",()=>{const id=p.dataset.pmid;picks[id]=picks[id]===b.dataset.t?undefined:b.dataset.t;store.set(picks);sync();syncDock();draw()}));sync();
  p.querySelector(".copycite").addEventListener("click",async e=>{const ok=await copy(p.dataset.cite);e.target.textContent=ok?"Copied":"Copy failed";say(ok?"Citation copied":"Copy failed");setTimeout(()=>e.target.textContent="Copy citation",1800)});
  const r=p.querySelector(".reveal");r.addEventListener("click",()=>{p.classList.remove("hide-sum");r.hidden=true});
});
syncDock();

// filters, order, appraise-first
const list=document.getElementById("papers"),glance=document.getElementById("glance");let tag="all";
document.querySelectorAll("[data-f]").forEach(b=>b.addEventListener("click",()=>{tag=b.dataset.f;document.querySelectorAll("[data-f]").forEach(x=>x.setAttribute("aria-pressed",x===b));let n=0;
  papers.forEach(p=>{const s=tag==="all"||p.dataset.tags.split(" ").includes(tag);p.hidden=!s;rows.get(p.dataset.pmid).parentElement.hidden=!s;n+=s});say(n+" paper"+(n===1?"":"s")+" shown");draw()}));
document.querySelectorAll("[data-s]").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll("[data-s]").forEach(x=>x.setAttribute("aria-pressed",x===b));
  const k=b.dataset.s,sorted=[...papers].sort((a,c)=>k==="date"?c.dataset.date.localeCompare(a.dataset.date):a.dataset.tier-c.dataset.tier);
  sorted.forEach(p=>{list.append(p);glance.append(rows.get(p.dataset.pmid).parentElement)});say(k==="date"?"Newest first":"Strongest evidence first")}));
document.getElementById("hidesum").addEventListener("change",e=>{papers.forEach(p=>{p.classList.toggle("hide-sum",e.target.checked);p.querySelector(".reveal").hidden=!e.target.checked;p.querySelector(".appraise").open=e.target.checked});say(e.target.checked?"Findings hidden. PICO shown first.":"Findings shown")});
rows.forEach((r,id)=>{r.addEventListener("click",e=>{e.preventDefault();go(document.getElementById("p-"+id))});r.addEventListener("mouseenter",()=>{hover=id;draw()});r.addEventListener("mouseleave",()=>{hover=null;draw()})});

// 3D evidence pyramid
const cv=document.getElementById("pyr"),ctx=cv.getContext("2d"),tip=document.getElementById("tip");
const COL=["#0d4a3e","#1d6b59","#4b8f7b","#8bb7a8","#c4d9d0"],NAMES=["I","II","III","IV","V"];
let yaw=0.75,pitch=0.32,drag=null,hover=null,dpr=1,W=0,H=0,FF=getComputedStyle(document.body).fontFamily;
const T=[];for(let i=0;i<5;i++){const y0=1.05-i*0.44,y1=y0-0.4;T.push({y0,y1,w0:i?1.3*i/5+0.03:0,w1:1.3*(i+1)/5})}
const counts=[0,0,0,0,0];papers.forEach(p=>counts[+p.dataset.tier]++);
function rot([x,y,z]){const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);const X=x*cy+z*sy;let Z=-x*sy+z*cy;const Y=y*cp-Z*sp;Z=y*sp+Z*cp;return[X,Y,Z]}
function proj([x,y,z]){const f=4/(4+z),s=Math.min(W*0.6,H*0.95)*0.42;return[W/2+28+x*s*f,H*0.5-(y-0.05)*s*f,z]}
function shadeHex(h,k){const n=parseInt(h.slice(1),16),r=n>>16,g=n>>8&255,b=n&255,m=v=>Math.round(Math.max(0,Math.min(255,k>1?v+(255-v)*(k-1):v*k)));return"rgb("+m(r)+","+m(g)+","+m(b)+")"}
function marks(){const out=[],per=[0,0,0,0,0],F=[[1,0],[0,1],[-1,0],[0,-1]];
  papers.forEach(p=>{const t=+p.dataset.tier,k=per[t]++%4,tt=T[t],ym=(tt.y0+tt.y1)/2,wm=(tt.w0+tt.w1)/2+0.02,[fx,fz]=F[(k+t)%4],[sx,sy,z]=proj(rot([fx*wm,ym,fz*wm]));out.push({p,sx,sy,z})});return out}
function draw(){
  if(!W)return;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);
  // ground shadow
  const g=proj(rot([0,T[4].y1-0.02,0]));ctx.save();ctx.translate(g[0],g[1]+6);ctx.scale(1,0.28);const rg=ctx.createRadialGradient(0,0,10,0,0,W*0.38);rg.addColorStop(0,"rgba(17,61,53,.22)");rg.addColorStop(1,"rgba(17,61,53,0)");ctx.fillStyle=rg;ctx.beginPath();ctx.arc(0,0,W*0.38,0,7);ctx.fill();ctx.restore();
  const faces=[],C=[[-1,-1],[1,-1],[1,1],[-1,1]];
  T.forEach((t,i)=>{const top=C.map(([a,b])=>rot([a*t.w0,t.y0,b*t.w0])),bot=C.map(([a,b])=>rot([a*t.w1,t.y1,b*t.w1]));
    for(let k=0;k<4;k++){const q=[top[k],top[(k+1)%4],bot[(k+1)%4],bot[k]],z=q.reduce((s,v)=>s+v[2],0)/4;
      const ux=q[1][0]-q[0][0],uy=q[1][1]-q[0][1],uz=q[1][2]-q[0][2],vx=q[3][0]-q[0][0],vy=q[3][1]-q[0][1],vz=q[3][2]-q[0][2];
      let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const L=Math.hypot(nx,ny,nz)||1;nx/=L;ny/=L;nz/=L;
      if(nz>0.02)continue; // back face
      faces.push({q,z,i,l:0.62+0.5*Math.max(0,-0.55*nx+0.55*ny-0.62*nz)})}
    if(t.w0>0)faces.push({q:top,z:top.reduce((s,v)=>s+v[2],0)/4,i,l:1.12,cap:1})});
  faces.sort((a,b)=>b.z-a.z);
  faces.forEach(f=>{const P=f.q.map(proj);ctx.beginPath();P.forEach(([x,y],j)=>j?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
    if(!counts[f.i]){ctx.fillStyle="rgba(196,217,208,"+(f.cap?0.25:0.18)+")";ctx.fill();ctx.setLineDash([4,4]);ctx.strokeStyle="rgba(74,95,90,.45)";ctx.lineWidth=1;ctx.stroke();ctx.setLineDash([]);return}
    const gr=ctx.createLinearGradient(P[0][0],P[0][1],P[3][0],P[3][1]);gr.addColorStop(0,shadeHex(COL[f.i],f.l*1.06));gr.addColorStop(1,shadeHex(COL[f.i],f.l*0.9));
    ctx.fillStyle=gr;ctx.fill();ctx.strokeStyle="rgba(255,255,255,.55)";ctx.lineWidth=1;ctx.stroke()});
  // level labels with leader lines on the left
  ctx.font="13px "+FF;ctx.textBaseline="middle";
  T.forEach((t,i)=>{const ym=(t.y0+t.y1)/2,wm=(t.w0+t.w1)/2;let mx=1e9,my=0;C.forEach(([a,b])=>{const[x,y]=proj(rot([a*wm,ym,b*wm]));if(x<mx){mx=x;my=y}});
    ctx.font=(counts[i]?"700 ":"")+"13px "+FF;const tw=ctx.measureText("Level "+NAMES[i]).width;const lx=Math.max(tw+4,Math.min(mx-40,W/2-150));ctx.strokeStyle="rgba(74,95,90,.35)";ctx.beginPath();ctx.moveTo(lx+6,my);ctx.lineTo(mx-6,my);ctx.stroke();
    ctx.textAlign="right";ctx.fillStyle=counts[i]?"#142f2c":"#8a9c96";ctx.font=(counts[i]?"700 ":"")+"13px "+FF;ctx.fillText("Level "+NAMES[i],lx+2,my)});
  const mk=marks().sort((a,b)=>b.z-a.z);
  mk.forEach(m=>{if(m.p.hidden)return;const front=m.z<=0.02,on=hover===m.p.dataset.pmid,mine=["read","teach"].includes(picks[m.p.dataset.pmid]);const r=on?10:7.5;
    ctx.globalAlpha=front?1:0.35;ctx.beginPath();ctx.arc(m.sx,m.sy,r+3,0,7);ctx.fillStyle="rgba(255,255,255,.9)";ctx.fill();
    ctx.beginPath();ctx.arc(m.sx,m.sy,r,0,7);ctx.fillStyle=mine?"#c4552f":on?"#142f2c":"#fffefa";ctx.fill();ctx.lineWidth=2;ctx.strokeStyle="#142f2c";ctx.stroke();
    if(front){ctx.font="700 13px "+FF;ctx.textAlign=m.sx>W/2?"left":"right";const tx=m.sx+(m.sx>W/2?15:-15);ctx.lineWidth=4;ctx.strokeStyle="rgba(249,248,242,.9)";ctx.strokeText(m.p.dataset.short,tx,m.sy);ctx.fillStyle="#142f2c";ctx.fillText(m.p.dataset.short,tx,m.sy)}
    ctx.globalAlpha=1});
  draw.mk=mk;
  rows.forEach((r,id)=>r.classList.toggle("lit",hover===id));
}
function size(){const r=cv.getBoundingClientRect();dpr=Math.min(2,devicePixelRatio||1);W=r.width;H=r.height;cv.width=W*dpr;cv.height=H*dpr;draw()}
function pick(e){const r=cv.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;return(draw.mk||[]).filter(m=>!m.p.hidden&&m.z<=0.02&&Math.hypot(m.sx-x,m.sy-y)<16).sort((a,b)=>a.z-b.z)[0]}
function showTip(m){if(!m){tip.classList.remove("on");return}tip.innerHTML="";const b=document.createElement("b");b.textContent="Level "+m.p.dataset.level+", "+m.p.dataset.short;tip.append(b,document.createTextNode(m.p.dataset.title));tip.style.left=m.sx+"px";tip.style.top=m.sy+"px";tip.classList.add("on")}
cv.addEventListener("pointerdown",e=>{drag={x:e.clientX,y:e.clientY,yaw,pitch,moved:false};cv.setPointerCapture(e.pointerId)});
cv.addEventListener("pointermove",e=>{if(drag){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>4)drag.moved=true;yaw=drag.yaw+dx*0.01;pitch=Math.max(0.05,Math.min(0.85,drag.pitch+dy*0.006));showTip(null);draw()}
  else{const m=pick(e),h=m?m.p.dataset.pmid:null;if(h!==hover){hover=h;cv.style.cursor=h?"pointer":"grab";draw()}showTip(m)}});
cv.addEventListener("pointerleave",()=>{if(!drag){hover=null;showTip(null);draw()}});
cv.addEventListener("pointerup",e=>{if(drag&&!drag.moved){const m=pick(e);if(m)go(m.p)}drag=null});
cv.addEventListener("keydown",e=>{if(e.key==="ArrowLeft"||e.key==="ArrowRight"){yaw+=e.key==="ArrowLeft"?-0.2:0.2;draw();e.preventDefault()}});
new ResizeObserver(size).observe(cv);size();
document.addEventListener("keydown",e=>{if(e.target.closest("input,textarea,canvas")||e.metaKey||e.ctrlKey||e.altKey)return;if(e.key!=="j"&&e.key!=="k")return;
  const vis=[...list.querySelectorAll(".paper:not([hidden])")],i=vis.indexOf(document.activeElement.closest?.(".paper")),n=vis[Math.max(0,Math.min(vis.length-1,i+(e.key==="j"?1:-1)))];if(n)go(n)});
})();
`;

const sha = (s) => "sha256-" + createHash("sha256").update(s).digest("base64");
const csp = `default-src 'none'; img-src 'self' data:; connect-src 'self'; style-src '${sha(css)}' 'self'; font-src 'self'; script-src '${sha(js)}' 'self'; base-uri 'none'; form-action 'none'`;
const isHub = !/\/\d{4}-\d{2}$/.test(canonical);
const pageTitle = isHub
  ? "Monthly paediatric orthopaedic literature digest · OrthoSG"
  : `Paediatric orthopaedic literature, ${fmtMonth(cur.issue_month)} · OrthoSG`;
const pageDesc = arts.length
  ? `Paediatric orthopaedic papers for ${fmtMonth(cur.issue_month)}: ${reviewStatus(cur)}`
  : `Paediatric orthopaedic papers for ${fmtMonth(cur.issue_month)}, as citations checked against PubMed. Summaries are withheld until a clinician approves the exact wording.`;
const m = cur.audit_metadata;
const range = `${fmtDate(m.window_from)} and ${fmtDate(m.window_to)}`;
const levelSummary = !arts.length ? "" : [0,1,2,3,4].map((i) => `Level ${TIERNAME[i]}: ${arts.filter((a) => TIER[a.level_of_evidence] === i).length}`).join(". ");

// only what the issue file records: dates, sources and the review method; no reviewer is named for an automated issue
const ld = { "@context": "https://schema.org", "@type": "CollectionPage", url: canonical, name: pageTitle, description: pageDesc, inLanguage: "en-GB", isAccessibleForFree: true,
  isPartOf: { "@type": "CollectionPage", name: "OrthoSG literature digest", url: canonical.replace(/\/\d{4}-\d{2}$/, ""), isPartOf: siteRef },
  ...(sample ? {} : { creativeWorkStatus: reviewStatus(cur) }),
  ...(cur.reviewed_at ? { datePublished: cur.reviewed_at.slice(0, 10) } : {}),
  hasPart: cur.articles.map((a) => ({ "@type": "ScholarlyArticle", name: a.title, sameAs: `https://doi.org/${a.doi}`, identifier: `PMID ${a.pmid}` })) };

return (`<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>${esc(pageTitle)}</title>
<meta name="description" content="${esc(pageDesc)}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="OrthoSG">
<meta property="og:title" content="${esc(pageTitle)}">
<meta property="og:description" content="${esc(pageDesc)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="https://www.orthosg.org/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>
${sample ? '<meta name="robots" content="noindex,nofollow">\n' : ""}<style>${css}</style>
${SHELL_ASSETS.join("\n")}
<script src="/_vercel/insights/script.js" defer></script>
</head>
<body>
${sample ? '<p class="draft">Draft issue. Not published.</p>' : ""}
<a class="osg-skip" href="#main">Skip to content</a>
${shellHeader("/literature")}
<main id="main">
<section class="w hero">
  <div>
    <p class="eyebrow">Monthly digest</p>
    <h1>Paediatric orthopaedic literature <span class="issue">${esc(fmtMonth(cur.issue_month))}</span></h1>
    <p class="lede">${cur.articles.length} of ${m.candidates_fetched} papers added to PubMed between ${esc(range)}, chosen for study design and relevance to clinic. For healthcare professionals. ${esc(reviewStatus(cur))}${arts.length ? " Each summary is based on the abstract only." : ""}</p>
    <ul class="facts-row" aria-label="This issue"><li>${cur.articles.length} ${cur.articles.length === 1 ? "paper" : "papers"}</li>${arts.length ? `<li>${arts[0].level_of_evidence === arts[arts.length - 1].level_of_evidence ? `Level ${esc(arts[0].level_of_evidence)}` : `Levels ${esc(arts[0].level_of_evidence)}–${esc(arts[arts.length - 1].level_of_evidence)}`}</li>` : "<li>Citations only</li>"}<li>${cur.status === "published" ? `Released ${esc(fmtDate(released))}` : "Draft"}</li></ul>
    ${released && cur.status === "published" ? `<p class="lit-archive" data-lit-issued="${esc(released)}">Latest issue, released ${esc(fmtDate(released))}.</p>` : ""}
  </div>
  <figure class="art"><img src="/img/literature-hero.webp" alt="" width="1200" height="1088" fetchpriority="high" decoding="async"></figure>
</section>
${arts.length ? `<section class="w" aria-labelledby="g-h">
  <div class="glancehead"><h2 id="g-h">Approved summaries</h2><p>Ordered by level of evidence</p></div>
  <ol class="glance" id="glance">${arts.map(row).join("")}</ol>
</section>
<details class="w pyramid-disclosure"><summary>Explore the evidence pyramid</summary><section class="pyr" aria-labelledby="pyr-h">
  <div class="stage"><canvas id="pyr" tabindex="0" role="img" aria-label="Evidence pyramid for the approved summaries. ${esc(levelSummary)}. Arrow keys turn it."></canvas><div class="tip" id="tip" aria-hidden="true"></div></div>
  <div><h2 id="pyr-h">Evidence pyramid</h2><p class="stagecap">Each marker is one paper with an approved summary, placed by its level of evidence. Drag to turn, or select a marker to open the paper.</p></div>
</section></details>
<div class="tools"><div class="w">
  <div class="seg" role="group" aria-label="Subspecialty"><button type="button" data-f="all" aria-pressed="true">All</button>${tags.map((t) => `<button type="button" data-f="${esc(slug(t))}" aria-pressed="false">${esc(t)}</button>`).join("")}</div>
  <div class="seg" role="group" aria-label="Order"><button type="button" data-s="level" aria-pressed="true">Strongest evidence</button><button type="button" data-s="date" aria-pressed="false">Newest</button></div>
  <label class="switch"><input type="checkbox" id="hidesum"> Appraise first (hide findings)</label>
</div></div>` : ""}
<div class="w">
  ${arts.length ? `<div class="papers" id="papers">${arts.map(entry).join("")}</div>` : ""}
  ${cites.length ? `<section aria-labelledby="c-h"><div class="glancehead"><h2 id="c-h">${arts.length ? "Citations awaiting clinician approval" : "Papers in this issue"}</h2><p>Title, authors and journal as PubMed records them</p></div>
  <ol class="cites">${cites.map(citeEntry).join("")}</ol></section>` : ""}
  <section class="end" aria-labelledby="m-h">
    <p class="caution"><b>Before you change practice</b>Abstracts can leave out harms, losses to follow-up and analysis problems that appear in the full paper. Read the full text before changing practice.</p>
    <details class="method-disclosure"><summary><h2 id="m-h">How this issue was put together</h2></summary>
    <ol class="steps">
      <li>PubMed was searched for papers added between ${esc(range)} in core paediatric orthopaedic journals.</li>
      <li>Papers were ranked by study design and clinical relevance. Draft summaries draw only on each abstract.</li>
      <li>Each PMID, DOI and title was matched against its PubMed record. Papers that failed were removed (${m.dropped_count} this month).</li>
      <li>${cur.status !== "published" ? "Awaiting release." : `Citations released on ${esc(fmtDate(released))} after the checks above. A summary appears only after a clinician approves its exact wording; any later change withdraws it until approved again.`}</li>
    </ol></details>
    ${issues.filter((x) => x !== cur && x.status === "published").length ? `<h2>Past issues</h2><ul>${issues.filter((x) => x !== cur && x.status === "published").map((x) => `<li><a href="/literature/${esc(x.issue_month)}">${esc(fmtMonth(x.issue_month))}</a>, ${x.articles.length} papers</li>`).join("")}</ul>` : ""}
    <p>Bibliographic data from <a href="https://pubmed.ncbi.nlm.nih.gov/" rel="noopener noreferrer">PubMed</a>, US National Library of Medicine. No patient data. Generated ${esc(fmtDate(cur.generated_at.slice(0, 10)))}.</p>
  </section>
</div>
</main>
${shellFooter}
${arts.length ? `<div class="dock" id="dock" role="region" aria-label="My list"><span id="dockn"></span><label class="keep"><input type="checkbox" id="keeplist"> Keep on this device</label><button type="button" id="export">Copy list</button></div>
<p id="status" class="sr" role="status" aria-live="polite"></p>
<script>${js}</script>` : ""}
<script src="/lit-archive.js" defer></script>
</body>
</html>
`);
}

// /literature: a short index of dated issues. Each issue has one permanent page of its own, so nothing is published twice.
// Every paper keeps its #p-<pmid> anchor here, and a link that arrives with one goes on to the paper in its issue.
export function renderIndex(issues, { canonical }) {
  const live = issues.filter((x) => x.status === "published");
  const title = "Paediatric orthopaedic literature digest · OrthoSG";
  const desc = "Monthly digest of new paediatric orthopaedic papers from PubMed. Citations are checked automatically; a summary appears only after a clinician approves its exact wording.";
  const js = `const go=()=>{const m=/^#p-\\d+$/.exec(location.hash),a=m&&document.querySelector("a[data-p='"+m[0].slice(3)+"']");if(a)location.replace(a.href)};go();addEventListener("hashchange",go);`;
  const css = `*{box-sizing:border-box}body{margin:0;background:var(--osg-paper);color:var(--osg-ink);font:400 17px/1.6 var(--osg-sans)}
.w{width:min(1180px,calc(100% - 64px));margin:0 auto}.intro{padding:clamp(28px,4vw,56px) 0 12px}.intro h1{margin:0}.lede{max-width:60ch;margin:14px 0 0;font-size:19px;color:var(--osg-slate)}
.issue-block{border-top:1px solid var(--osg-line-2);padding:24px 0 36px;display:grid;grid-template-columns:minmax(0,.7fr) minmax(0,1.3fr);gap:12px 48px}
h2{margin:0;font:400 30px/1.2 var(--osg-serif)}.issue-block p{margin:8px 0 0;font-size:15px;color:var(--osg-slate)}.issue-block .button{margin-top:16px}
#main ol{list-style:none;margin:0;padding:0}#main li{border-bottom:1px solid var(--osg-line);scroll-margin-top:140px}#main li a{display:grid;grid-template-columns:44px 1fr;gap:0 12px;padding:12px 0;min-height:44px;color:inherit;text-decoration:none}
#main li a:hover .t{color:var(--osg-teal-ink);text-decoration:underline;text-underline-offset:4px}.lv{font:600 13px/2 var(--osg-mono);color:var(--osg-teal-ink)}.t{font:400 19px/1.35 var(--osg-serif)}.m{grid-column:2;font-size:14px;color:var(--osg-slate)}
.lit-archive{color:var(--osg-slate);font-size:15px}.lit-archive.archived{color:#7a2e12;font-weight:600}
@media(max-width:860px){.w{width:calc(100% - 36px)}.issue-block{grid-template-columns:1fr}}`;
  const sha = (t) => `'sha256-${createHash("sha256").update(t).digest("base64")}'`;
  const ld = { "@context": "https://schema.org", "@type": "CollectionPage", url: canonical, name: "OrthoSG literature digest", description: desc, inLanguage: "en-GB", isAccessibleForFree: true, isPartOf: siteRef,
    ...(live.length ? { creativeWorkStatus: reviewStatus(live[0]) } : {}),
    hasPart: live.map((x) => ({ "@type": "CollectionPage", creativeWorkStatus: reviewStatus(x), name: `Paediatric orthopaedic literature, ${fmtMonth(x.issue_month)}`, url: `${canonical}/${x.issue_month}` })) };
  const block = (x) => {
    const ok = x.articles.filter((a) => !a.withheld).sort((a, b) => TIER[a.level_of_evidence] - TIER[b.level_of_evidence]);
    const arts = [...ok, ...x.articles.filter((a) => a.withheld)];
    const short = (t) => { const v = t.replace(/\.$/, "").split(/:\s/)[0]; return v.length > 90 ? v.slice(0, 88).replace(/\s\S*$/, "") + "…" : v; };
    const li = (a) => a.withheld
      ? `<li id="p-${esc(a.pmid)}"><a data-p="${esc(a.pmid)}" href="/literature/${x.issue_month}#p-${esc(a.pmid)}"><span class="lv" title="Citation only">Cit.</span><span class="t">${esc(short(a.title))}</span><span class="m">${esc(a.journal_abbrev)} ${esc(a.published_date.slice(0, 4))}. Citation only, summary awaiting clinician approval</span></a></li>`
      : `<li id="p-${esc(a.pmid)}"><a data-p="${esc(a.pmid)}" href="/literature/${x.issue_month}#p-${esc(a.pmid)}"><span class="lv" title="Level of evidence ${esc(a.level_of_evidence)}">${esc(a.level_of_evidence)}</span><span class="t">${esc(a.home_title)}</span><span class="m">${esc(a.home_meta)}</span></a></li>`;
    return `<section class="w issue-block" aria-labelledby="i-${x.issue_month}">
  <div><h2 id="i-${x.issue_month}">${esc(fmtMonth(x.issue_month))}</h2>
    <p>${arts.length} papers from ${x.audit_metadata.candidates_fetched} added to PubMed. Released ${esc(fmtDate(x.reviewed_at.slice(0, 10)))}. ${esc(reviewStatus(x))}</p>
    <a class="button" href="/literature/${x.issue_month}">Read the ${esc(fmtMonth(x.issue_month))} issue</a></div>
  <ol>${arts.map(li).join("\n")}</ol>
</section>`;
  };
  return `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data:; connect-src 'self'; style-src ${sha(css)} 'self'; font-src 'self'; script-src ${sha(js)} 'self'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="OrthoSG">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="https://www.orthosg.org/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>
<style>${css}</style>
${SHELL_ASSETS.join("\n")}
<script src="/_vercel/insights/script.js" defer></script>
</head>
<body>
<a class="osg-skip" href="#main">Skip to content</a>
${shellHeader("/literature")}
<main id="main">
<section class="w intro">
  <h1>Literature digest</h1>
  <p class="lede">A few new paediatric orthopaedic papers each month, chosen for study design and relevance to clinic. Read the full paper before changing practice.</p>
</section>
${live.length ? `<p class="w lit-archive" data-lit-issued="${esc(live[0].reviewed_at.slice(0, 10))}">Latest issue, released ${esc(fmtDate(live[0].reviewed_at.slice(0, 10)))}.</p>` : ""}
${live.map(block).join("\n")}
</main>
${shellFooter}
<script>${js}</script>
<script src="/lit-archive.js" defer></script>
</body>
</html>
`;
}
