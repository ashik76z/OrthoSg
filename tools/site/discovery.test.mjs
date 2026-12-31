// What search engines and AI assistants are told about OrthoSG: one address per page, valid structured data,
// open robots rules, a sitemap of live pages only, and unlisted pages that say so themselves.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { ENTITY } from "./entity.mjs";

const rd = (f) => readFileSync(f, "utf8");
const walk = (d) => readdirSync(d).flatMap((n) => {
  const p = d === "." ? n : join(d, n);
  if (/^(\.git|\.github|node_modules|tools|content|reports|fonts|img|_archive)$/.test(p)) return [];
  return statSync(p).isDirectory() ? walk(p) : p.endsWith(".html") ? [p] : [];
});
const all = walk("."), UNLISTED = /^(fellowship|slides|public|parallax|lesson\/[^/]+\/tutor\/)/;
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
    assert.deepEqual([ed.name, ed.jobTitle, ed.alternateName, ed.honorificPrefix], ["Ashik", undefined, undefined, undefined], f);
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

test("Viva describes itself as a set of practice cards for trainees, in the page's own words", () => {
  const [ld, ...more] = lds("viva/index.html"), h = rd("viva/index.html");
  assert.equal(more.length, 0);
  assert.deepEqual([ld["@type"], ld.url, ld.learningResourceType, ld.audience.audienceType], [["WebPage", "LearningResource"], canonical("viva/index.html")[0], "Interactive viva practice", "Orthopaedic trainees"]);
  assert.equal(ld["@id"], ld.url + "#learning-resource");
  assert.deepEqual([ld.name, ld.inLanguage, ld.isAccessibleForFree, ld.educationalLevel, ld.educationalUse, ld.interactivityType], ["Paediatric viva practice", "en-GB", true, "Postgraduate", "Revision and formative practice", "active"]);
  assert.deepEqual(ld.publisher, { "@type": "Organization", "@id": "https://www.orthosg.org/#publisher", name: "OrthoSG", url: "https://www.orthosg.org/" });
  assert.equal(ld.audience["@type"], "EducationalAudience");
  assert.equal(ld.audience.educationalRole, "Orthopaedic trainee");
  assert.ok(h.includes(`<meta name="description" content="${ld.description.replace(/&/g, "&amp;")}">`));
  assert.doesNotMatch(JSON.stringify(ld), /datePublished|dateModified|numberOfCredits|occupationalCredentialAwarded/);
});

test("every public page and Fellowship report a visit, once; a set-up or a shared list in the address is cut off first", () => {
  const TAG = '<script src="/_vercel/insights/script.js" defer></script>';
  for (const f of all.filter((f) => !f.startsWith("parallax"))) assert.equal(rd(f).split("/_vercel/insights").length, 2, f), assert.ok(rd(f).includes(TAG), f);
  for (const [page, js] of [["calc/index.html", "calc/calc.js"], ["lab/weak-spots/index.html", "lab/weak-spots/ui.js"]]) {
    assert.ok(rd(page).indexOf(`/${js}"`) < rd(page).indexOf(TAG), `${page}: ${js} must run before the visit count`);
    const w = {}, src = rd(js).match(/ {2}window\.va = [^\n]+\n {2}window\.va\('beforeSend'[^\n]+\n/)[0];
    new Function("window", src)(w);
    const [kind, clean] = w.vaq[0];
    assert.equal(kind, "beforeSend");
    assert.deepEqual(clean({ type: "pageview", url: "https://www.orthosg.org/x?w=viva:a#kocher?fever=1" }), { type: "pageview", url: "https://www.orthosg.org/x" }, js);
  }
});

test("Research states its review status in structured data", () => {
  assert.match(lds("research/index.html")[0].creativeWorkStatus, /^Formative guidance/);
});

test("robots.txt opens the site to search and AI crawlers and does not point at unlisted pages", () => {
  const r = rd("robots.txt");
  for (const b of ["*", "GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Google-Extended", "Applebot", "CCBot", "Bingbot"])
    assert.ok(r.includes(`User-agent: ${b}\nAllow: /\n`), b);
  assert.match(r, /^Sitemap: https:\/\/www\.orthosg\.org\/sitemap\.xml$/m);
  assert.doesNotMatch(r, /Disallow|fellowship|slides|parallax/i);
});

test("unlisted pages carry noindex, nofollow in the page and in the response header; other hosts lead to www", () => {
  for (const f of all.filter((f) => UNLISTED.test(f))) assert.match(rd(f).split("</head>")[0], /<meta name="robots" content="noindex, nofollow">/, f);
  const robots = v.headers.filter((h) => h.headers.some((x) => x.key === "X-Robots-Tag" && x.value === "noindex, nofollow"));
  assert.deepEqual(robots.map((h) => h.source), ["/(.*)", "/fellowship(.*)", "/slides(.*)", "/parallax(.*)", "/faculty(.*)", "/api/faculty(.*)", "/lesson/:topic/tutor(.*)"]);
  assert.equal(robots[0].has[0].value, ".*\\.vercel\\.app");
  assert.ok(!new RegExp(`^${robots[0].has[0].value}$`).test("www.orthosg.org"));
  const hosts = v.redirects.filter((r) => r.has);
  assert.deepEqual(hosts.map((r) => r.has[0].value), ["orthosg\\.org", "ortho-sg\\.vercel\\.app", "hub\\.orthosg\\.org"]);
  for (const r of hosts) {
    // every address on the retired hub leads to Home; "/(.*)" also matches the bare address, which "/:path*" does not
    // (the other two hosts are already redirected by their Vercel domain setting)
    const [from, to] = r.has[0].value.startsWith("hub") ? ["/(.*)", ""] : ["/:path*", ":path*"];
    assert.deepEqual([r.source, r.destination, r.statusCode], [from, `https://www.orthosg.org/${to}`, 301]);
    assert.ok(!new RegExp(`^${r.has[0].value}$`).test("www.orthosg.org"), "would loop");
  }
  // Vercel publishes only public/ when that folder exists, which would take the rest of the site offline
  assert.ok(!existsSync("public"), "put slides in slides/, not public/slides/");
  for (const f of pages) assert.doesNotMatch(rd(f), /href="[^"]*\/slides/, f);
});

test("the teaching text and references stand in the HTML without scripts", () => {
  const text = (h) => h.replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const main = (f) => (rd(f).match(/<main[\s\S]*?<\/main>/) ?? [""])[0];
  assert.ok(text(main("research/index.html")).length > 10000);
});
