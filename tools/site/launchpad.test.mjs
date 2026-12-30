// node --test tools/site/launchpad.test.mjs : Home is a launchpad. Every public section is one tap away, and offline or unlisted sections are not shown.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const rd = (f) => readFileSync(f, "utf8");
const main = (f) => rd(f).match(/<main[\s\S]*?<\/main>/)[0].replace(/<!--[\s\S]*?-->/g, "");
const paths = (h) => [...h.matchAll(/href="([^"]+)"/g)].map((m) => m[1].split(/[?#]/)[0]);
const OFF = /\/(literature|fellowship|slides|parallax|atlas)\b/;

test("the line drill is the sole primary action; the other tracks and arcade remain reachable", () => {
  const h = main("index.html"), hero = h.slice(h.indexOf("ed-hero"), h.indexOf("ed-launch"));
  const tracks = h.slice(h.indexOf("ed-launch"), h.indexOf("ed-more"));
  const primary = [...h.matchAll(/<a class="ed-primary" href="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(primary, ["/lab/draw-the-line/#ahl"]);
  assert.ok(paths(hero).includes("/viva"));
  assert.deepEqual([...tracks.matchAll(/<h2[^>]*>([^<]+)<\/h2>/g)].map(m => m[1]), ["Practise for your next exam", "Turn a question into a study"]);
  for (const p of ["/viva", "/finals", "/research"]) assert.ok(paths(tracks).includes(p), p);
  assert.ok(!paths(hero + tracks).includes("/games"));
  assert.equal(paths(h).filter(p => p === "/games").length, 1);
  assert.ok(paths(h.slice(h.indexOf('class="wrap ed-break"'))).includes("/games"));
});

test("every page in the sitemap is a direct link in the body of Home; tutor views open from their lesson", () => {
  const on = paths(main("index.html")), pages = [...rd("sitemap.xml").matchAll(/<loc>https:\/\/www\.orthosg\.org([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.ok(pages.length > 8);
  for (const p of pages) {
    if (p === "/") continue;
    if (p.endsWith("/tutor/")) { assert.ok(paths(main(p.slice(1).replace("tutor/", "index.html"))).includes(p), p); continue; }
    assert.ok(on.includes(p), `${p} is not linked from Home`);
  }
});

test("offline and unlisted sections are absent from the menu, footer, sitemap, Home and About", () => {
  for (const f of ["index.html", "about.html", "sitemap.xml"]) assert.doesNotMatch(rd(f), OFF, f);
});

test("Home stays short: one licensed reference film and no media carousel", () => {
  const h = main("index.html"), words = h.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
  assert.equal((h.match(/<img\b/g)||[]).length,1); assert.match(h,/home-elbow-xray-kilborn\.jpg/); assert.match(h,/CC BY-SA 4\.0/); assert.doesNotMatch(h, /<(picture|video)\b/);
  assert.ok(words <= 230, `${words} words`);
});

test("practice routes: one visible task action, complete chooser, and continuation", () => {
  const line = rd("lab/draw-the-line/index.html"), dl = rd("lab/draw-the-line/ui.js"), viva = rd("viva/index.html"), calc = rd("calc/index.html"), calcJs = rd("calc/calc.js");
  assert.match(line, /<a href="\/lab\/draw-the-line\/" aria-current="page">Draw the line<\/a>/);
  assert.equal((line.match(/data-drill="/g) || []).length, 6);
  assert.match(dl, /work\.prepend\(prompt, bar\); work\.after\(pick\)/);
  assert.match(dl, /anchor\.id = b\.id; b\.removeAttribute\('id'\)/);
  assert.match(dl, /start\(\); showTask\(\)/);
  assert.ok(viva.indexOf('id="v-start"') < viva.indexOf('id="v-stem"'));
  assert.match(viva, /class="osg-continue" href="\/tools"/);
  const tabs = calc.match(/<nav class="c-tabs"[\s\S]*?<\/nav>/)[0];
  assert.equal((tabs.match(/href="#/g) || []).length, 7);
  assert.match(calcJs, /Next calculator:/);
  for (const game of ["rat-sharpshooting", "comet-reef"]) assert.match(rd(`games/${game}/index.html`), /href="\/lab\/draw-the-line\/#ahl">Back to practice/);
});
