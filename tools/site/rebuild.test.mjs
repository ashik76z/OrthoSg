// Acceptance checks for the 25 Dec 2026 audit work items that no other suite covers:
// tokens, shared shell, search names, exam routes, storage and response headers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

const rd = (f) => readFileSync(f, "utf8");
const walk = (d, ext) => readdirSync(d).flatMap((n) => {
  const p = d === "." ? n : join(d, n);
  if (/^(\.git|\.github|node_modules|tools|content|reports|fonts|img|_archive)$/.test(n)) return [];
  return statSync(p).isDirectory() ? walk(p, ext) : p.endsWith(ext) ? [p] : [];
});
const pages = walk(".", ".html").filter((f) => !f.startsWith("fellowship") && !f.startsWith("parallax"));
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

test("one header, footer, feedback link and responsibility link on every public page", () => {
  for (const f of pages) {
    const h = rd(f);
    assert.equal(h.split('<header class="osg-shell">').length, 2, f);
    assert.equal(h.split('<footer class="osg-foot"').length, 2, f);
    assert.match(h, /Share feedback or report an error/, f);
    assert.match(h, /href="\/about\.html#ch3"/, f);
    assert.match(h, /class="osg-skip"|class="skip"/, f);
  }
});

test("site-wide search data covers vivas, calculators and drills by the names people type", () => {
  const O = OSG(), text = JSON.stringify([O.vivaCards, O.tools, O.drills, O.resources]).toLowerCase();
  for (const q of ["ddh", "scfe", "sufe", "ctev", "lld", "kocher"]) assert.ok(text.includes(q), q);
  assert.ok(!O.tools.some((t) => t.withheld));
  assert.doesNotMatch(rd("site-data.js"), /fellowship/i);
});

test("FRCS, About and plural Fellowship addresses lead to real pages without a loop; headers are set and the content policy is enforced", () => {
  const v = JSON.parse(rd("vercel.json"));
  const to = Object.fromEntries(v.redirects.filter((r) => !r.has).map((r) => [r.source, r.destination]));
  assert.deepEqual(to, { "/frcs": "/viva", "/about": "/about.html", "/fellowships": "/fellowship", "/fellowships/": "/fellowship" });
  assert.ok(existsSync("fellowship/index.html"));
  for (const source of ["/fellowships", "/fellowships/"]) {
    assert.equal(v.redirects.find((r) => r.source === source).permanent, true);
    assert.ok(v.headers.some((h) => h.source === "/fellowship(.*)" && h.headers.some((x) => x.key === "X-Robots-Tag" && x.value === "noindex, nofollow")));
  }
  const h = Object.fromEntries(v.headers[0].headers.map((x) => [x.key, x.value]));
  assert.equal(h["X-Content-Type-Options"], "nosniff");
  assert.ok(h["Content-Security-Policy"] && !h["Content-Security-Policy-Report-Only"]);
  const csp = Object.fromEntries(h["Content-Security-Policy"].split("; ").map((d) => [d.split(" ")[0], d.split(" ").slice(1).join(" ")]));
  // everything comes from this site: no outside address, and no eval
  assert.doesNotMatch(h["Content-Security-Policy"], /https?:|\*|unsafe-eval/);
  assert.deepEqual([csp["default-src"], csp["connect-src"], csp["font-src"], csp["object-src"], csp["base-uri"], csp["frame-ancestors"]], ["'self'", "'self'", "'self'", "'none'", "'self'", "'none'"]);
});

test("Finals stores nothing until the learner asks", () => {
  const f = rd("finals/finals.js");
  assert.match(f, /if \(keeping\(\)\) localStorage\.setItem/);
});

test("Finals prompts give no rating without an answer and claim no official mark", () => {
  const h = rd("finals/index.html"), part = (id) => h.slice(h.indexOf(`id="${id}"`), h.indexOf("</article>", h.indexOf(`id="${id}"`)));
  assert.doesNotMatch(h, /Finally, rate my grasp/);
  assert.match(part("p-cards"), /Do not rate my understanding/);
  for (const id of ["p-exam", "p-history"]) { assert.match(part(id), /patient safety/); assert.match(part(id), /Do not give a pass mark/); }
  assert.match(part("p-imaging"), /do not claim to be showing or interpreting an image/);
});

test("Research: exposure comes before outcome, and the page states that approval or a waiver is assumed", () => {
  assert.match(rd("research/js/data/pathways.js"), /grouped by an exposure or treatment already recorded, then compared on a later outcome/);
  assert.match(rd("research/index.html"), /assumes your IRB approval or waiver is already in place\. Never paste patient details/);
  assert.match(rd("research/js/app.js"), /assuming approval or waiver is in place/);
});

test("the elbow lesson shows the same four steps, in the lesson page's own order, on each page that carries it", () => {
  const lesson = JSON.parse(rd("content/site/registry.json")).lesson;
  const own = [...rd("lesson/supracondylar/index.html").matchAll(/<p class="ls-k">\d (\w+)<\/p>/g)].map((m) => m[1]);
  assert.deepEqual(lesson.steps.map((x) => x.kind), own, "the lesson page and the step list agree");
  assert.match(rd("lesson/supracondylar/index.html"), new RegExp(`Lesson · ${own.length} steps`));
  for (const s of lesson.steps.filter((x) => x.file)) {
    const nav = rd(s.file).match(/<nav class="osg-route"[\s\S]*?<\/nav>/)[0];
    assert.match(nav, new RegExp(`Step ${lesson.steps.indexOf(s) + 1} of ${own.length}`));
    for (const o of lesson.steps) if (o !== s) assert.ok(nav.includes(`href="${o.href}"`), `${s.file} -> ${o.href}`);
  }
});

