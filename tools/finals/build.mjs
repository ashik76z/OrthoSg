#!/usr/bin/env node
// /finals topic domains. Reads content/finals/domains.json and writes:
//   finals/index.html  the <select id="topic"> block, one <optgroup> per domain
//   finals/domains.js  window.FINALS_DOMAINS, used to show Atlas and Arcade links for the chosen topic's domain
// node tools/finals/build.mjs           write
// node tools/finals/build.mjs --check   fail if the committed files differ (CI)
// Free, no dependencies, no network.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

export const DOMAINS = [
  "Intro to the MSK system", "Paediatric orthopaedics", "Hand and nerve examination", "Polytrauma and fractures",
  "Knee", "MSK oncology", "Foot and ankle", "Hip", "Osteoarticular infection", "Lumbar spine", "Cervical spine",
  "Spine trauma and infection", "Shoulder and elbow",
];
export const TIERS = ["must know, must see", "must know, good to see", "good to know"];
export const TIER_SHORT = { "must know, must see": "must see", "must know, good to see": "must know", "good to know": "good to know" };
export const PLACEHOLDER = "a topic I will name in my first reply";
// v4.3 strip list: institutions, course phases, teaching platforms, shared drives
export const LEAK = /\b(KKH|SingHealth|Duke-NUS|NUS|NUH|YLLSoM|NTU|LKC|Phase III|Front-Loading|Panopto|Elentra|M drive)\b/;

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const rd = (p) => readFileSync(join(ROOT, p), "utf8");
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', rsquo: "’", lsquo: "‘", ndash: "–", mdash: "—", nbsp: " " };
export const dec = (s) => s.replace(/&(#\d+|\w+);/g, (m, k) => (k[0] === "#" ? String.fromCodePoint(+k.slice(1)) : ENT[k] ?? m));
export const enc = (s) => String(s).replace(/[&<>"’]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "’": "&rsquo;" }[c]));

export function load(root = ROOT) {
  const read = (p) => readFileSync(join(root, p), "utf8");
  const src = JSON.parse(read("content/finals/domains.json"));
  const errs = [];
  const ds = src.domains;
  if (!Array.isArray(ds) || ds.length !== DOMAINS.length) errs.push(`expected ${DOMAINS.length} domains`);
  const seen = new Map(), ids = new Set();
  (ds ?? []).forEach((d, i) => {
    if (d.title !== DOMAINS[i]) errs.push(`domain ${i + 1} must be "${DOMAINS[i]}", found "${d.title}"`);
    if (!/^[a-z][a-z-]*$/.test(d.id ?? "") || ids.has(d.id)) errs.push(`domain ${i + 1}: bad or repeated id "${d.id}"`);
    ids.add(d.id);
    if (!Array.isArray(d.topics) || !d.topics.length) errs.push(`${d.id}: no topics`);
    for (const t of d.topics ?? []) {
      if (typeof t !== "string" || !t.trim() || t !== t.trim() || /[<>]/.test(t)) errs.push(`${d.id}: bad topic "${t}"`);
      if (t === PLACEHOLDER) errs.push(`${d.id}: the placeholder is not a topic`);
      if (seen.has(t)) errs.push(`topic "${t}" is in both ${seen.get(t)} and ${d.id}`);
      seen.set(t, d.id);
    }
    for (const s of d.atlas ?? []) if (!existsSync(join(root, "atlas", s, "index.html"))) errs.push(`${d.id}: no Atlas page "${s}"`);
    for (const s of d.games ?? []) if (!existsSync(join(root, "games", `${s}.html`))) errs.push(`${d.id}: no game "${s}"`);
    const leak = JSON.stringify(d).match(LEAK);
    if (leak) errs.push(`${d.id}: contains "${leak[0]}"`);
    if (/fellowship|\/viva/i.test(JSON.stringify(d))) errs.push(`${d.id}: must not point to an unlisted route`);
  });
  const tiers = src.tiers ?? {};
  for (const t of seen.keys()) if (!TIERS.includes(tiers[t])) errs.push(`topic "${t}" needs a tier: ${TIERS.join(" | ")}`);
  for (const t of Object.keys(tiers)) if (!seen.has(t)) errs.push(`tier given for unknown topic "${t}"`);
  const cant = src.cant_miss ?? [];
  for (const t of cant) if (!seen.has(t)) errs.push(`cant_miss names unknown topic "${t}"`);
  if (new Set(cant).size !== cant.length) errs.push("cant_miss lists a topic twice");
  if (errs.length) throw new Error(errs.join("\n"));
  const atlasTitle = (s) => dec((read(`atlas/${s}/index.html`).match(/<title>([^<]+?)\s*·\s*OrthoSG Atlas<\/title>/) ?? [, s])[1]);
  const gsrc = (read("games/index.html").match(/const GAMES=\[([\s\S]*?)\];/) ?? [, ""])[1];
  const gameName = (s) => (gsrc.match(new RegExp(`s:"${s}"[^}]*?\\bn:"([^"]*)"`)) ?? [, s])[1];
  return ds.map((d) => ({
    id: d.id, title: d.title,
    // within a domain, higher-priority topics first; the order inside a tier is kept
    topics: TIERS.flatMap((tier) => d.topics.filter((t) => tiers[t] === tier)),
    tiers: Object.fromEntries(d.topics.map((t) => [t, tiers[t]])),
    cant_miss: d.topics.filter((t) => cant.includes(t)),
    links: [
      ...(d.atlas ?? []).map((s) => ({ kind: "Atlas", label: atlasTitle(s), href: `/atlas/${s}` })),
      ...(d.games ?? []).map((s) => ({ kind: "Practice lab", label: gameName(s), href: `/games/${s}.html` })),
    ],
  }));
}

export const selectHtml = (ds) =>
  `<select id="topic"><option>${enc(PLACEHOLDER)}</option>` +
  ds.map((d) => `<optgroup label="${enc(d.title)}">${d.topics.map((t) => `<option value="${enc(t)}" data-tier="${enc(d.tiers[t])}">${enc(t)} · ${enc(TIER_SHORT[d.tiers[t]])}${d.cant_miss.includes(t) ? " · can’t miss" : ""}</option>`).join("")}</optgroup>`).join("") +
  `</select>`;

export const dataJs = (ds) =>
  `// Generated by tools/finals/build.mjs from content/finals/domains.json. Do not edit by hand.\n` +
  `window.FINALS_DOMAINS = ${JSON.stringify(ds.map((d) => ({ id: d.id, title: d.title, topics: d.topics, tiers: d.tiers, cant_miss: d.cant_miss, links: d.links })))};\n`;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const CHECK = process.argv.includes("--check");
  let ds;
  try { ds = load(); } catch (e) { console.error(`finals build:\n${e.message}`); process.exit(1); }
  const page = rd("finals/index.html");
  if (!/<select id="topic">[\s\S]*?<\/select>/.test(page)) { console.error("finals build: <select id=\"topic\"> not found"); process.exit(1); }
  if ((page.match(/<script src="\/finals\/domains\.js" defer><\/script>/g) ?? []).length !== 1) { console.error("finals build: finals/index.html must load /finals/domains.js once"); process.exit(1); }
  const out = new Map([
    ["finals/index.html", page.replace(/<select id="topic">[\s\S]*?<\/select>/, selectHtml(ds))],
    ["finals/domains.js", dataJs(ds)],
  ]);
  const stale = [...out].filter(([p, s]) => !existsSync(join(ROOT, p)) || rd(p) !== s).map(([p]) => p);
  const n = ds.reduce((a, d) => a + d.topics.length, 0);
  if (CHECK) {
    if (stale.length) { console.error(`finals build: out of date: ${stale.join(", ")}. Run node tools/finals/build.mjs`); process.exit(1); }
    console.log(`check ok: finals | ${ds.length} domains, ${n} topics`);
  } else {
    for (const [p, s] of out) writeFileSync(join(ROOT, p), s);
    console.log(`built: ${[...out.keys()].join(", ")} | ${ds.length} domains, ${n} topics`);
  }
}
