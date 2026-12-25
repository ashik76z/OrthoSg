// What search engines and AI assistants are told about OrthoSG: one address per page, valid structured data,
// open robots rules, a sitemap of live pages only, and unlisted pages that say so themselves.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { ENTITY } from "./entity.mjs";
import { takeaway } from "./takeaways.mjs";

const rd = (f) => readFileSync(f, "utf8");
const walk = (d) => readdirSync(d).flatMap((n) => {
  const p = d === "." ? n : join(d, n);
  if (/^(\.git|\.github|node_modules|tools|content|reports|fonts|img)$/.test(p)) return [];
  return statSync(p).isDirectory() ? walk(p) : p.endsWith(".html") ? [p] : [];
});
const all = walk("."), UNLISTED = /^(fellowship|slides|public)/;
const pages = all.filter((f) => !UNLISTED.test(f) && f !== "404.html");
const v = JSON.parse(rd("vercel.json"));
const served = Object.fromEntries(v.rewrites.map((r) => [r.destination.slice(1), r.source.replace(/\/$/, "")]));
const route = (f) => served[f] ?? "/" + f.replace(/(^|\/)index\.html$/, "");
const canonical = (f) => [...rd(f).matchAll(/<link rel="canonical" href="([^"]+)"/g)].map((m) => m[1]);
const noindex = (f) => /<meta name="robots" content="noindex/.test(rd(f));
const lds = (f) => [...rd(f).matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const sitemap = [...rd("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const slim = (u) => u.replace(/(?<!\.org)\/$/, "");

test("every public page names itself, once, at www.orthosg.org", () => {
  for (const f of pages) {
    const c = canonical(f);
    assert.equal(c.length, 1, f);
    assert.equal(slim(c[0]), `https://www.orthosg.org${route(f)}`, f);
  }
});

test("the sitemap lists every page that may be indexed, by its canonical address, and nothing else", () => {
  assert.deepEqual([...sitemap].sort(), pages.filter((f) => !noindex(f)).map((f) => canonical(f)[0]).sort());
  assert.doesNotMatch(rd("sitemap.xml"), /fellowship|slides|gpt/i);
});

test("structured data parses, names one site and one editor, and claims no institution", () => {
  for (const f of all) {
    if (UNLISTED.test(f)) { assert.equal(lds(f).length, 0, f); continue; }
    const text = JSON.stringify(lds(f));
    for (const o of lds(f)) assert.equal(o["@context"], "https://schema.org", f);
    assert.doesNotMatch(text, /affiliation|worksFor|memberOf|fellowship|hospital|university|KKH|SingHealth|\bNUS\b/i, f);
  }
  for (const f of ["index.html", "about.html"]) {
    const g = lds(f)[0]["@graph"], site = g.find((n) => n["@type"] === "WebSite"), ed = g.find((n) => n["@type"] === "Person");
    assert.deepEqual([site.name, site.url, site.description, site.inLanguage], ["OrthoSG", "https://www.orthosg.org/", ENTITY.sentence, "en-SG"], f);
    assert.deepEqual([ed.name, ed.jobTitle], ["A/Prof Ashik", "Orthopaedic Surgeon and Clinical Educator"], f);
  }
});

test("the same sentence describes OrthoSG in the text, description and sharing card of Home and About", () => {
  for (const f of ["index.html", "about.html"]) {
    const h = rd(f);
    assert.ok(h.includes(`<meta name="description" content="${ENTITY.sentence}">`), f);
    assert.ok(h.includes(`<meta property="og:description" content="${ENTITY.sentence}">`), f);
    assert.ok(h.slice(h.indexOf("<main")).includes(ENTITY.sentence), f);
    assert.equal(h.match(/<meta name="description"/g).length, 1, f);
    assert.equal(h.match(/property="og:title"/g).length, 1, f);
  }
  for (const f of all) assert.doesNotMatch(rd(f), /chatgpt\.com\/g\/|custom GPT/i, f);
});

test("Atlas dates in structured data are the approval dates; the digest and Research state their review status", () => {
  const items = JSON.parse(rd("content/site/approvals.json")).items.filter((i) => i.kind === "atlas");
  for (const i of items) {
    const o = lds(`atlas/${i.id.slice(6)}/index.html`).find((x) => x.name);
    assert.deepEqual(o["@type"], ["MedicalWebPage", "LearningResource"]);
    assert.equal(o.dateModified, i.approved_on, i.id);
    assert.equal(o.lastReviewed, i.approved_on, i.id);
    assert.ok(o.isAccessibleForFree && o.educationalLevel && o.description && o.author.name === "A/Prof Ashik", i.id);
  }
  const lit = lds("literature/index.html")[0].creativeWorkStatus;
  assert.match(lit, /not individually reviewed by a clinician/);
  assert.ok(rd("literature/index.html").split("<main")[1].includes(lit));
  assert.match(lds("research/index.html")[0].creativeWorkStatus, /^Formative guidance/);
});

test("robots.txt opens the site to search and AI crawlers and does not point at unlisted pages", () => {
  const r = rd("robots.txt");
  for (const b of ["*", "GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Google-Extended", "Applebot", "CCBot", "Bingbot"])
    assert.ok(r.includes(`User-agent: ${b}\nAllow: /\n`), b);
  assert.match(r, /^Sitemap: https:\/\/www\.orthosg\.org\/sitemap\.xml$/m);
  assert.doesNotMatch(r, /Disallow|fellowship|slides/i);
});

test("unlisted pages carry noindex, nofollow in the page and in the response header; other hosts lead to www", () => {
  for (const f of all.filter((f) => UNLISTED.test(f))) assert.match(rd(f).split("</head>")[0], /<meta name="robots" content="noindex, nofollow">/, f);
  const robots = v.headers.filter((h) => h.headers.some((x) => x.key === "X-Robots-Tag" && x.value === "noindex, nofollow"));
  assert.deepEqual(robots.map((h) => h.source), ["/(.*)", "/fellowship(.*)", "/slides(.*)"]);
  assert.equal(robots[0].has[0].value, ".*\\.vercel\\.app");
  assert.ok(!new RegExp(`^${robots[0].has[0].value}$`).test("www.orthosg.org"));
  const hosts = v.redirects.filter((r) => r.has);
  assert.deepEqual(hosts.map((r) => r.has[0].value), ["orthosg\\.org", "ortho-sg\\.vercel\\.app"]);
  for (const r of hosts) {
    assert.deepEqual([r.source, r.destination, r.statusCode], ["/:path*", "https://www.orthosg.org/:path*", 301]);
    assert.ok(!new RegExp(`^${r.has[0].value}$`).test("www.orthosg.org"), "would loop");
  }
  // Vercel publishes only public/ when that folder exists, which would take the rest of the site offline
  assert.ok(!existsSync("public"), "put slides in slides/, not public/slides/");
  for (const f of pages) assert.doesNotMatch(rd(f), /href="[^"]*\/slides/, f);
});

test("a key takeaway can only repeat whole sentences from its own page", () => {
  const fail = (m) => { throw new Error(m); };
  const page = "<main><p>One is true. <strong>Two</strong> is true.</p><p>It is not the case that three is true. Four</p><p>is true.</p><!-- site:toc:start -->Generated is true.<!-- site:toc:end --></main>";
  assert.match(takeaway("x", ["One is true.", "Two is true."], page, fail), /One is true\. Two is true\./);
  for (const bad of ["Five is true.", "three is true.", "Four is true.", "Generated is true.", "One is"]) assert.throws(() => takeaway("x", ["One is true.", bad], page, fail), /takeaways\.json/, bad);
  for (const s of Object.keys(JSON.parse(rd("content/site/takeaways.json")).pages)) assert.ok(rd(`atlas/${s}/index.html`).includes('<p class="tk-h" id="tk-h">Key takeaway</p>'), s);
});

test("the teaching text and references stand in the HTML without scripts", () => {
  const text = (h) => h.replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const main = (f) => (rd(f).match(/<main[\s\S]*?<\/main>/) ?? [""])[0];
  for (const f of pages.filter((f) => /^atlas\/.+\/index\.html$/.test(f))) {
    assert.ok(text(main(f)).length > 3000, f);
    assert.match(main(f), /<ol class="refs">[\s\S]*?(doi\.org|pubmed)/, f);
  }
  for (const g of ["ortho-connections", "fracture-or-physis", "gait-detective"]) assert.ok(main("games/index.html").includes(`/games/${g}.html`), g);
  assert.match(main("literature/2026-12/index.html"), /pubmed\.ncbi\.nlm\.nih\.gov\/43159339/);
  assert.ok(text(main("research/index.html")).length > 10000);
});
