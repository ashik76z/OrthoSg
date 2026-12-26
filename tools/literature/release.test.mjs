// node --test tools/literature/release.test.mjs : silence never publishes a summary (owner brief, 26 Dec 2026).
// Synthetic fixtures only (fictional PMIDs 41xxxxxx and sentinel wording). No network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, cpSync, mkdtempSync, rmSync, readdirSync, statSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { publicIssue, decide, litRevision, metadataOnly, archiveState, noticesFrom, hasInterpretation } from "./quarantine.mjs";
import { releaseMetadata, approve, withdraw, due, arrival, reviewSheet } from "./release.mjs";
import { parse, checkArticle } from "./verify-lib.mjs";
import { audit } from "../site/approvals.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SENTINEL = "Zebra-quartz sentinel finding";
const art = (n, extra = {}) => ({ id: `fx-${n}`, pmid: `4100000${n}`, doi: `10.1000/fx.${n}`, title: `Synthetic fixture paper ${n}.`, authors_short: "Fixture A et al.",
  journal_abbrev: "J Pediatr Orthop", published_date: "2027-01-02", subspecialty_tags: ["Trauma"], study_design: "Retrospective Cohort", level_of_evidence: "III", loe_source: "assigned",
  sample_size: "40 children", pico: { population: "Children", intervention: "Fixture", comparator: "None", outcome: `${SENTINEL} ${n} in the outcome` },
  monday_clinic_takeaway: `${SENTINEL} ${n}: in this fixture cohort the authors report an association.`, key_limitations: ["Synthetic fixture"], flags: [],
  home_title: `${SENTINEL} title ${n}`, home_meta: "Retrospective cohort, 40 children", home_finding: `${SENTINEL} ${n}, reported by the fixture authors for testing.`, ...extra });
const draft = () => ({ issue_month: "2027-01", generated_at: "2027-01-03T10:00:00+08:00", reviewed_by: null, status: "draft", reviewed_at: null,
  audit_metadata: { source: "PubMed", candidates_fetched: 30, selected: 3, verified_count: 3, dropped_count: 0, window_from: "2026-12-10", window_to: "2027-01-02", model_id: "fixture", query_version: "1" },
  articles: [art(1), art(2), art(3)] });
const REG = () => ({ approver: "Ashik", items: [] });
const NOW = "2027-01-06T03:00:00Z";

// ---------- a full copy of the site, built for real ----------
function site() {
  const dir = mkdtempSync(join(tmpdir(), "osg-lit-"));
  cpSync(ROOT, dir, { recursive: true, filter: (s) => !s.includes(`${ROOT}/.git`) });
  const run = (...a) => execFileSync("node", a, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const build = () => { run("tools/literature/build.mjs"); run("tools/site/build.mjs"); run("tools/pwa/build.mjs"); };
  const put = (issue, reg) => { writeFileSync(join(dir, "content/literature", `${issue.issue_month}.json`), JSON.stringify(issue, null, 2) + "\n");
    if (reg) { const r = JSON.parse(readFileSync(join(dir, "content/site/approvals.json"), "utf8")); r.items = [...r.items.filter((i) => i.kind !== "literature"), ...reg.items]; writeFileSync(join(dir, "content/site/approvals.json"), JSON.stringify(r, null, 2) + "\n"); } };
  // everything Vercel serves: the tree minus .vercelignore
  const ignored = readFileSync(join(dir, ".vercelignore"), "utf8").split(/\s+/).filter(Boolean).map((x) => x.replace(/\/$/, ""));
  const served = () => { const out = []; const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f), rel = relative(dir, p); if (ignored.includes(rel.split("/")[0]) || rel.startsWith(".git")) continue;
    if (statSync(p).isDirectory()) walk(p); else if (/\.(html|js|json|xml|txt|webmanifest|css)$/.test(f)) out.push([rel, readFileSync(p, "utf8")]); } }; walk(dir); return out; };
  const leaks = () => served().filter(([, t]) => t.includes(SENTINEL)).map(([f]) => f);
  return { dir, run, build, put, served, leaks, done: () => rmSync(dir, { recursive: true, force: true }) };
}

