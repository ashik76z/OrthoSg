// node --test tools/site/lessons.test.mjs : one reusable lesson per supported topic, and a tutor view from the same records.
// No clinical wording of its own: every clinical sentence comes from an approved viva card or guide.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { lessonOf, renderLesson, renderTutor, LIMITS } from "./lessons.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const rd = (p) => readFileSync(join(ROOT, p), "utf8");
const BANNER = "Educational simulation tool only. Not for clinical diagnosis or patient care. Do not enter identifiable patient data.";
const viva = JSON.parse(rd("viva/cards.js").split("window.VIVA = ")[1].trim().replace(/;$/, ""));
const reg = JSON.parse(rd("content/site/registry.json"));
const ids = readdirSync(join(ROOT, "lesson"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
const text = (h) => h.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ");
const unesc = (s) => s.replace(/\s+/g, " ").trim();

test("the elbow lesson is complete and the same system covers every supported topic", () => {
  assert.ok(ids.includes("supracondylar"));
  const el = rd("lesson/supracondylar/index.html");
  for (const k of ["1 Measure", "2 Viva", "3 Source", "4 Review"]) assert.ok(el.includes(`<p class="ls-k">${k}</p>`), k);
  for (const t of reg.topics) {
    const card = viva.cards.find((c) => c.slug === t.viva_card && c.approved);
    const supported = !!card && !!t.lab;
    assert.equal(ids.includes(t.id), supported, t.id);
  }
  assert.deepEqual(ids, ["scoliosis", "supracondylar"]);
});

test("missing steps are omitted, never filled in", () => {
  const sc = rd("lesson/scoliosis/index.html");           // scoliosis has a lab and a viva; no lesson has a film step
  assert.doesNotMatch(sc, /class="ls-k">\d Film/);
  assert.match(sc, /class="ls-k">1 Measure/);
  // an unapproved card gives no lesson at all
  assert.equal(lessonOf({ id: "x", title: "X", lab: "/lab/draw-the-line/", viva_card: "paediatric-elbow-fractures" }, { cards: viva.cards.map((c) => ({ ...c, approved: false })) }), null);
  // a topic with a viva but no drill gives no lesson either
  assert.equal(lessonOf({ id: "x", title: "X", viva_card: "paediatric-elbow-fractures" }, { cards: viva.cards }), null);
});

test("every page carries the banner, the shared shell and links that resolve", () => {
  for (const id of ids) for (const f of [`lesson/${id}/index.html`, `lesson/${id}/tutor/index.html`]) {
    const h = rd(f);
    assert.ok(h.includes(BANNER), f);
    assert.equal((h.match(/<header class="osg-shell">/g) ?? []).length, 1, f);
    for (const [, href] of h.match(/<main[\s\S]*?<\/main>/)[0].matchAll(/href="(\/[^"#?]*)/g)) {
      const p = href.replace(/\/$/, ""); const ok = existsSync(join(ROOT, p)) || existsSync(join(ROOT, p, "index.html")) || existsSync(join(ROOT, p + ".html"));
      assert.ok(ok, `${f}: ${href}`);
    }
  }
});

test("simulations are labelled beside the exercise and never called a child's film", () => {
  for (const id of ids) {
    const h = rd(`lesson/${id}/index.html`);
    const m = h.match(/<p class="ls-k">\d Measure<\/p>[\s\S]*?<p class="ls-note">([^<]+)<\/p>/);
    if (m) assert.match(m[1], /^Simulated film made from real adult bone shapes, not a child's radiograph\./, id);
    assert.doesNotMatch(text(h), /authentic|real child('s)? (film|radiograph)/i, id);
  }
});

test("the learner page holds no answers; the tutor page copies the approved card word for word", () => {
  for (const id of ids) {
    const t = reg.topics.find((x) => x.id === id), card = viva.cards.find((c) => c.slug === t.viva_card);
    const learner = text(rd(`lesson/${id}/index.html`)), tutor = text(rd(`lesson/${id}/tutor/index.html`));
    assert.ok(!learner.includes(unesc(card.safety_trap)), `${id}: safety trap on learner page`);
    for (const p of Object.values(card.guide?.prompts ?? {})) assert.ok(!learner.includes(unesc(p.pass)), `${id}: answer on learner page`);
    for (const r of card.references ?? []) if (r.support) assert.ok(!learner.includes(unesc(r.support)), `${id}: evidence notes on learner page`);
    assert.ok(tutor.includes(unesc(card.exam_angle)), `${id}: objective`);
    assert.ok(tutor.includes(unesc(card.stem)), `${id}: case`);
    card.questions.slice(0, 3).forEach((q) => assert.ok(tutor.includes(unesc(q.prompt)), `${id}: prompt`));
    // answers appear only inside folded details, and only from an approved guide
    const h = rd(`lesson/${id}/tutor/index.html`);
    const shown = [...h.matchAll(/<b>Pass:<\/b> ([^<]+)/g)].map((m) => m[1]);
    if (!card.guide?.approved) assert.equal(shown.length, 0, id);
    for (const s of shown) assert.ok(Object.values(card.guide.prompts).some((p) => p.pass.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;") === s || p.pass === s), id);
    assert.doesNotMatch(h.replace(/<details class="ls-ans">[\s\S]*?<\/details>/g, ""), /<b>Pass:<\/b>/, `${id}: an answer outside a fold`);
    assert.ok(tutor.includes(`https://www.orthosg.org/lesson/${id}/`), `${id}: stable learner link`);
    assert.ok(learner.includes(LIMITS) && tutor.includes(LIMITS), id);
  }
});

test("the source step names the study year, never 'recent', and a paper without a summary says so", () => {
  for (const id of ids) {
    const h = rd(`lesson/${id}/index.html`), m = h.match(/<p class="ls-k">\d Source<\/p>\s*<h2><a href="([^"]+)">([^<]+)<\/a><\/h2>\s*<p class="ls-note">([^<]+)/);
    if (!m) continue;
    assert.doesNotMatch(m[2], /\brecent\b/i, id);
    const src = reg.topics.find((t) => t.id === id).source;
    if (src) { assert.equal(m[1], `https://pubmed.ncbi.nlm.nih.gov/${src.pmid}/`, id); assert.match(m[2], /\b(19|20)\d\d\b/, id); assert.match(m[3], /^Citation only/, id); }
  }
  assert.equal(reg.lesson.steps.find((s) => s.kind === "Source").href, reg.topics.find((t) => t.id === "supracondylar").source.href, "the route and the lesson name the same paper");
  assert.doesNotMatch(JSON.stringify(reg.lesson), /recent/i);
});

test("renders the same way from the same records, so the tutor view and print copy never drift from the lesson", () => {
  const L = lessonOf(reg.topics.find((t) => t.id === "supracondylar"), { cards: viva.cards });
  assert.equal(renderLesson(L, "https://www.orthosg.org"), renderLesson(L, "https://www.orthosg.org"));
  assert.match(renderTutor(L, "https://www.orthosg.org"), /data-print hidden/);
});

test("progress stays in this tab: sessionStorage only, Repeat clears it, print opens folded answers", () => {
  const js = rd("lesson/lesson.js");
  assert.doesNotMatch(js, /localStorage|fetch\(|XMLHttpRequest|sendBeacon/);
  assert.match(js, /sessionStorage\.removeItem\(KEY\)/);
  assert.match(js, /beforeprint[\s\S]*d\.open = true/);
  // run it against a tiny fake page: marking a step moves the next action on
  const store = new Map(), els = {};
  const mk = (attrs = {}) => ({ ...attrs, hidden: true, textContent: "", style: {}, classList: { toggle() {} }, _l: {}, setAttribute(k, v) { this[k] = String(v); }, getAttribute(k) { return this[k]; },
    addEventListener(t, f) { this._l[t] = f; }, querySelector(s) { return this._q?.[s] ?? null; }, querySelectorAll() { return this._all ?? []; }, focus() {} });
  const steps = [0, 1].map((i) => { const li = mk(); const a = mk({ href: `/s${i}` }); const k = mk(); k.textContent = `${i + 1} Step${i}`; const b = mk(); li._q = { ".ls-done": b, "h2 a": a, ".ls-k": k }; return li; });
  const list = mk({ dataset: { ls: "t" } }); list._all = steps;
  els["[data-ls]"] = list; els["[data-ls-next]"] = mk(); els["[data-ls-progress]"] = mk(); els["[data-ls-bar]"] = mk(); els["[data-ls-reset]"] = mk();
  const doc = { querySelector: (s) => els[s] ?? null, querySelectorAll: () => [] };
  vm.runInNewContext(js, { document: doc, sessionStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) }, addEventListener() {}, window: {} });
  assert.equal(els["[data-ls-next]"].href, "/s0");
  steps[0]._q[".ls-done"]._l.click();
  assert.equal(els["[data-ls-next]"].href, "/s1");
  assert.match(els["[data-ls-progress]"].textContent, /^1 of 2 steps done/);
  els["[data-ls-reset]"]._l.click();
  assert.equal(store.size, 0); assert.equal(els["[data-ls-next]"].href, "/s0");
});

test("search finds every lesson and its tutor view", () => {
  const data = JSON.parse(rd("site-data.js").split("window.OSG = ")[1].trim().replace(/;$/, ""));
  assert.deepEqual(data.lessons.map((l) => l.id).sort(), ids);
  for (const l of data.lessons) assert.ok(existsSync(join(ROOT, l.href, "index.html")) && existsSync(join(ROOT, l.tutor, "index.html")), l.id);
  const s = rd("search.js");
  assert.match(s, /OSG\.lessons \|\| \[\]\)\.forEach/);
  assert.match(s, /const ORDER = \[[^\]]*'Lessons'/, "a group missing from ORDER is never shown");
});
