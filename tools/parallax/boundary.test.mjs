// node --test tools/parallax/boundary.test.mjs : PARALLAX stays private, safe and offline.
// Unlisted and unpublished; the exact banner on every view including print; no network, storage, free text,
// accounts, telemetry or AI calls; drafts and the clinical review queue never reach a served or cached file;
// models labelled as schematic; the owner credited as "Ashik" only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const rd = (p) => readFileSync(join(ROOT, p), "utf8");
const BANNER = "Educational simulation tool only. Not for clinical diagnosis or patient care. Do not enter identifiable patient data.";
const walk = (d, re) => readdirSync(join(ROOT, d)).flatMap((f) => { const p = join(d, f); return statSync(join(ROOT, p)).isDirectory() ? walk(p, re) : re.test(f) ? [p] : []; });
const PAGES = walk("parallax", /\.html$/), SCRIPTS = walk("parallax", /\.js$/), STYLES = walk("parallax", /\.css$/);

test("the exact banner sits in every PARALLAX page's own markup, visible, and no print rule hides it", () => {
  assert.deepEqual(PAGES.sort(), ["parallax/examiner/index.html", "parallax/index.html"]);
  for (const p of PAGES) {
    const h = rd(p).replace(/<noscript>[\s\S]*?<\/noscript>/g, "");
    const m = h.match(new RegExp(`<p class="osg-banner">${BANNER.replace(/\./g, "\\.")}</p>`));
    assert.ok(m, p);
    assert.ok(h.indexOf(m[0]) < h.indexOf("<main"), `${p}: banner above the content`);
  }
  for (const css of STYLES.map(rd)) for (const block of css.matchAll(/@media print\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g)) for (const rule of block[1].matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!/display\s*:\s*none|visibility\s*:\s*hidden/.test(rule[2])) continue;
    for (const sel of rule[1].split(",").map((s) => s.trim())) assert.doesNotMatch(sel, /osg-banner|osg-shell|^header$|^\.px-shell$/, sel);
  }
  // the shell stays in normal flow when printed, so the banner prints on the first page
  assert.match(rd("parallax/parallax.css"), /@media print\{[^]*\.px-shell\{position:static\}/);
});