// ---------- pure rules ----------
test("72 hours of silence: the pull request is due, and only citations survive", () => {
  const prs = [
    { number: 7, headRefName: "literature/2027-01", isCrossRepository: false, createdAt: "2027-01-03T02:00:00Z", labels: [] },
    { number: 8, headRefName: "literature/2027-02", isCrossRepository: false, createdAt: "2027-01-05T02:00:00Z", labels: [] },
    { number: 9, headRefName: "literature/2026-11", isCrossRepository: false, createdAt: "2026-11-03T02:00:00Z", labels: [{ name: "hold" }] },
    { number: 10, headRefName: "literature/2026-10", isCrossRepository: true, createdAt: "2026-10-03T02:00:00Z", labels: [] },
    { number: 11, headRefName: "feature/x", isCrossRepository: false, createdAt: "2026-10-03T02:00:00Z", labels: [] }];
  assert.deepEqual(due(prs, NOW), [{ number: 7, month: "2027-01" }]);
  // the REST shape works too
  assert.deepEqual(due([{ number: 7, head: { ref: "literature/2027-01", repo: { full_name: "a/b" } }, base: { repo: { full_name: "a/b" } }, created_at: "2027-01-03T02:00:00Z", labels: [] }], NOW), [{ number: 7, month: "2027-01" }]);
  const { issue, withheld } = releaseMetadata(draft(), REG(), NOW);
  assert.equal(issue.status, "published"); assert.equal(issue.review_type, "metadata"); assert.equal(issue.reviewed_by, null);
  assert.deepEqual(withheld, ["41000001", "41000002", "41000003"]);
  assert.ok(issue.articles.every((a) => !hasInterpretation(a)));
  assert.doesNotMatch(JSON.stringify(issue), new RegExp(SENTINEL));
  // approving later keeps the first release date, so the 45-day archive clock is not reset by an approval
  const later = approve({ ...draft(), status: "published", review_type: "metadata", reviewed_at: "2027-01-06T03:00:00Z" }, REG(), { evidence: "Owner's written reply approving C1", pmids: ["41000001"], on: "2027-01-20", reviewerLabel: "r", nowISO: "2027-01-20T03:00:00Z" });
  assert.equal(later.issue.reviewed_at, "2027-01-06T03:00:00Z");
  assert.equal(later.issue.review_type, "clinician");
});

test("wrong or stale approval withholds the summary; only the named approver's current revision shows it", () => {
  const d = draft(), a = d.articles[0], good = { id: "lit-2027-01-41000001", kind: "literature", issue: "2027-01", pmid: "41000001", status: "approved", approver: "Ashik", approved_on: "2027-01-05", hash: litRevision(a), evidence: "fixture" };
  assert.equal(decide("2027-01", a, { approver: "Ashik", items: [good] }).show, true);
  assert.equal(decide("2027-01", a, { approver: "Ashik", items: [{ ...good, approver: "Someone else" }] }).reason, "wrong-approver");
  assert.equal(decide("2027-01", a, { approver: "Ashik", items: [{ ...good, hash: "0000000000000000" }] }).reason, "stale-approval");
  assert.equal(decide("2027-01", a, { approver: "Ashik", items: [{ ...good, status: "pending", hash: undefined }] }).reason, "pending");
  assert.equal(decide("2027-01", a, REG()).reason, "no-approval");
  // one changed word after approval: stale, withheld, and the register check fails until it is approved again
  const edited = structuredClone(d); edited.articles[0].home_finding = edited.articles[0].home_finding.replace("reported", "shown");
  assert.equal(decide("2027-01", edited.articles[0], { approver: "Ashik", items: [good] }).reason, "stale-approval");
  const rd = (p) => { if (p === "content/literature/2027-01.json") return JSON.stringify(edited); throw new Error(p); };
  assert.match(audit({ approver: "Ashik", items: [{ ...good, title: "t", route: "/literature/2027-01#p-41000001", page: "literature/2027-01/index.html" }] }, { rd }).join(), /stale approval/);
  const pub = publicIssue(edited, { approver: "Ashik", items: [good] });
  assert.ok(pub.articles[0].withheld); assert.doesNotMatch(JSON.stringify(pub), new RegExp(SENTINEL));
  // an approval that does not name the approver's own act is refused
  assert.throws(() => approve(d, REG(), { evidence: "", on: "2027-01-05", nowISO: NOW }), /evidence/);
});

