// node --test tools/site/safeguards.test.mjs : mandatory safeguards from the owner brief of 26 Dec 2026.
// The safety banner on every view (screen, print, offline, error); identifier blocks before anything leaves the page;
// nothing clinical stored or sent. Synthetic inputs only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { scan, check } from "../../research/js/engine/guard.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BANNER = "Educational simulation tool only. Not for clinical diagnosis or patient care. Do not enter identifiable patient data.";
const rd = (p) => readFileSync(join(ROOT, p), "utf8");
const ignored = rd(".vercelignore").split(/\s+/).filter(Boolean).map((x) => x.replace(/\/$/, ""));
const served = (re) => { const out = []; const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f), rel = relative(ROOT, p);
  if (ignored.includes(rel.split("/")[0]) || rel.startsWith(".git") || rel.includes("/three/") || rel.includes("/vendor/")) continue;
  if (statSync(p).isDirectory()) walk(p); else if (re.test(f)) out.push(rel); } }; walk(ROOT); return out; };

// The fellowship page is programme information, not a teaching tool: it carries its own notice instead (owner's decision, 30 Dec 2026).
const OWN_NOTICE = { "fellowship/index.html": "Programme information for prospective Clinical Fellows, not an offer of a place. Do not include patient details in your enquiry." };

test("every served page carries the exact safety banner in its own markup, outside noscript and hidden blocks; Fellowship carries its own notice", () => {
  const pages = served(/\.html$/);
  assert.ok(pages.length >= 17);
  for (const p of pages) {
    const h = rd(p).replace(/<noscript>[\s\S]*?<\/noscript>/g, "").replace(/<template[\s\S]*?<\/template>/g, "");
    const m = h.match(new RegExp(`<([a-z]+)[^>]*>\\s*${(OWN_NOTICE[p] ?? BANNER).replace(/\./g, "\\.")}\\s*</\\1>`));
    assert.ok(m, `${p}: banner missing`);
    assert.doesNotMatch(m[0], /\shidden\b|display:\s*none|aria-hidden="true"/, `${p}: banner hidden`);
  }
});

test("no print style hides the banner", () => {
  const sheets = [...served(/\.css$/).map((p) => [p, rd(p)]), ...served(/\.html$/).map((p) => [p, (rd(p).match(/<style[^>]*>[\s\S]*?<\/style>/g) ?? []).join("\n")])];
  for (const [p, css] of sheets) for (const block of css.matchAll(/@media print\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g)) for (const rule of block[1].matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!/display\s*:\s*none|visibility\s*:\s*hidden/.test(rule[2])) continue;
    for (const sel of rule[1].split(",").map((s) => s.trim())) {
      assert.ok(!/(^|\s|>)(\.osg-banner|\.osg-shell|header|body\s*>\s*\*)$/.test(sel), `${p}: print rule "${sel}" hides the banner`);
    }
  }
});

test("offline and error views carry the banner", () => {
  assert.ok(rd("sw.js").includes(BANNER), "offline page in sw.js");
  assert.ok(rd("tools/pwa/build.mjs").includes(BANNER), "offline page template");
  assert.ok(rd("404.html").includes(BANNER), "404");
});

// The brief's minimum list. guard.js is the single implementation: the browser runs it before any copy or export,
// and this test runs the same file under Node, which is where a server would run it. There is no server or AI call today.
test("identifier guard blocks the brief's identifiers, case-insensitively, before anything leaves the page", () => {
  const POS = {
    NRIC: ["S1234567D", "s1234567d", "t1234567j", "G1234567X", "m1234567k", "F 1234567 N", "patient s1234567a seen"],
    MRN: ["MRN 12345678", "mrn: 1234567", "Case no. 2026-12345", "case number 991234", "Patient ID 448812"],
    DOB: ["DOB 03/04/2019", "d.o.b. 3 Apr 2019", "date of birth: 2019-04-03", "born on 3 April 2019"],
    PHONE: ["9123 4567", "+65 8123 4567", "6123-4567"],
    EMAIL: ["parent.name@example.com", "a.b@mail.sg"],
    NAME: ["Patient: Tan Ah Kow", "pt name - Siti Aminah", "Mother: Lim Mei Ling", "Mdm Wong"],
  };
  for (const [type, list] of Object.entries(POS)) for (const s of list) {
    const hits = scan(`Fictional teaching note. ${s}.`);
    assert.ok(hits.some((h) => h.type === type || (type === "MRN" && h.type === "LONGNUM")), `${type} not caught: ${s}`);
    assert.equal(check({ field: s }).ok, false, s);
  }
  // reports categories only: the matched value never comes back
  assert.doesNotMatch(JSON.stringify(scan("S1234567D tan@example.com")), /1234567|tan@/);
  // the brief's own pattern /[STFGM]\d{7}[A-Z]/i is fully covered
  for (const L of "STFGMstfgm") assert.ok(scan(`${L}7654321Q`).some((h) => h.type === "NRIC"), L);
  for (const ok of ["A 6-year-old with a supracondylar fracture.", "Children under 15 with DDH.", "Gartland type III, 40 children."]) assert.equal(check({ f: ok }).ok, true, ok);
});

test("nothing clinical is sent anywhere: served scripts make no requests beyond this site's own model files", () => {
  for (const p of served(/\.(js|html)$/)) {
    const src = rd(p);
    assert.doesNotMatch(src, /XMLHttpRequest|sendBeacon|new WebSocket|new EventSource|navigator\.share\(\{[^}]*text:\s*(?:ta|input|field)/, p);
    for (const m of src.matchAll(/\bfetch\([^)]*\)/g)) assert.doesNotMatch(m[0], /https?:|\/\/|\bbody\b|method/i, `${p}: ${m[0]}`);
    assert.doesNotMatch(src, /\b(?:BASE|ASSET|base)\s*=\s*['"`]https?:/, `${p}: model files must come from this site`);
  }
});