test("unlisted: noindex in every page and in the response header, never cached offline, not listed anywhere", () => {
  for (const p of PAGES) assert.match(rd(p).split("</head>")[0], /<meta name="robots" content="noindex, nofollow">/, p);
  const v = JSON.parse(rd("vercel.json"));
  assert.ok(v.headers.some((h) => h.source === "/parallax(.*)" && h.headers.some((x) => x.key === "X-Robots-Tag" && x.value === "noindex, nofollow")));
  // Owner said "merge" to "merged live at /parallax/" on 27 Dec 2026: served, but unlisted and noindexed (checked above and below).
  assert.ok(!rd(".vercelignore").split(/\s+/).includes("parallax"), "served at /parallax/ by the owner's decision of 27 Dec 2026");
  const sw = rd("sw.js");
  assert.ok(JSON.parse(sw.match(/const NEVER = (\[.*\]);/)[1]).includes("/parallax"));
  assert.ok(!JSON.parse(sw.match(/const PRECACHE = (\[.*\]);/)[1]).some((u) => u.includes("parallax")));
  for (const f of ["sitemap.xml", "site-data.js", "robots.txt", "manifest.webmanifest", "content/site/registry.json"]) assert.doesNotMatch(rd(f), /parallax/i, f);
  // no page outside /parallax links to it
  const outside = walk(".", /\.(html|js)$/).filter((p) => !/^(parallax|tools|\.git|node_modules|content)\//.test(p) && !p.includes("/three/"));
  for (const p of outside) assert.doesNotMatch(rd(p), /href=["'][^"']*\/parallax/i, p);
});

test("nothing leaves the page: no network, storage, accounts, telemetry or AI calls in PARALLAX code", () => {
  for (const p of [...SCRIPTS, ...PAGES]) {
    const src = rd(p);
    assert.doesNotMatch(src, /\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|import\s*\(|importScripts|serviceWorker/, `${p}: network`);
    assert.doesNotMatch(src, /localStorage|sessionStorage|indexedDB|document\.cookie|caches\./, `${p}: storage`);
    assert.doesNotMatch(src, /gtag|analytics|_vercel\/insights|plausible|sentry|openai|anthropic|https?:\/\/[^"'\s]*api\.|\/v1\/messages/i, `${p}: telemetry or AI`);
    for (const m of src.matchAll(/(?:src|href)=["']([^"']+)["']/g)) assert.ok(!/^(https?:)?\/\//.test(m[1]), `${p}: loads ${m[1]} from another site`);
  }
  // the only absolute address is the brand link home, which loads nothing
  for (const p of PAGES) for (const m of rd(p).matchAll(/<(?:script|link)[^>]+(?:src|href)="([^"]+)"/g)) assert.ok(!m[1].startsWith("/"), `${p}: ${m[1]} must be relative so the offline copy works`);
});

test("no free text: learners answer with choices, sliders and taps only", () => {
  for (const p of PAGES) {
    const h = rd(p);
    assert.doesNotMatch(h, /<textarea|contenteditable|<input(?![^>]*type="(?:range|radio|checkbox)")[^>]*>/i, p);
    assert.doesNotMatch(h, /<form/i, `${p}: nothing to submit`);
  }
  for (const p of SCRIPTS) {
    const src = rd(p);
    assert.doesNotMatch(src, /createElement\(\s*["']textarea|type:\s*["'](?:text|search|email|tel|number|url|password)["']|contentEditable/, p);
    for (const m of src.matchAll(/h\("input",\s*\{\s*type:\s*"([a-z]+)"/g)) assert.ok(["radio", "range", "checkbox"].includes(m[1]), `${p}: input ${m[1]}`);
  }
});

test("drafts and the clinical review queue never reach a served or cached file", () => {
  const q = JSON.parse(rd("tools/parallax/review-queue.json"));
  assert.ok(q.items.length >= 6 && q.items.every((i) => ["withheld", "approved"].includes(i.state)));
  for (const t of ["supracondylar", "lateral condyle", "radial neck", "Monteggia", "normal development and positioning"]) assert.ok(q.items.some((i) => i.topic === t), t);
  const served = [...PAGES, ...SCRIPTS, ...STYLES, "sw.js", "site-data.js"].map((p) => [p, rd(p)]);
  // withheld items never appear; an approved item appears only in clinical.js, and only if it has a build location
  for (const it of q.items) for (const [p, s] of served) {
    const found = s.includes(it.proposed.slice(0, 60));
    if (it.state === "approved" && it.build && p === "parallax/js/clinical.js") assert.ok(found, `${it.id} approved but missing from clinical.js`);
    else assert.ok(!found, `${it.id} (${it.state}) wording found in ${p}`);
  }
  const ex = JSON.parse(rd("tools/parallax/examples/authoring-example.json"));
  for (const [p, s] of served) assert.ok(!s.includes(ex.id), `draft example in ${p}`);
  assert.ok(rd(".vercelignore").split(/\s+/).includes("tools") && rd(".vercelignore").split(/\s+/).includes("content"), "queue and records are not deployed");
  // no clinical terms in what learners see ("radius" is allowed: it is the capsule geometry's word): the elbow is a schematic model with upper and lower segments
  for (const [p, s] of served.filter(([p]) => p.startsWith("parallax/") && p !== "parallax/js/clinical.js")) assert.doesNotMatch(s, /supracondylar|condyl|radial neck|Monteggia|fracture|ossification|Gartland|Baumann|humer|\bulna\b|radial|olecran|capitell/i, p);
});

test("models are labelled as schematic and simulated beside every image, never as films", () => {
  const stage = rd("parallax/js/stage.js");
  assert.match(stage, /Schematic model · simulated projection/); assert.match(stage, /Schematic model · surface view/);
  for (const p of PAGES) { assert.match(rd(p), /Not films, and not validated anatomy|Schematic model\./, p); assert.match(rd(p), /class="px-label"/, p); }
  for (const p of [...PAGES, ...SCRIPTS].filter((p) => p !== "parallax/js/clinical.js")) assert.doesNotMatch(rd(p), /\b(radiograph|X-ray|x-ray)\b(?![^<]*schematic)/, `${p}: never calls an image a radiograph`);
});

test("the owner is credited as Ashik only, with no title or affiliation", () => {
  for (const p of [...PAGES, ...SCRIPTS, "content/parallax/cases/01-hidden-depth.json"]) assert.doesNotMatch(rd(p), /A\/Prof|Associate Professor|\bHOD\b|KKH|SingHealth|Duke-NUS|\bNUS\b|MSK ACP|Dr\.? Mohd|Zainuddin/, p);
  for (const p of PAGES) assert.match(rd(p), /by Ashik\./, p);
});

test("PARALLAX scripts parse and load in a fixed order that works from a file on disk", () => {
  const order = [...rd("parallax/index.html").matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(order, ["js/engine.js", "js/teach.js", "js/cases.js", "js/clinical.js", "js/practice.js", "js/stage.js", "js/app.js"]);
  for (const p of PAGES) assert.doesNotMatch(rd(p), /type="module"|importmap/, `${p}: classic scripts, so file:// works`);
  for (const p of PAGES) for (const m of rd(p).matchAll(/(?:src|href)="(\.\.?\/[^"#?]+|[a-z][^":#?]*\.(?:js|css|svg))"/g)) {
    const target = join(ROOT, p, "..", m[1]);
    assert.ok(existsSync(target), `${p}: ${m[1]} missing`);
  }
});

test("the standalone offline edition opens from disk: every file it refers to is inside it, and it runs with the network blocked", async () => {
  const { execFileSync } = await import("node:child_process");
  const { mkdtempSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { load } = await import("./fakedom.mjs");
  const out = join(mkdtempSync(join(tmpdir(), "pxs-")), "parallax-offline");
  execFileSync("node", ["tools/parallax/standalone.mjs", out], { cwd: ROOT });
  for (const page of ["parallax/index.html", "parallax/examiner/index.html"]) {
    const h = readFileSync(join(out, page), "utf8");
    assert.ok(h.includes(BANNER), `${page}: banner offline`);
    for (const m of h.matchAll(/(?:src|href)="([^"#?]+)/g)) {
      if (m[1] === "https://www.orthosg.org/") continue; // brand link only; loads nothing
      assert.ok(!/^[a-z]+:|^\//.test(m[1]), `${page}: ${m[1]} is not relative`);
      assert.ok(existsSync(join(out, page, "..", m[1])), `${page}: ${m[1]} missing from the offline copy`);
    }
    const p = load(out, page);
    assert.deepEqual(p.errors, [], `${page} runs offline with fetch, XHR and storage blocked`);
  }
  const tokens = readFileSync(join(out, "tokens.css"), "utf8");
  for (const m of tokens.matchAll(/url\(([^)]+)\)/g)) assert.ok(existsSync(join(out, m[1])), m[1]);
});

test("accessibility basics: 44 px targets, visible focus, reduced motion, named controls, one h1, English (UK)", () => {
  const css = rd("parallax/parallax.css");
  for (const sel of [".px-btn{", ".px-choice{", ".px-nav a{"]) assert.match(css, new RegExp(sel.replace(/[.{]/g, (c) => "\\" + c) + "[^}]*min-height:44px"), sel);
  assert.match(css, /:focus-visible[^{]*\{outline:3px solid/);
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)/);
  assert.match(css, /\.px-choice:has\(input:focus-visible\)\{outline/);
  for (const p of PAGES) {
    const h = rd(p);
    assert.match(h, /<html lang="en-GB">/); assert.equal((h.match(/<h1[ >]/g) || []).length, 1, `${p}: one h1`);
    assert.match(h, /class="osg-skip" href="#main"/);
    for (const b of h.matchAll(/<button([^>]*)>([^<]*)</g)) assert.ok(b[2].trim() || /aria-label="[^"]+"/.test(b[1]), `${p}: unnamed button`);
    for (const i of h.matchAll(/<input([^>]*)>/g)) assert.ok(/aria-label=|type="(radio|checkbox)"/.test(i[1]) || /id="lab-slider"/.test(i[1]), `${p}: unnamed input ${i[0]}`);
  }
  assert.match(rd("parallax/js/stage.js"), /role: "img", "aria-label"/);
  assert.match(rd("parallax/js/app.js"), /setAttribute\("aria-label", V\.label\)/, "the one-variable slider is named after its variable");
});

test("approved clinical lines: exact approved wording, sourced, hash-bound; any edit or missing source fails the build", async () => {
  const { clinical } = await import("./build.mjs");
  const { createHash } = await import("node:crypto");
  const q = JSON.parse(rd("tools/parallax/review-queue.json"));
  const sha = (t) => createHash("sha256").update(t).digest("hex");
  const approved = q.items.filter((i) => i.state === "approved");
  assert.deepEqual(approved.map((i) => i.id), ["C1", "C5"]);
  for (const it of approved) {
    assert.equal(it.approved_hash, sha(it.proposed)); assert.equal(it.approved_by, "Ashik");
    assert.ok(it.sources.length && it.sources.every((s) => (s.doi || s.pmid) && s.title && s.supports), it.id);
  }
  assert.deepEqual(q.items.filter((i) => i.state === "withheld").map((i) => i.id), ["C2", "C3", "C4", "C6"]);
  const { out, problems } = clinical(q);
  assert.deepEqual(problems, []); assert.deepEqual(out.map((o) => o.id), ["C1"], "C5 has no place in this build");
  // an edit after approval, or a missing source, is refused
  const edited = JSON.parse(JSON.stringify(q)); edited.items[0].proposed += " Edited.";
  assert.match(clinical(edited).problems.join(), /C1: wording changed after approval/);
  const unsourced = JSON.parse(JSON.stringify(q)); unsourced.items[0].sources = [];
  assert.match(clinical(unsourced).problems.join(), /C1: approved without a source/);
});

test("images keep their shape: every rule that caps the frame's height also caps its width at the same ratio (found in the browser walk)", () => {
  const css = rd("parallax/parallax.css");
  for (const m of css.matchAll(/\.px-frame\{([^}]*)\}/g)) {
    const h = m[1].match(/max-height:(\d+)vh/);
    if (!h) continue;
    assert.ok(m[1].includes(`max-width:calc(${h[1]}vh * 220 / 364)`) || new RegExp(`\\.px-frame\\{max-width:calc\\(${h[1]}vh \\* 220 / 364\\)`).test(css), `height cap ${h[1]}vh without a matching width cap`);
  }
  assert.match(css, /\.px-frame\{position:relative;aspect-ratio:220\/364/);
});