test("failed lookup: a missing or mismatched PubMed record fails the check; a citation-only entry is still checked", () => {
  const am = draft().audit_metadata, a = art(1);
  assert.deepEqual(checkArticle(a, undefined, am), ["not found in PubMed"]);
  const xml = `<PubmedArticle><PMID Version="1">41000001</PMID><ArticleTitle>Synthetic fixture paper 1.</ArticleTitle><ISOAbbreviation>J Pediatr Orthop</ISOAbbreviation>
    <ArticleId IdType="doi">10.1000/fx.WRONG</ArticleId><PubMedPubDate PubStatus="entrez"><Year>2027</Year><Month>1</Month><Day>1</Day></PubMedPubDate><AbstractText>Forty children.</AbstractText></PubmedArticle>`;
  const p = parse(xml);
  assert.match(checkArticle(a, p, am).join(), /DOI 10\.1000\/fx\.1 does not match/);
  const cite = metadataOnly({ ...draft(), articles: [a] }, REG()).articles[0];
  assert.match(checkArticle(cite, p, am).join(), /DOI/);
  assert.doesNotMatch(checkArticle(cite, { ...p, doi: "10.1000/fx.1" }, am).join(), /abstract/); // no wording, no wording checks
});

test("retraction, correction and expression of concern are flagged and withhold even an approved summary", () => {
  assert.deepEqual(noticesFrom({ types: ["Journal Article", "Retracted Publication"] }).map((n) => n.type), ["retraction"]);
  assert.deepEqual(noticesFrom({ links: [{ type: "ErratumIn" }] }).map((n) => n.type), ["correction"]);
  assert.deepEqual(noticesFrom({ links: [{ type: "ExpressionOfConcernIn" }] }).map((n) => n.type), ["concern"]);
  const xml = `<PubmedArticle><PMID>41000001</PMID><PublicationType UI="D016441">Retracted Publication</PublicationType><CommentsCorrections RefType="RetractionIn"></CommentsCorrections></PubmedArticle>`;
  assert.deepEqual(parse(xml).notices.map((n) => n.type), ["retraction"]);
  const a = { ...art(1), notices: [{ type: "retraction", text: "PubMed lists this paper as retracted." }] };
  const reg = { approver: "Ashik", items: [{ id: "lit-2027-01-41000001", status: "approved", approver: "Ashik", hash: litRevision(a) }] };
  assert.equal(decide("2027-01", a, reg).reason, "retraction");
});

test("45-day boundary: dated archive wording from day 46, identical in the browser script", () => {
  assert.equal(archiveState("2026-12-15", "2027-01-29").archived, false); // day 45
  assert.equal(archiveState("2026-12-15", "2027-01-30").archived, true);  // day 46
  assert.match(archiveState("2026-12-15", "2027-03-01").text, /^Archive\. No new issue since 15 Dec 2026/);
  assert.equal(archiveState("2026-12-15", "2026-12-15").text, "Latest issue, released 15 Dec 2026.");
  const ctx = {}; vm.runInNewContext(readFileSync(join(ROOT, "lit-archive.js"), "utf8"), ctx);
  for (let d = 0; d < 120; d++) {
    const now = new Date(Date.UTC(2026, 11, 15 + d)).toISOString().slice(0, 10);
    assert.deepEqual({ ...ctx.OSGArchive.state("2026-12-15", now) }, archiveState("2026-12-15", now), now);
  }
});

