// Renders two data-driven blocks of about.html:
//   chapter 04 resource index  <- content/about/resources.json   (res:start / res:end)
//   chapter 07 change log      <- content/about/changelog.json   (log:start / log:end; newest LOG_SHOWN entries only)
//   node tools/about/build.mjs           rewrite both blocks in about.html
//   node tools/about/build.mjs --check   fail if about.html does not match the data (use in CI)
// Zero dependencies (Node 20+).
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PAGE = join(ROOT, "about.html");
const { entries } = JSON.parse(readFileSync(join(ROOT, "content", "about", "changelog.json"), "utf8"));
const reg = JSON.parse(readFileSync(join(ROOT, "content", "about", "resources.json"), "utf8"));
const LOG_SHOWN = 3;
const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const fail = (m) => { console.error(m); process.exit(1); };

let prev = "9999-99-99";
for (const e of entries) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date)) fail(`bad date ${e.date}`);
  if (e.date > prev) fail(`entries must be newest first: ${e.date} after ${prev}`);
  if (!e.title || !e.body) fail(`entry ${e.date} needs title and body`);
  if (/fellowship/i.test(e.title + e.body)) fail(`entry ${e.date} mentions the fellowship page, which must stay unlisted`);
  prev = e.date;
}
const human = (d) => { const [y, m, day] = d.split("-").map(Number); return `${day} ${M[m - 1]} ${y}`; };
const html = entries.slice(0, LOG_SHOWN).map((e) =>
  `    <li><time datetime="${e.date}">${human(e.date)}</time><div><h3>${esc(e.title)}</h3><p>${esc(e.body)}</p></div></li>`).join("\n");

const live = reg.resources.filter((r) => r.visible !== false);
for (const r of reg.resources) {
  if (!r.id || !r.title || !r.href || !r.summary) fail(`resource ${r.id || "?"} needs id, title, href and summary`);
  if (!reg.review_labels[r.review]) fail(`resource ${r.id}: unknown review "${r.review}"`);
  if (/fellowship/i.test(r.href + r.title + r.summary)) fail(`resource ${r.id} points at the fellowship page, which must stay unlisted`);
}
const pad = (n) => String(n).padStart(2, "0");
const resHtml = live.map((r, i) =>
  `      <li><span class="ab-num">${pad(i + 1)}</span><h3><a href="${esc(r.href)}">${esc(r.title)}</a></h3><p>${esc(r.summary)}</p><p class="ab-state"><span class="ab-mark m-${r.review}" aria-hidden="true"></span>${esc(reg.review_labels[r.review])}</p>${r.preview ? `<figure class="ab-prev" aria-hidden="true"><img src="${esc(r.preview)}" alt="" width="640" height="400" loading="lazy" decoding="async"></figure>` : ""}<span class="ab-arrow" aria-hidden="true">→</span></li>`).join("\n");

const page = readFileSync(PAGE, "utf8");
const re = /(<!-- log:start[^>]*-->)[\s\S]*?(\n[ \t]*<!-- log:end -->)/;
if (!re.test(page)) fail("about.html: log markers not found");
const reR = /(<!-- res:start[^>]*-->)[\s\S]*?(\n[ \t]*<!-- res:end -->)/;
if (!reR.test(page)) fail("about.html: res markers not found");
const next = page.replace(re, `$1\n${html}$2`).replace(reR, `$1\n${resHtml}$2`);
if (process.argv.includes("--check")) {
  if (next !== page) fail("about.html is out of date with content/about: run node tools/about/build.mjs");
  console.log(`about.html matches data (${live.length} resources, ${Math.min(LOG_SHOWN, entries.length)} of ${entries.length} log entries shown)`);
} else {
  writeFileSync(PAGE, next);
  console.log(`about.html written (${live.length} resources, ${Math.min(LOG_SHOWN, entries.length)} log entries)`);
}
