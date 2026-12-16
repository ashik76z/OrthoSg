// Renders the About page change log (chapter 07) from content/about/changelog.json.
//   node tools/about/build.mjs           rewrite the block between the log:start / log:end markers in about.html
//   node tools/about/build.mjs --check   fail if about.html does not match the data (use in CI)
// Zero dependencies (Node 20+).
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PAGE = join(ROOT, "about.html");
const { entries } = JSON.parse(readFileSync(join(ROOT, "content", "about", "changelog.json"), "utf8"));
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
const html = entries.map((e) =>
  `    <li><time datetime="${e.date}">${human(e.date)}</time><div><h3>${esc(e.title)}</h3><p>${esc(e.body)}</p></div></li>`).join("\n");

const page = readFileSync(PAGE, "utf8");
const re = /(<!-- log:start[^>]*-->)[\s\S]*?(\n[ \t]*<!-- log:end -->)/;
if (!re.test(page)) fail("about.html: log markers not found");
const next = page.replace(re, `$1\n${html}$2`);
if (process.argv.includes("--check")) {
  if (next !== page) fail("about.html change log is out of date: run node tools/about/build.mjs");
  console.log(`about.html change log matches data (${entries.length} entries)`);
} else {
  writeFileSync(PAGE, next);
  console.log(`about.html change log written (${entries.length} entries)`);
}