test("missing draft: arrival is reported apart from job success", () => {
  assert.equal(arrival({ months: ["2026-12"], nowISO: "2027-01-04T02:00:00Z" }).ok, true);           // before the 6th
  const late = arrival({ months: ["2026-12"], nowISO: "2027-01-06T02:00:00Z" });
  assert.equal(late.ok, false); assert.match(late.state, /2027-01 issue has not arrived/);
  assert.equal(arrival({ months: ["2026-12"], openBranches: ["literature/2027-01"], nowISO: "2027-01-08T02:00:00Z" }).ok, true);
  assert.equal(arrival({ months: ["2026-12", "2027-01"], nowISO: "2027-01-20T02:00:00Z" }).ok, true);
  // SGT, not UTC: 5 Jan 22:00 UTC is already 6 Jan in Singapore
  assert.equal(arrival({ months: ["2026-12"], nowISO: "2027-01-05T22:00:00Z" }).ok, false);
});

test("the reviewer's sheet holds exactly the wording an approval covers, with its revision", () => {
  const s = reviewSheet(draft());
  assert.match(s, /^C1  PMID 41000001  revision [0-9a-f]{16}/);
  assert.ok(s.includes(litRevision(draft().articles[1])));
  assert.equal(reviewSheet(metadataOnly(draft(), REG())), "");
});

// ---------- the real build, end to end, on a copy ----------
test("end to end: silence, approval, edit, withdrawal and rollback, with every served file scanned for leaks", () => {
  const s = site();
  try {
    // 1. draft on its branch: nothing interpretive is rendered, not even on a preview
    s.put(draft()); s.build();
    assert.deepEqual(s.leaks(), [], "draft wording rendered");
    // a draft cannot reach main as published wording without approval: the build refuses
    s.put({ ...draft(), status: "published", review_type: "clinician", reviewed_by: "r", reviewed_at: NOW });
    assert.throws(() => s.run("tools/literature/build.mjs"), /holds a summary without a current approval/);
    // 2. 72-hour silence: citation release through the command line, as the workflow runs it
    s.put(draft()); s.run("tools/literature/release.mjs", "metadata", "2027-01", "--now", NOW); s.build();
    assert.deepEqual(s.leaks(), []);
    for (const f of ["literature/2027-01/index.html", "index.html", "site-data.js", "home.js"]) assert.ok(s.served().find(([p]) => p === f)[1].includes("41000001"), f);
    assert.ok(s.served().find(([p]) => p === "sitemap.xml")[1].includes("/literature/2027-01<"), "sitemap");
    assert.match(readFileSync(join(s.dir, "literature/2027-01/index.html"), "utf8"), /Citation only\. The summary is withheld until a clinician approves the exact wording\./);
    // checks pass on the released copy: generated files current, sw.js current, register clean, release gate green
    for (const c of [["tools/literature/build.mjs", "--check"], ["tools/site/build.mjs", "--check"], ["tools/pwa/build.mjs", "--check"], ["tools/site/approvals.mjs", "--release"]]) s.run(...c);
    // 3. approved release: the owner's label approves the wording on the branch (fresh draft with its wording)
    s.put(draft());
    s.run("tools/literature/release.mjs", "approve", "2027-01", "--evidence", "Repository owner added the label clinically-reviewed to pull request #7 at commit abc1234", "--pmid", "41000001", "--on", "2027-01-06", "--now", NOW);
    s.build();
    const page = readFileSync(join(s.dir, "literature/2027-01/index.html"), "utf8");
    assert.ok(page.includes(`${SENTINEL} 1:`), "approved summary missing");
    assert.match(page, /Approved for publication by Ashik, 6 Jan 2027\. Revision [0-9a-f]{7}\./);
    assert.deepEqual(s.leaks().filter((f) => !/^(literature\/|index\.html|home\.js|site-data\.js|atlas\/index\.html)/.test(f)), []);
    assert.ok(!s.served().some(([, t]) => t.includes(`${SENTINEL} 2`) || t.includes(`${SENTINEL} 3`)), "unapproved papers leaked");
    s.run("tools/site/approvals.mjs", "--release"); s.run("tools/site/approvals.mjs", "--check");
    const swBefore = readFileSync(join(s.dir, "sw.js"), "utf8").match(/VERSION = '([0-9a-f]+)'/)[1];
    // 4. wording edited on main after approval: build refuses until approved again
    const p = join(s.dir, "content/literature/2027-01.json"), issue = JSON.parse(readFileSync(p, "utf8"));
    issue.articles[0].home_finding += " Edited."; writeFileSync(p, JSON.stringify(issue, null, 2));
    assert.throws(() => s.run("tools/literature/build.mjs"), /stale-approval/);
    issue.articles[0].home_finding = issue.articles[0].home_finding.replace(" Edited.", ""); writeFileSync(p, JSON.stringify(issue, null, 2));
    // 5. withdrawal: the summary leaves every served file and a dated note says so
    s.run("tools/literature/release.mjs", "withdraw", "2027-01", "41000001", "--reason", "Withdrawn by the approver for re-review.", "--on", "2027-01-09");
    s.build();
    assert.deepEqual(s.leaks(), []);
    assert.match(readFileSync(join(s.dir, "literature/2027-01/index.html"), "utf8"), /Summary withdrawn 9 Jan 2027\./);
    const swAfter = readFileSync(join(s.dir, "sw.js"), "utf8").match(/VERSION = '([0-9a-f]+)'/)[1];
    assert.notEqual(swBefore, swAfter, "offline copy must roll over when the home page changes");
    s.run("tools/site/approvals.mjs", "--release");
    // 6. rollback: the same inputs rebuild byte-identical outputs, so reverting a commit restores the last good release
    const snap = Object.fromEntries(s.served());
    s.build();
    assert.deepEqual(Object.fromEntries(s.served()), snap);
  } finally { s.done(); }
});

