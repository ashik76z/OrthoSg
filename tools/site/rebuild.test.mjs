// Acceptance checks for the 25 Dec 2026 audit work items that no other suite covers:
// tokens, shared shell, search names, exam routes, storage, literature links and response headers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

const rd = (f) => readFileSync(f, "utf8");
const walk = (d, ext) => readdirSync(d).flatMap((n) => {
  const p = d === "." ? n : join(d, n);
  if (/^(\.git|\.github|node_modules|tools|content|reports|fonts|img)$/.test(n)) return [];
  return statSync(p).isDirectory() ? walk(p, ext) : p.endsWith(ext) ? [p] : [];
});
const pages = walk(".", ".html").filter((f) => !f.startsWith("fellowship"));
const OSG = () => { const w = {}; vm.runInNewContext(rd("site-data.js"), { window: w }); return w.OSG; };

test("colour, type and shape names are defined once, in tokens.css, and every page loads it", () => {
  const names = new Set([...rd("tokens.css").matchAll(/(--[a-z0-9-]+):/g)].map((m) => m[1]));
  // home.css and styles.css are unused files waiting for an owner decision
  for (const f of [...walk(".", ".css").filter((f) => !["tokens.css", "home.css", "styles.css", "about.css"].includes(f)), ...pages])
    for (const m of rd(f).matchAll(/:root\s*\{([^}]*)\}/g))
      for (const d of m[1].matchAll(/(--[a-z0-9-]+)\s*:/g)) assert.ok(!names.has(d[1]), `${f} redefines ${d[1]}`);
  for (const f of pages) assert.equal(rd(f).split("/tokens.css").length, 2, f);
  for (const m of rd("tokens.css").matchAll(/url\(([^)]+)\)/g)) assert.ok(existsSync(m[1].slice(1)), m[1]);
});

test("every custom property a stylesheet reads is defined somewhere", () => {
  const files = [...walk(".", ".css").filter((f) => !["home.css", "styles.css", "about.css"].includes(f)), ...pages];
  const all = files.map(rd).join("\n") + walk(".", ".js").map(rd).join("\n") ;
  const defined = new Set([...all.matchAll(/(--[a-z0-9-]+)["']?\s*[:,]/g)].map((m) => m[1]));
  for (const f of files) for (const m of rd(f).matchAll(/var\((--[a-z0-9-]+)\)/g)) assert.ok(defined.has(m[1]), `${f}: ${m[1]}`);
});

test("one header, footer, error link and responsibility link on every public page", () => {
  for (const f of pages) {
    const h = rd(f);
    assert.equal(h.split('<header class="osg-shell">').length, 2, f);
    assert.equal(h.split('<footer class="osg-foot"').length, 2, f);
    assert.match(h, /Report an error or suggest a topic/, f);
    assert.match(h, /href="\/about\.html#ch3"/, f);
    assert.match(h, /class="osg-skip"|class="skip"/, f);
  }
});

test("site-wide search data covers vivas, calculators and drills by the names people type", () => {
  const O = OSG(), text = JSON.stringify([O.vivaCards, O.tools, O.drills, O.resources]).toLowerCase();
  for (const q of ["ddh", "scfe", "sufe", "ctev", "lld", "kocher", "mangled", "pinning"]) assert.ok(text.includes(q), q);
  assert.match(rd("search.js"), /\/Mangled\/\.test\(t\.title\) \? 'MESS'/);
  assert.equal(O.tools.find((t) => /Mangled/.test(t.title)).withheld, true);
  assert.doesNotMatch(rd("site-data.js"), /fellowship/i);
});

test("/frcs and /about lead to real pages without a loop; headers are set and the content policy only reports", () => {
  const v = JSON.parse(rd("vercel.json"));
  const to = Object.fromEntries(v.redirects.map((r) => [r.source, r.destination]));
  assert.deepEqual(to, { "/frcs": "/viva", "/about": "/about.html" });
  const h = Object.fromEntries(v.headers[0].headers.map((x) => [x.key, x.value]));
  assert.equal(h["X-Content-Type-Options"], "nosniff");
  assert.ok(h["Content-Security-Policy-Report-Only"] && !h["Content-Security-Policy"]);
});

test("the digest index points to dated issues, keeps old paper links working and has its own canonical", () => {
  const idx = rd("literature/index.html"), issue = rd("literature/2026-12/index.html");
  const canon = (h) => h.match(/<link rel="canonical" href="([^"]+)"/)[1];
  assert.notEqual(canon(idx), canon(issue));
  for (const id of ["43159339", "43024746", "43037963", "43012677", "43059626"]) {
    assert.ok(idx.includes(`id="p-${id}"`) && idx.includes(`href="/literature/2026-12#p-${id}"`), id);
    assert.ok(issue.includes(`id="p-${id}"`), id);
  }
});

test("a new issue gets its own page; the archive link and older papers stay put", async () => {
  const { renderIndex } = await import("../literature/lib.mjs");
  const dec = JSON.parse(rd("content/literature/2026-12.json")), jan = structuredClone(dec);
  jan.issue_month = "2027-01"; jan.articles.forEach((a, i) => { a.pmid = String(50000000 + i); });
  const h = renderIndex([jan, dec], { canonical: "https://www.orthosg.org/literature" });
  assert.ok(h.includes('href="/literature/2027-01"') && h.includes('href="/literature/2026-12#p-43159339"'));
  assert.ok(h.indexOf("January 2027") < h.indexOf("December 2026"));
});

test("Finals and the digest store nothing until the learner asks", () => {
  const f = rd("finals/finals.js"), l = rd("tools/literature/lib.mjs");
  assert.match(f, /if \(keeping\(\)\) localStorage\.setItem/);
  assert.match(l, /if\(keep\.checked\)localStorage\.setItem/);
});

test("Finals prompts give no rating without an answer and claim no official mark", () => {
  const h = rd("finals/index.html"), part = (id) => h.slice(h.indexOf(`id="${id}"`), h.indexOf("</article>", h.indexOf(`id="${id}"`)));
  assert.doesNotMatch(h, /Finally, rate my grasp/);
  assert.match(part("p-cards"), /Do not rate my understanding/);
  for (const id of ["p-exam", "p-history"]) { assert.match(part(id), /patient safety/); assert.match(part(id), /Do not give a pass mark/); }
  assert.match(part("p-imaging"), /do not claim to be showing or interpreting an image/);
});

test("Research: exposure comes before outcome, and approval sits before data collection", () => {
  assert.match(rd("research/js/data/pathways.js"), /grouped by an exposure or treatment already recorded, then compared on a later outcome/);
  const a = rd("research/js/app.js");
  assert.ok(a.indexOf("Confirm approval before any data") < a.indexOf("Collect or find the data"));
  assert.doesNotMatch(rd("research/index.html") + a, /assum(es|ing) (your IRB )?approval/i);
});

test("the elbow lesson shows the same four steps on each page that carries it", () => {
  const lesson = JSON.parse(rd("content/site/registry.json")).lesson;
  for (const s of lesson.steps.filter((x) => x.file)) {
    const nav = rd(s.file).match(/<nav class="osg-route"[\s\S]*?<\/nav>/)[0];
    assert.match(nav, new RegExp(`Step ${lesson.steps.indexOf(s) + 1} of 4`));
    for (const o of lesson.steps) if (o !== s) assert.ok(nav.includes(`href="${o.href}"`), `${s.file} -> ${o.href}`);
  }
});
