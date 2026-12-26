// Clinical approval register: content/site/approvals.json read against the content it describes.
//   node tools/site/approvals.mjs             list every item with its status and current revision
//   node tools/site/approvals.mjs --check     fail if a record is missing, incomplete or stale (CI)
//   node tools/site/approvals.mjs --release   also fail while any item is still pending (run before publishing)
// The build (tools/site/build.mjs) uses the same functions, so what a page shows always matches the record.
// Zero dependencies (Node 20+). Fails closed. It never writes an approval: a person edits the register.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { interpretiveText, hasInterpretation, recordId } from "../literature/quarantine.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const human = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${d} ${MON[m - 1]} ${y}`; };
const STATUS = ["approved", "pending", "withheld"];
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const squash = (s) => s.replace(/\s+/g, " ").trim();
const stripGenerated = (h) => h.replace(/<!-- site:([a-z-]+):start[^>]*-->[\s\S]*?<!-- site:\1:end -->/g, "");
const text = (h) => squash(h.replace(/<[^>]+>/g, " "));
const inlineScripts = (h) => [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");
// clinical regions of shared scripts: /* review:calc-mess */ ... /* /review:calc-mess */
export const marked = (src, id) => [...src.matchAll(new RegExp(`/\\* review:${id} \\*/([\\s\\S]*?)/\\* /review:${id} \\*/`, "g"))].map((m) => m[1]).join("\n");

// The clinical content of one item, as text: what a reviewer reads and what decides an answer.
// Page furniture, class names and layout are left out, so a style change does not undo an approval.
export function contentOf(item, rd) {
  if (item.kind === "atlas") {
    const h = stripGenerated(rd(`atlas/${item.route.split("/").pop()}/index.html`));
    const main = (h.match(/<main[\s\S]*?<\/main>/) ?? [])[0] ?? "";
    return [text(main), [...main.matchAll(/<svg[\s\S]*?<\/svg>/g)].map((m) => squash(m[0])).join("\n"), inlineScripts(h), ...(item.files ?? []).map(rd)].join("\n@@\n");
  }
  if (item.kind === "calc") {
    const h = stripGenerated(rd("calc/index.html")), id = item.route.split("#")[1];
    const section = (h.match(new RegExp(`<section class="wrap c-calc" id="${id}"[\\s\\S]*?</section>`)) ?? [])[0];
    const code = marked(rd("calc/rules.js"), item.id) + marked(rd("calc/calc.js"), item.id);
    if (!section || !code) return "";
    return [text(section), (section.match(/data-src="([^"]+)"/) ?? [])[1] ?? "", code].join("\n@@\n");
  }
  // literature: the interpretive wording of one paper in one issue (summary, PICO, design, level, limitations, flags)
  if (item.kind === "literature") {
    let issue; try { issue = JSON.parse(rd(`content/literature/${item.issue}.json`)); } catch { return ""; }
    return interpretiveText(issue.articles.find((a) => a.pmid === item.pmid) ?? {});
  }
  if (item.kind === "files") {
    const h = stripGenerated(rd(item.page)).replace(/<header class="osg-shell">[\s\S]*?<\/header>/, "");
    return [text((h.match(/<main[\s\S]*?<\/main>/) ?? [""])[0]), inlineScripts(h), ...item.files.map(rd)].join("\n@@\n");
  }
  return "";
}
export const revision = (item, rd) => createHash("sha256").update(contentOf(item, rd)).digest("hex").slice(0, 16);

// Every public clinical item that must have a record. A new page, calculator or drill without one fails the build.
export function required(rd, ls) {
  const ids = ls("atlas").filter((d) => !d.includes(".")).map((d) => `atlas-${d}`);
  ids.push(...[...rd("calc/index.html").matchAll(/<section class="wrap c-calc" id="([a-z-]+)"/g)].map((m) => `calc-${m[1]}`));
  ids.push(...ls("lab").filter((d) => !d.includes(".") && d !== "weak-spots").map((d) => `lab-${d}`));
  // every summary on main in a released issue (drafts live on their pull request branch until approved or stripped)
  for (const f of ls("content/literature").filter((x) => /^\d{4}-\d{2}\.json$/.test(x))) {
    const d = JSON.parse(rd(`content/literature/${f}`));
    if (d.status === "published") ids.push(...d.articles.filter(hasInterpretation).map((a) => recordId(d.issue_month, a.pmid)));
  }
  const games = (rd("games/index.html").match(/const GAMES=\[([\s\S]*?)\];/) ?? ["", ""])[1];
  ids.push(...[...games.matchAll(/\{([^{}]+)\}/g)].filter((m) => !/archive:true/.test(m[1])).map((m) => `game-${m[1].match(/\bs:"([^"]+)"/)[1]}`));
  return ids;
}

// problems: what is wrong with the register. Empty means every record is complete and matches the content.
export function audit(register, { rd, needed = [], release = false }) {
  const problems = [], seen = new Set();
  for (const item of register.items) {
    const say = (m) => problems.push(`${item.id}: ${m}`);
    if (seen.has(item.id)) say("listed twice"); seen.add(item.id);
    if (!STATUS.includes(item.status)) { say(`status must be one of ${STATUS.join(", ")}`); continue; }
    if (item.kind === "literature" && (!/^\d{4}-\d{2}$/.test(item.issue ?? "") || !/^\d{7,9}$/.test(item.pmid ?? "") || item.id !== recordId(item.issue, item.pmid))) { say("a literature record needs issue, pmid and the id lit-<issue>-<pmid>"); continue; }
    if (!contentOf(item, rd)) { say("the content it describes was not found"); continue; }
    if (item.status === "approved") {
      if (item.approver !== register.approver) say("approver missing or not the named approver");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(item.approved_on ?? "")) say("approved_on missing");
      // digest summaries are dated by their issue and carry their own archive notice, so they need no review date
      if (item.kind === "literature" && !item.review_by) { /* none */ }
      else if (!/^\d{4}-\d{2}-\d{2}$/.test(item.review_by ?? "")) say("review_by missing");
      else if (item.review_by <= (item.approved_on ?? "")) say("review_by must be after approved_on");
      if (!item.evidence) say("evidence missing");
      if (!item.hash) say("hash of the approved revision missing");
      const last = item.engineering?.at(-1)?.hash ?? item.hash, now = revision(item, rd);
      if (item.hash && last !== now) say(`stale approval: recorded ${last || "nothing"}, content is now ${now}. Set it to pending until the approver has read this revision`);
    } else {
      if (!item.reason) say("reason missing");
      if (item.approved_on || item.hash) say("a pending or withheld record cannot carry approved_on or hash");
      if (release && item.status === "pending") say("still pending clinical approval");
    }
  }
  for (const id of needed) if (!seen.has(id)) problems.push(`${id}: no approval record`);
  return problems;
}

// the sentence a page shows, always from the record
export function statusLine(item, rd) {
  const rev = `Revision ${revision(item, rd).slice(0, 7)}.`;
  if (item.status === "approved") {
    const eng = (item.engineering ?? []).map((e) => ` Engineering fix ${human(e.on)}: ${e.change}`).join("");
    return `Approved for publication by ${esc(item.approver)}, ${human(item.approved_on)}. ${rev}${esc(eng)}${item.review_by ? ` <span class="osg-due" data-review-by="${item.review_by}">Review due by ${human(item.review_by)}.</span>` : ""}`;
  }
  const label = item.status === "withheld" ? "Withheld pending clinical review." : "Clinical review pending: this revision is not yet approved.";
  return `<strong>${label}</strong> ${esc(item.reason)}${item.previous ? ` ${esc(item.previous)}.` : ""} ${rev}`;
}

export const load = (root = ROOT) => {
  const rd = (p) => readFileSync(join(root, p), "utf8");
  const ls = (p) => (existsSync(join(root, p)) ? readdirSync(join(root, p)) : []);
  return { register: JSON.parse(rd("content/site/approvals.json")), rd, needed: required(rd, ls) };
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const release = process.argv.includes("--release"), { register, rd, needed } = load();
  const problems = audit(register, { rd, needed, release });
  if (!release && !process.argv.includes("--check"))
    for (const i of register.items) console.log(`${i.status.padEnd(9)} ${revision(i, rd)}  ${i.id}${i.approved_on ? `  (${human(i.approved_on)}${i.review_by ? `, review due by ${human(i.review_by)}` : ""})` : ""}`);
  if (problems.length) { console.error(`approvals: ${problems.length} to resolve\n- ${problems.join("\n- ")}`); process.exit(1); }
  const n = (s) => register.items.filter((i) => i.status === s).length;
  console.log(`approvals ${release ? "release gate" : "check"} ok: ${n("approved")} approved, ${n("pending")} pending, ${n("withheld")} withheld`);
}