test("audit feedback links prefill the matching existing module, without changing the form destination", () => {
  const { feedback } = JSON.parse(rd("content/site/registry.json"));
  const choices = {
    "index.html": "Home page, search or navigation", "viva/index.html": "FRCS & Viva",
    "finals/index.html": "Finals practice", "calc/index.html": "Teaching calculators (Tools)",
    "lab/draw-the-line/index.html": "Draw the line, lessons or Weak spots",
    "lab/weak-spots/index.html": "Draw the line, lessons or Weak spots",
    "lesson/scoliosis/index.html": "Draw the line, lessons or Weak spots",
    "lesson/supracondylar/index.html": "Draw the line, lessons or Weak spots",
    "research/index.html": "Research studio", "ai-playbook/index.html": "AI Playbook for Medical Students",
    "games/index.html": "3D arcade", "games/comet-reef/index.html": "3D arcade",
    "games/cortex-grove/index.html": "3D arcade", "games/rat-sharpshooting/index.html": "3D arcade"
  };
  const form = new URL(feedback.form);
  for (const [f, choice] of Object.entries(choices)) {
    const link = rd(f).match(/<a class="osg-fix" href="([^"]+)"/);
    assert.ok(link, f);
    const u = new URL(link[1].replace(/&amp;/g, "&"));
    assert.equal(u.origin + u.pathname, form.origin + form.pathname, f);
    assert.equal(u.searchParams.get("entry.1439680833"), choice, f);
  }
  assert.match(rd("about.html"), /aggregate for educational service audit/);
});

// The four approved reading editions change only paper, never semantic or darkroom colours.
test("weekly reading palette turns over at Monday midnight SGT, with a continuous four-week cycle", () => {
  const js = rd("shell.js");
  const run = (date, pathname = "/", noindex = false, hasShell = true) => {
    const root = { dataset: {}, style: { setProperty() {} } };
    const shell = { querySelector: () => null, offsetHeight: 80 };
    const document = { documentElement: root, querySelector: (s) => s === ".osg-shell" ? (hasShell ? shell : null) : (noindex ? {} : null) };
    const Clock = class extends Date { static now() { return Date.parse(date); } };
    vm.runInNewContext(js, { document, Date: Clock, location: { pathname }, navigator: {}, addEventListener() {} });
    return root.dataset.osgPalette;
  };
  assert.equal(run("2026-12-01T00:00:00Z"), "ivory");
  assert.equal(run("2027-01-03T15:59:59.999Z"), "ivory");
  assert.equal(run("2027-01-03T16:00:00.000Z"), "mist");
  assert.equal(run("2027-01-10T16:00:00.000Z"), "sage");
  assert.equal(run("2027-01-17T16:00:00.000Z"), "pearl");
  assert.equal(run("2027-01-24T16:00:00.000Z"), "ivory");
  // Not ISO week-number modulo 4: the cycle never skips or repeats at new year.
  assert.equal(run("2027-12-26T16:00:00.000Z"), "ivory");
  assert.equal(run("2028-01-02T16:00:00.000Z"), "mist");
  for (const path of ["/", "/about.html", "/viva", "/finals", "/tools", "/lab/draw-the-line/", "/lab/weak-spots/", "/research/", "/ai-playbook/", "/lesson/scoliosis/", "/lesson/supracondylar/"]) {
    assert.equal(run("2027-01-10T16:00:00Z", path), "sage", path);
  }
  for (const path of ["/games", "/games/", "/games/comet-reef/", "/fellowship", "/fellowship/", "/faculty", "/parallax/", "/slides/", "/api/faculty"]) {
    assert.equal(run("2027-01-10T16:00:00Z", path), undefined, path);
  }
  assert.equal(run("2027-01-10T16:00:00Z", "/404.html", true), undefined);
  assert.equal(run("2027-01-10T16:00:00Z", "/lesson/scoliosis/tutor/", true), undefined);
  assert.equal(run("2027-01-10T16:00:00Z", "/", false, false), undefined);
});

test("the four approved paper colours pass contrast and preserve the original fallback and darkroom", () => {
  const css = rd("tokens.css");
  const editions = Array.from(css.matchAll(/:root\[data-osg-palette="([^"]+)"\]\{(--osg-paper):(#[0-9a-f]{6})\}/g), m => [m[1], m[3]]);
  assert.deepEqual(editions, [["ivory","#fff7ed"],["mist","#e6fbff"],["sage","#f3fbe0"],["pearl","#f8f6fc"]]);
  assert.equal((css.match(/data-osg-palette=/g) ?? []).length, 4);
  assert.match(css, /@media screen\s*\{\s*:root\[data-osg-palette=/);
  assert.match(css, /--osg-paper:#f8f7f3;--osg-surface:#fff/);
  assert.match(css, /--osg-dark:#0b1628;--osg-dark-2:#11262f/);
  const lum = (hex) => hex.slice(1).match(/../g).map(x => parseInt(x, 16) / 255).map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4).reduce((n, x, i) => n + x * [0.2126, 0.7152, 0.0722][i], 0);
  for (const [name, paper] of editions) {
    for (const key of ["ink", "slate", "teal", "teal-ink", "copper-ink", "ok", "bad", "amber-ink", "focus"]) {
      const colour = css.match(new RegExp("--osg-" + key + ":(#[0-9a-f]{6})"))[1];
      assert.ok((lum(paper) + .05) / (lum(colour) + .05) >= 4.5, name + ": " + key);
    }
  }
});
