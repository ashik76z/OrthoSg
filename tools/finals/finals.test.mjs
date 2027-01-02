// node --test tools/finals/finals.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { load, DOMAINS, PLACEHOLDER, TIERS, dec, selectHtml } from "./build.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const rd = (p) => readFileSync(join(ROOT, p), "utf8");
const ds = load();
const page = rd("finals/index.html");
const options = [...page.match(/<select id="topic">[\s\S]*?<\/select>/)[0].matchAll(/<option(?: value="([^"]+)"[^>]*)?>([^<]+)<\/option>/g)].map((m) => dec(m[1] ?? m[2]));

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
    assert.match(l.href, /^\/[a-z0-9/-]+\.html$/);
    assert.ok(!/viva|fellowship/i.test(l.href));
    const f = join(ROOT, l.href);
    assert.ok(existsSync(f), `no file for ${l.href}`);
    assert.ok(l.label && l.label !== l.href.split("/").pop(), `no label for ${l.href}`);
  }
});

test("generated files hold no institutional names", () => {
  const leak = /\b(KKH|SingHealth|Duke-NUS|NUS|NUH|YLLSoM|NTU|LKC|Panopto|Elentra)\b/;
  assert.ok(!leak.test(rd("finals/domains.js")));
  assert.ok(!leak.test(selectHtml(ds)));
});

test("every topic keeps its priority tier from the original list, highest priority first in each domain", () => {
  const src = JSON.parse(rd("content/finals/domains.json"));
  const counts = Object.fromEntries(TIERS.map((t) => [t, 0]));
  for (const d of ds) {
    const ranks = d.topics.map((t) => TIERS.indexOf(d.tiers[t]));
    assert.ok(ranks.every((r) => r >= 0), d.id);
    assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b), `${d.id} is not ordered by tier`);
    for (const t of d.topics) counts[d.tiers[t]]++;
  }
  assert.deepEqual(counts, { "must know, must see": 85, "must know, good to see": 46, "good to know": 32 });
  assert.equal(Object.keys(src.tiers).length, 163);
});

test("the dropdown keeps exact topic text as the value and shows the tier in the label", () => {
  const html = selectHtml(ds);
  assert.match(html, /<option value="Perthes disease" data-tier="must know, good to see">Perthes disease · must know<\/option>/);
  const js = rd("finals/finals.js");
  assert.match(js, /const DUE = \[1, 3, 10\]/);
  assert.match(js, /keepBox && keepBox\.checked/, "progress is stored only after opting in");
});

test("can't-miss topics are real topics, flagged in the dropdown and suggested first", () => {
  const src = JSON.parse(rd("content/finals/domains.json"));
  const all = new Set(ds.flatMap((d) => d.topics));
  assert.equal(src.cant_miss.length, 19);
  for (const t of src.cant_miss) assert.ok(all.has(t), t);
  assert.match(selectHtml(ds), /compartment syndrome · must see · can’t miss<\/option>/);
  assert.match(rd("finals/finals.js"), /can’t-miss topic not yet practised/);
});

