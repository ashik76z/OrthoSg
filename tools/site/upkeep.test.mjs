// node --test tools/site/upkeep.test.mjs : visit counts on every public page, and the paused digest labelled as an archive
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const rd = (p) => readFileSync(join(ROOT, p), "utf8");
const pages = readdirSync(ROOT, { recursive: true }).map(String).filter((f) => f.endsWith(".html") && !/^(node_modules|tools|\.)/.test(f));

test("every page counts visits once", () => {
  assert.ok(pages.length > 25);
  for (const f of pages) assert.equal(rd(f).split("/_vercel/insights/script.js").length, 2, f);
});
test("pages whose address can carry settings strip them before anything is sent", () => {
  for (const f of pages.filter((p) => /^(calc|viva|lab|games)\//.test(p))) {
    const h = rd(f), a = h.indexOf("/visits.js");
    assert.ok(a > 0 && a < h.indexOf("/_vercel/insights/script.js"), f);
  }
  const window = {};
  new Function("window", rd("visits.js"))(window);
  const [name, strip] = window.vaq[0];
  assert.equal(name, "beforeSend");
  for (const u of ["https://www.orthosg.org/tools#kocher?x=1", "https://www.orthosg.org/lab/weak-spots/?w=viva%3Aclubfoot"])
    assert.equal(strip({ type: "pageview", url: u }).url, u.split(/[?#]/)[0]);
});
test("while the digest is paused, no page calls it new or latest", () => {
  if (JSON.parse(rd("content/literature/config.json")).publish_mode !== "paused") return;
  assert.ok(!/Latest digest|New in the literature/.test(rd("index.html")));
  for (const f of pages.filter((p) => p.startsWith("literature/"))) assert.match(rd(f), /The monthly digest is paused/, f);
});
