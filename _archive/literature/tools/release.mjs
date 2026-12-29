// OrthoSG literature digest: release, approval, withdrawal and the daily exception check.
// Silence never publishes a summary (owner brief, 26 Dec 2026). After the hold window only verified
// citation metadata is released; a summary goes public only on the named approver's explicit approval
// of its exact wording, recorded in content/site/approvals.json with the hash of that wording.
//
//   node tools/literature/release.mjs metadata 2027-01            strip unapproved wording, release the citations
//   node tools/literature/release.mjs approve 2027-01 --evidence "…" [--pmid 1,2] [--on 2027-01-06]
//                                                                record approval of the current wording, strip the rest
//   node tools/literature/release.mjs withdraw 2027-01 41234567 --reason "…" [--on 2027-01-09]
//   node tools/literature/release.mjs due --prs prs.json [--now ISO]      pull requests whose hold window has passed
//   node tools/literature/release.mjs arrival [--now ISO]                 is this month's issue where it should be?
//   node tools/literature/release.mjs review 2027-01                     plain-text sheet for the reviewer, with hashes
// Zero dependencies (Node 20+). Fails closed. Writes only content/literature/*.json and content/site/approvals.json.
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { metadataOnly, decide, hasInterpretation, interpretiveOf, litRevision, recordId, CITATION_FIELDS, NOTICE_FIELD } from "./quarantine.mjs";

const HOLD_HOURS = 72;
// content/site/approvals.json keeps one record per line; writing it the same way keeps reviews to the lines that changed
const inline = (v) => Array.isArray(v) ? `[${v.map(inline).join(", ")}]` : v && typeof v === "object" ? `{ ${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`).join(", ")} }` : JSON.stringify(v);
export const registerText = (r) => `{\n${Object.entries(r).map(([k, v]) => k === "items" ? `  "items": [\n${v.map((i) => `    ${inline(i)}`).join(",\n")}\n  ]` : `  ${JSON.stringify(k)}: ${inline(v)}`).join(",\n")}\n}\n`;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const sgtDate = (iso) => new Date(Date.parse(iso) + 8 * 3600000).toISOString().slice(0, 10);

// ---------- pure functions (tested in release.test.mjs) ----------

// Release the citations: every summary without a current approval is removed before anything reaches main.
export function releaseMetadata(issue, register, nowISO) {
  const out = metadataOnly(issue, register);
  const kept = out.articles.filter(hasInterpretation).length;
  out.status = "published";
  out.review_type = kept ? "clinician" : "metadata";
  out.reviewed_by = kept ? (issue.reviewed_by ?? null) : null;
  // the release date is the first release; a later approval of an already released issue does not move it
  out.reviewed_at = issue.status === "published" && issue.reviewed_at ? issue.reviewed_at : nowISO;
  return { issue: out, withheld: issue.articles.filter((a) => hasInterpretation(a) && !decide(issue.issue_month, a, register).show).map((a) => a.pmid) };
}

// Record the approver's approval of the wording as it stands now. Only explicit evidence of their own act is accepted.
export function approve(issue, register, { evidence, pmids = null, on, reviewerLabel, nowISO }) {
  if (!evidence || evidence.trim().length < 12) throw new Error("approval needs evidence of the approver's own act (label event or written reply)");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(on ?? "")) throw new Error("approval needs a date (YYYY-MM-DD)");
  const month = issue.issue_month, reg = structuredClone(register);
  const targets = issue.articles.filter((a) => hasInterpretation(a) && (!pmids || pmids.includes(a.pmid)));
  if (pmids) for (const id of pmids) if (!targets.some((a) => a.pmid === id)) throw new Error(`PMID ${id} has no wording to approve in ${month}`);
  if (!targets.length) throw new Error(`nothing to approve in ${month}`);
  for (const a of targets) {
    const rec = { id: recordId(month, a.pmid), title: `Literature ${month}: ${a.title.replace(/\.$/, "").slice(0, 80)}`, route: `/literature/${month}#p-${a.pmid}`, kind: "literature",
      issue: month, pmid: a.pmid, page: `literature/${month}/index.html`, status: "approved", approver: reg.approver, approved_on: on, hash: litRevision(a), evidence };
    const i = reg.items.findIndex((x) => x.id === rec.id);
    if (i >= 0) reg.items[i] = rec; else reg.items.push(rec);
  }
  const { issue: out } = releaseMetadata(issue, reg, nowISO);
  if (out.review_type === "clinician") out.reviewed_by = reviewerLabel;
  return { issue: out, register: reg, approved: targets.map((a) => a.pmid) };
}

// Withdraw an approved summary: the record goes, the wording leaves main, the issue keeps a dated note.
export function withdraw(issue, register, { pmid, reason, on }) {
  if (!reason) throw new Error("a withdrawal needs a reason");
  const id = recordId(issue.issue_month, pmid);
  const reg = { ...register, items: register.items.filter((x) => x.id !== id) };
  const out = structuredClone(issue);
  const a = out.articles.find((x) => x.pmid === pmid) ?? (() => { throw new Error(`no PMID ${pmid} in ${issue.issue_month}`); })();
  for (const k of Object.keys(a)) if (!CITATION_FIELDS.includes(k) && k !== NOTICE_FIELD) delete a[k];
  out.withdrawals = [...(out.withdrawals ?? []), { pmid, on, reason }];
  if (!out.articles.some(hasInterpretation)) { out.review_type = "metadata"; out.reviewed_by = null; }
  return { issue: out, register: reg };
}