test("on a narrow screen every practice format stays in view, none hidden in a sideways strip", () => {
  const css = rd("finals/finals.css"), narrow = css.match(/@media\(max-width:900px\)\{([\s\S]*?)\n\}/)[1];
  assert.match(narrow, /\.js \.formats\{display:grid/);
  assert.doesNotMatch(css, /overflow-x:auto/);
  assert.equal((page.match(/role="tab"/g) ?? []).length, 11);
});

test("all 11 copy-ready prompts remain task-led, concise and independently privacy-safe", () => {
  const prompts = [...page.matchAll(/<p class="prompt">([\s\S]*?)<\/p>/g)].map(m => m[1]);
  assert.equal(prompts.length, 11);
  for (const p of prompts) {
    assert.equal((p.match(/data-v="topic"/g) ?? []).length, 1);
    assert.doesNotMatch(p, /\b(?:act as|you are|play a fictional|as if you were)\b/i);
    assert.match(p, /fictional cases only; never request real patient details or images/);
    assert.match(p, /stop and request synthetic material/);
    assert.match(p, /Education only, not clinical advice/);
    assert.match(p, /State uncertainty; never invent references; give checkable sources/);
  }
  for (const p of prompts.slice(0, 9)) {
    assert.match(p, /not yet, shaky or secure with one reason from my answers; no answers, no rating/);
  }
  assert.match(prompts[1], /wait for my letter and confidence \(1–3\) before revealing/);
  assert.match(prompts[2], /Do not assess hands-on technique from text\. Do not give a pass mark or official grade/);
  assert.match(prompts[3], /disclose findings only when asked/);
  assert.match(prompts[4], /do not claim to be showing or interpreting an image/);
  assert.match(prompts[9], /Do not rate my understanding/);
  assert.match(prompts[10], /non-identifying carry-over summary/);
});

test("public school guide is a single collapsed source list, with exact verified public links and no school-specific exam claim", () => {
  const guides = page.match(/<details id="school-guide" class="school-guide">[\s\S]*?<\/details>/g);
  assert.equal(guides?.length, 1);
  const guide = guides[0];
  assert.doesNotMatch(guide, /<details[^>]*\bopen\b|<(?:script|iframe|img|form|input)\b|<a[^>]*href="\//i);
  assert.deepEqual([...guide.matchAll(/<strong>([^<]+)<\/strong>/g)].map(m=>m[1]), [
    "Yong Loo Lin School of Medicine (YLL)", "Lee Kong Chian School of Medicine (LKCMedicine)", "Duke-NUS Medical School"
  ]);
  assert.deepEqual([...guide.matchAll(/href="([^"]+)"/g)].map(m=>m[1]), [
    "https://www.nus.edu.sg/nusbulletin/ay202627/programmes/yong-loo-lin-school-of-medicine-including-nursing/undergraduate-education/",
    "https://medicine.nus.edu.sg/os/undergraduate/year3.html",
    "https://medicine.nus.edu.sg/os/undergraduate/year5.html",
    "https://www.ntu.edu.sg/medicine/education/bachelor-of-medicine-and-bachelor-of-surgery-(mbbs)/educational-quality-assurance",
    "https://www.ntu.edu.sg/medicine/news-events/news/detail/the-new-ntu-mbbs-nurturing-future-ready-doctors-with-a-heart-for-patients",
    "https://www.duke-nus.edu.sg/education/our-programmes/md-programme",
    "https://www.duke-nus.edu.sg/education/our-programmes/md-programme/course-description/advanced-clinical-rotations"
  ]);
  assert.match(guide, /up to 2027.*graduating from 2028/);
  assert.match(guide, /Years 4 and 5.*Imperial–NTU MBBS.*2029/);
  assert.match(guide, /four-year graduate-entry MD.*final-year advanced clinical rotations.*musculoskeletal/);
  assert.match(guide, /independent, not affiliated with or endorsed by any school/);
  assert.match(guide, /not an official syllabus or assessment specification/);
  assert.doesNotMatch(page.replace(guide, ""), /Duke-NUS|\bYLL\b|LKCMedicine|\bNTU\b|https?:\/\/(?:[^/"]*\.)?(?:nus|ntu|duke-nus)\.edu\.sg/i);
});

test("existing prompt formats rehearse practical communication, perioperative reasoning and rehabilitation without clinical claims", () => {
  const p = id => page.match(new RegExp('id="p-' + id + '"[\\s\\S]*?<p class="prompt">([\\s\\S]*?)</p>'))[1];
  const history = p("history"), oncall = p("oncall"), teach = p("teach");
  assert.match(history, /simulated consent and shared decision explanation: options, benefits, risks, uncertainties/);
  assert.match(history, /Check clarity and understanding/);
  assert.match(oncall, /fictional preoperative assessment or postoperative review/);
  assert.match(oncall, /what needs senior review, how I would escalate safely/);
  assert.match(oncall, /SBAR \(situation, background, assessment, recommendation\) handover/);
  assert.match(teach, /rehabilitation goals, functional recovery and team roles in a fictional case/);
  for(const text of [history,oncall,teach]) {
    assert.match(text,/fictional cases only; never request real patient details or images/);
    assert.match(text,/Education only, not clinical advice/);
    assert.match(text,/no answers, no rating/);
  }
});

test("priority labels are editorial study aids; all topic values and 19 flags remain intact", () => {
  assert.equal(options.length - 1, 163);
  assert.match(page, /OrthoSG editorial priorities, not school requirements/);
  assert.match(page, /Must see:<\/strong> seek supervised exposure if available/);
  assert.match(page, /must know:<\/strong> core revision/);
  assert.match(page, /good to know:<\/strong> wider study/);
  assert.match(page, /The 19 can&rsquo;t-miss topics flag safety-focused revision, not a complete list of clinical red flags/);
  const js = rd("finals/finals.js");
  assert.match(js, /OrthoSG study priority:/);
  assert.match(js, /Editorial can’t-miss flag for safety-focused revision/);
  assert.match(js, /OrthoSG can’t-miss topic not yet practised/);
});
