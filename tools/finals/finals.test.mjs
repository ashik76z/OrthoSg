// node --test tools/finals/finals.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { load, DOMAINS, PLACEHOLDER, dec, selectHtml } from "./build.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const rd = (p) => readFileSync(join(ROOT, p), "utf8");
const ds = load();
const page = rd("finals/index.html");
const options = [...page.match(/<select id="topic">[\s\S]*?<\/select>/)[0].matchAll(/<option>([^<]+)<\/option>/g)].map((m) => dec(m[1]));

test("13 domains in the curriculum order", () => {
  assert.deepEqual(ds.map((d) => d.title), DOMAINS);
});

test("every topic sits in exactly one domain, and the placeholder comes first", () => {
  const all = ds.flatMap((d) => d.topics);
  assert.equal(new Set(all).size, all.length);
  assert.equal(options[0], PLACEHOLDER);
  assert.deepEqual(options.slice(1), all);
});

test("topics named by the registry and homepage links are still on /finals", () => {
  const reg = JSON.parse(rd("content/site/registry.json"));
  const named = [...(reg.daily?.viva_topics ?? []), ...(reg.topics ?? []).map((t) => t.finals_topic).filter(Boolean)];
  assert.ok(named.length > 0);
  for (const t of named) assert.ok(options.includes(t), `missing: ${t}`);
  for (const m of rd("index.html").matchAll(/\/finals\?topic=([^"#&]+)/g)) {
    const t = decodeURIComponent(m[1].replace(/\+/g, " "));
    assert.ok(options.includes(dec(t)), `homepage link topic missing: ${t}`);
  }
});

test("domain links resolve and never point at unlisted routes", () => {
  for (const d of ds) for (const l of d.links) {
    assert.match(l.href, /^\/(atlas\/[a-z0-9-]+|games\/[a-z0-9-]+\.html)$/);
    assert.ok(!/viva|fellowship/i.test(l.href));
    const f = l.href.startsWith("/atlas/") ? join(ROOT, l.href, "index.html") : join(ROOT, l.href);
    assert.ok(existsSync(f), `no file for ${l.href}`);
    assert.ok(l.label && l.label !== l.href.split("/").pop(), `no label for ${l.href}`);
  }
});

test("generated files hold no institutional names", () => {
  const leak = /\b(KKH|SingHealth|Duke-NUS|NUS|NUH|YLLSoM|NTU|LKC|Panopto|Elentra)\b/;
  assert.ok(!leak.test(rd("finals/domains.js")));
  assert.ok(!leak.test(selectHtml(ds)));
});
