// node --test tools/site/atlas-pages.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { atlasPage, articleIds, regionsFromIndex } from "./atlas-pages.mjs";

const fail = (m) => { throw new Error(m); };
const splice = (text, name, body) => text.replace(new RegExp(`(<!-- site:${name}:start[^>]*-->)[\\s\\S]*?(<!-- site:${name}:end -->)`), (_, a, b) => `${a}\n${body}\n${b}`);
const page = (h1 = '<h1><span class="h1-t">Demo page</span> A hook</h1>') => `<script src="/atlas/atlas-page.js" defer></script>
<!-- site:crumbs:start --><!-- site:crumbs:end -->${h1}<dl class="meta"><!-- site:trust:start --><!-- site:trust:end --></dl>
<article><h2>First part</h2><p>x</p><h2>First part</h2><h2 id="check">Check yourself</h2><h2>References</h2><ol class="refs"><li>A</li><li>B</li></ol>
<!-- site:approval:start --><!-- site:approval:end --><!-- site:pn:start --><!-- site:pn:end --></article><aside><!-- site:toc:start --><!-- site:toc:end --></aside>`;
const args = (html) => ({ html, file: "demo", slug: "demo", title: "Demo page", approved: "16 Dec 2026", prev: null, next: { slug: "b", title: "Bee" }, region: "hip", splice, fail });

test("headings get stable, unique ids and References becomes #refs", () => {
  const { heads } = articleIds(page(), "demo", fail);
  assert.deepEqual(heads.map((h) => h.id), ["first-part", "first-part-2", "check", "refs"]);
});

test("furniture is generated and a second run changes nothing", () => {
  const once = atlasPage(args(page()));
  assert.match(once, /aria-label="Breadcrumb"[\s\S]*href="\/atlas#hip">Hip</);
  assert.match(once, /2 sources, listed below/);
  assert.match(once, /On this page[\s\S]*href="#first-part"/);
  assert.match(once, /rel="next"><span>Next<\/span>Bee/);
  assert.equal(atlasPage(args(once)), once);
});

test("a heading that does not name the topic fails", () => {
  assert.throws(() => atlasPage(args(page("<h1>Just a hook</h1>"))), /h1 must open/);
});

test("every live Atlas card has a known region", () => {
  const idx = readFileSync(new URL("../../atlas/index.html", import.meta.url), "utf8");
  const r = regionsFromIndex(idx, fail);
  const linked = [...new Set([...idx.matchAll(/href="\/atlas\/([a-z0-9-]+)"/g)].map((m) => m[1]))];
  assert.deepEqual(Object.keys(r).sort(), linked.sort());
});