// Pull requests whose hold window has passed. Only same-repository literature/YYYY-MM branches without the hold label.
export function due(prs, nowISO, hours = HOLD_HOURS, hold = "hold") {
  const cutoff = Date.parse(nowISO) - hours * 3600000;
  return prs.filter((p) => /^literature\/\d{4}-(0[1-9]|1[0-2])$/.test(p.headRefName ?? p.head?.ref ?? "") && !(p.isCrossRepository ?? (p.head?.repo?.full_name !== p.base?.repo?.full_name))
    && Date.parse(p.createdAt ?? p.created_at) < cutoff && !(p.labels ?? []).some((l) => (l.name ?? l) === hold))
    .map((p) => ({ number: p.number, month: (p.headRefName ?? p.head.ref).slice(11) }));
}

// Arrival is checked on its own: a green job that released nothing is still a missing issue.
// The monthly run opens its pull request on the 3rd (SGT); by the 6th the issue should be on main or in an open pull request.
export function arrival({ months, openBranches = [], nowISO, byDay = 6 }) {
  const today = sgtDate(nowISO), month = today.slice(0, 7), day = +today.slice(8, 10);
  if (months.includes(month)) return { ok: true, month, state: "on main" };
  if (openBranches.includes(`literature/${month}`)) return { ok: true, month, state: "awaiting release in its pull request" };
  if (day < byDay) return { ok: true, month, state: `not expected before the ${byDay}th` };
  return { ok: false, month, state: `the ${month} issue has not arrived (no file on main and no open pull request on ${today})` };
}

// The plain-text sheet a reviewer reads: exactly the wording that approval would cover, with its hash.
export function reviewSheet(issue) {
  return issue.articles.filter(hasInterpretation).map((a, i) => [
    `C${i + 1}  PMID ${a.pmid}  revision ${litRevision(a)}`, `  ${a.title}`,
    ...Object.entries(interpretiveOf(a)).map(([k, v]) => `  ${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`)].join("\n")).join("\n\n");
}

// ---------- command line ----------
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const args = process.argv.slice(2), cmd = args[0];
  const opt = (k) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : undefined; };
  const nowISO = opt("now") ?? new Date().toISOString();
  const die = (m) => { console.error(`release: ${m}`); process.exit(1); };
  const issuePath = (m) => join(ROOT, "content", "literature", `${m}.json`);
  const regPath = join(ROOT, "content", "site", "approvals.json");
  const read = (p) => JSON.parse(readFileSync(p, "utf8"));
  const write = (p, d) => writeFileSync(p, registerText(d));
  const month = args[1];
  const needMonth = () => { if (!MONTH_RE.test(month ?? "") || !existsSync(issuePath(month))) die(`no issue ${month}`); };
  try {
    if (cmd === "metadata") {
      needMonth();
      const r = releaseMetadata(read(issuePath(month)), read(regPath), nowISO);
      writeFileSync(issuePath(month), JSON.stringify(r.issue, null, 2) + "\n");
      console.log(`released ${month} as ${r.issue.review_type}; summaries withheld: ${r.withheld.length ? r.withheld.join(", ") : "none"}`);
    } else if (cmd === "approve") {
      needMonth();
      const config = read(join(ROOT, "content", "literature", "config.json"));
      const r = approve(read(issuePath(month)), read(regPath), { evidence: opt("evidence"), pmids: opt("pmid")?.split(","), on: opt("on") ?? sgtDate(nowISO), reviewerLabel: config.reviewer_label, nowISO });
      writeFileSync(issuePath(month), JSON.stringify(r.issue, null, 2) + "\n"); write(regPath, r.register);
      console.log(`approved ${r.approved.length} summaries in ${month}: ${r.approved.join(", ")}`);
    } else if (cmd === "withdraw") {
      needMonth();
      const r = withdraw(read(issuePath(month)), read(regPath), { pmid: args[2], reason: opt("reason"), on: opt("on") ?? sgtDate(nowISO) });
      writeFileSync(issuePath(month), JSON.stringify(r.issue, null, 2) + "\n"); write(regPath, r.register);
      console.log(`withdrew the summary of ${args[2]} from ${month}`);
    } else if (cmd === "due") {
      const list = due(read(opt("prs")), nowISO, +(opt("hours") ?? HOLD_HOURS), opt("hold") ?? "hold");
      console.log(list.map((x) => `${x.number} literature/${x.month}`).join("\n"));
    } else if (cmd === "arrival") {
      const months = readdirSync(join(ROOT, "content", "literature")).filter((f) => /^\d{4}-\d{2}\.json$/.test(f)).map((f) => f.slice(0, 7));
      const r = arrival({ months, openBranches: (opt("open") ?? "").split(",").filter(Boolean), nowISO });
      console.log(`${r.ok ? "ok" : "EXCEPTION"}: ${r.month} ${r.state}`);
      if (!r.ok) process.exit(2);
    } else if (cmd === "review") {
      needMonth(); console.log(reviewSheet(read(issuePath(month))) || "No wording to review: citations only.");
    } else die("usage: metadata | approve | withdraw | due | arrival | review (see the header of this file)");
  } catch (e) { die(e.message); }
}