test("a failed issue blocks every output: the last good release stays exactly as it was", () => {
  const s = site();
  try {
    s.build(); const before = Object.fromEntries(s.served());
    const bad = draft(); bad.articles[0].doi = "not-a-doi"; s.put(bad);
    assert.throws(() => s.run("tools/literature/build.mjs"), /BUILD BLOCKED/);
    assert.deepEqual(Object.fromEntries(s.served()), before);
  } finally { s.done(); }
});

test("the real December 2026 issue on main carries no unapproved wording", () => {
  const d = JSON.parse(readFileSync(join(ROOT, "content/literature/2026-12.json"), "utf8"));
  const reg = JSON.parse(readFileSync(join(ROOT, "content/site/approvals.json"), "utf8"));
  for (const a of d.articles) if (hasInterpretation(a)) assert.equal(decide("2026-12", a, reg).show, true, a.pmid);
  assert.notEqual(d.review_type, "automated");
});

test("the register is written one record per line, exactly as committed", async () => {
  const { registerText } = await import("./release.mjs");
  const t = readFileSync(join(ROOT, "content/site/approvals.json"), "utf8");
  assert.equal(registerText(JSON.parse(t)), t);
});

test("the workflows release citations only and rebuild sw.js after the pages", () => {
  const auto = readFileSync(join(ROOT, ".github/workflows/literature-autopublish.yml"), "utf8"), sign = readFileSync(join(ROOT, ".github/workflows/literature-publish.yml"), "utf8");
  assert.doesNotMatch(auto, /--automated|--publish/);
  assert.match(auto, /release\.mjs metadata/);
  for (const w of [auto, sign]) {
    const lit = w.indexOf("node tools/literature/build.mjs\n"), site = w.indexOf("node tools/site/build.mjs\n"), pwa = w.indexOf("node tools/pwa/build.mjs\n");
    assert.ok(lit > 0 && site > lit && pwa > site, "pwa build must come after the page builds");
    assert.match(w, /node tools\/pwa\/build\.mjs --check/);
    assert.match(w, /git add -A -- \. ':!tools' ':!\.github'/);
  }
  assert.ok(auto.indexOf("verify-pubmed.mjs") < auto.indexOf("release.mjs metadata"), "verify before release");
  assert.match(auto, /if: always\(\)[\s\S]*release\.mjs arrival/);
  assert.match(sign, /github\.event\.sender\.login == github\.repository_owner/);
  const cfg = JSON.parse(readFileSync(join(ROOT, "content/literature/config.json"), "utf8"));
  assert.equal(cfg.publish_mode, "citations_after_hold_window");
});
