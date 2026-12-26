// OrthoSG literature digest: what may be public. Zero dependencies (Node 20+). Pure functions only.
//
// Rule (owner brief of 26 Dec 2026): silence never publishes. Verified citation metadata and source links
// may be released automatically. Everything else written about a paper (summary, takeaway, PICO, design,
// level of evidence, limitations, sample, area, home-page wording, flags) is interpretation and stays private
// until the named approver has approved that exact revision in content/site/approvals.json.
// Any change to the wording changes the revision and withdraws the approval.
import { createHash } from "node:crypto";

// Copied from the PubMed record and checked against PubMed and Crossref. Nothing else is citation metadata.
export const CITATION_FIELDS = ["id", "pmid", "doi", "title", "authors_short", "journal_abbrev", "published_date"];
// Facts about the record that the verifier writes (retraction, correction, expression of concern). Not interpretation.
export const NOTICE_FIELD = "notices";

const canonical = (v) => Array.isArray(v) ? `[${v.map(canonical).join(",")}]`
  : v && typeof v === "object" ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}`
  : JSON.stringify(v ?? null);

// The interpretive part of one article: every field that is not citation metadata or a verifier notice.
export function interpretiveOf(a) {
  const out = {};
  for (const [k, v] of Object.entries(a ?? {})) if (!CITATION_FIELDS.includes(k) && k !== NOTICE_FIELD) out[k] = v;
  return out;
}
export const hasInterpretation = (a) => Object.keys(interpretiveOf(a)).length > 0;
// What a reviewer reads and approves, as stable text: same wording, same revision.
export const interpretiveText = (a) => hasInterpretation(a) ? canonical(interpretiveOf(a)) : "";
export const litRevision = (a) => createHash("sha256").update(interpretiveText(a)).digest("hex").slice(0, 16);
export const recordId = (month, pmid) => `lit-${month}-${pmid}`;

// Notices that withdraw an interpretation whatever its approval says.
const BLOCKING = new Set(["retraction", "correction", "concern"]);
export const blockingNotice = (a) => (a[NOTICE_FIELD] ?? []).find((n) => BLOCKING.has(n.type)) ?? null;

// Why an article's interpretation is or is not public. Returns { show, reason }.
export function decide(month, a, register) {
  const rec0 = (register?.items ?? []).find((i) => i.id === recordId(month, a.pmid));
  if (!hasInterpretation(a)) return { show: false, reason: "citation-only", ...(rec0 ? { record: rec0 } : {}) };
  const notice = blockingNotice(a);
  if (notice) return { show: false, reason: notice.type };
  const rec = (register?.items ?? []).find((i) => i.id === recordId(month, a.pmid));
  if (!rec) return { show: false, reason: "no-approval" };
  if (rec.status !== "approved") return { show: false, reason: rec.status, record: rec };
  if (rec.approver !== register.approver) return { show: false, reason: "wrong-approver" };
  if (!rec.hash || rec.hash !== litRevision(a)) return { show: false, reason: "stale-approval" };
  return { show: true, reason: "approved", record: rec };
}

// The public view of an issue: approved interpretation kept, everything else reduced to citation metadata.
export function publicIssue(issue, register) {
  const articles = issue.articles.map((a) => {
    const d = decide(issue.issue_month, a, register);
    if (d.show) return { ...a, withheld: false, approval: { by: d.record.approver, on: d.record.approved_on, hash: d.record.hash } };
    const c = Object.fromEntries(CITATION_FIELDS.filter((k) => a[k] !== undefined).map((k) => [k, a[k]]));
    const record = d.record && d.record.status !== "approved" ? { status: d.record.status, reason: d.record.reason, revision: litRevision(a) } : null;
    return { ...c, withheld: true, withheld_reason: d.reason, ...(record ? { record } : {}), ...(a[NOTICE_FIELD]?.length ? { [NOTICE_FIELD]: a[NOTICE_FIELD] } : {}) };
  });
  return { ...issue, articles, approved_count: articles.filter((a) => !a.withheld).length };
}

// Strip interpretation that is not approved. Used before anything reaches main: the result is safe to merge.
export function metadataOnly(issue, register) {
  const out = structuredClone(issue);
  out.articles = out.articles.map((a) => decide(issue.issue_month, a, register).show ? a
    : Object.fromEntries(Object.entries(a).filter(([k]) => CITATION_FIELDS.includes(k) || k === NOTICE_FIELD)));
  return out;
}

// Verified PubMed publication types and comment links become notices. Input: { types: [], links: [{ type }] }.
export function noticesFrom({ types = [], links = [] } = {}) {
  const n = [];
  const T = types.map((t) => String(t).toLowerCase()), L = links.map((l) => String(l.type ?? l).toLowerCase());
  if (T.includes("retracted publication") || L.includes("retractionin")) n.push({ type: "retraction", text: "PubMed lists this paper as retracted." });
  if (T.includes("expression of concern") || L.includes("expressionofconcernin")) n.push({ type: "concern", text: "PubMed lists an expression of concern for this paper." });
  if (L.includes("erratumin") || L.includes("correctedandrepublishedin")) n.push({ type: "correction", text: "PubMed lists a correction for this paper." });
  return n;
}

// 45 days without a new issue: dated archive wording. Same function on the server (tests) and in the browser.
export const ARCHIVE_DAYS = 45;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const dmy = (iso) => { const [y, m, d] = iso.slice(0, 10).split("-").map(Number); return `${d} ${MON[m - 1]} ${y}`; };
export function archiveState(issuedISO, nowISO) {
  const day = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  const days = Math.floor((day(nowISO) - day(issuedISO)) / 86400000);
  const archived = days > ARCHIVE_DAYS;
  return { days, archived, text: archived
    ? `Archive. No new issue since ${dmy(issuedISO)}, so papers added to PubMed after that are not covered.`
    : `Latest issue, released ${dmy(issuedISO)}.` };
}
