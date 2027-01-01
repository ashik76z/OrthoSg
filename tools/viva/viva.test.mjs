// node --test tools/viva/viva.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadCards, validate, contentHash, isApproved, leaks, sgtWeek, mondayOf, pick, byWeek, CYCLE, REVIEW_DAYS, reviewDays } from "./lib.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const rd = (p) => readFileSync(join(ROOT, p), "utf8");
const { cards, problems } = loadCards(ROOT);
const clone = (c) => JSON.parse(JSON.stringify(c));
const DATE = (s) => Date.parse(s);

test("every card is valid and every week of the cycle has one", () => {
  assert.deepEqual(problems, []);
  for (let w = 1; w <= CYCLE; w++) assert.ok(cards.some((c) => c.week === w), `week ${w}`);
});

test("the week changes at Monday 08:00 Singapore time, not before", () => {
  const before = DATE("2026-12-21T07:59:59+08:00"), mon = DATE("2026-12-21T08:00:00+08:00"), next = DATE("2026-12-28T07:59:59+08:00");
  assert.equal(sgtWeek(mon), sgtWeek(before) + 1);
  assert.equal(sgtWeek(next), sgtWeek(mon));
  assert.equal(mondayOf(sgtWeek(DATE("2026-12-24T15:00:00+08:00"))).getTime(), mon);
});

test("13 consecutive weeks show weeks 1 to 13 once each", () => {
  const bw = byWeek(cards), start = sgtWeek(DATE("2026-12-21T08:00:00+08:00"));
  const seen = Array.from({ length: CYCLE }, (_, i) => pick(bw, start + i).week).sort((a, b) => a - b);
  assert.deepEqual(seen, Array.from({ length: CYCLE }, (_, i) => i + 1));
});

test("a week with several cards shows each in turn over later rounds", () => {
  const bw = byWeek(cards);
  for (const [week, list] of Object.entries(bw)) {
    const w0 = +week - 1; // a week number whose slot is this syllabus week, in round 0
    const shown = new Set(Array.from({ length: list.length }, (_, r) => pick(bw, w0 + r * CYCLE).card.slug));
    assert.equal(shown.size, list.length, `week ${week}`);
  }
});

test("the content hash ignores key order and the approval block, and changes with the wording", () => {
  const c = clone(cards[0]);
  const reordered = Object.fromEntries(Object.entries(c).reverse());
  assert.equal(contentHash(reordered), contentHash(c));
  const other = clone(c); other.approval = { status: "approved", statement: "x", content_hash: "y" };
  assert.equal(contentHash(other), contentHash(c));
  const edited = clone(c); edited.stem += " Edited.";
  assert.notEqual(contentHash(edited), contentHash(c));
});

test("approval gate: exact statement and a matching hash, nothing less", () => {
  const c = clone(cards[0]);
  c.approval = { status: "draft", statement: null, content_hash: null };
  assert.equal(isApproved(c), false);
  c.approval = { status: "approved", statement: "Approved for publication by Ashik, 4 Jan 2027", content_hash: contentHash(c) };
  assert.equal(isApproved(c), true);
  assert.deepEqual(validate(c), []);
  const changed = clone(c); changed.questions[0].prompt = "What would you do first, and why does it matter here?";
  assert.equal(isApproved(changed), false);
  assert.ok(validate(changed).some((m) => /content_hash does not match/.test(m)));
  const badWords = clone(c); badWords.approval.statement = "Approved by Ashik, 4 Jan 2027";
  assert.equal(isApproved(badWords), false);
  const draftWithStatement = clone(cards[0]); draftWithStatement.approval.status = "draft"; draftWithStatement.approval.statement = "Approved for publication by Ashik, 4 Jan 2027";
  assert.ok(validate(draftWithStatement).length > 0);
});

test("the strip list catches institutions, rooms, people, dates and times, and spares eponyms", () => {
  for (const s of ["Presented at KKH", "SingHealth teaching", "Meeting Room E2", "Dr Tan presents", "A/Prof Lim", "Consultant review",
    "Tuesday, 1 December 2026", "07:30 to 08:30", "7.30 am", "uploaded to Panopto", "on Microsoft Teams", "S1234567D"])
    assert.ok(leaks(s).length, s);
  for (const s of ["Herring lateral pillar", "Salter-Harris type II", "Ponseti casting", "Graf type IIa", "Dega osteotomy",
    "Langenskiöld stage", "GMFCS level IV", "a 1:30 ratio", "Rodda and Graham groups"])
    assert.deepEqual(leaks(s), [], s);
  const c = clone(cards[0]); c.stem = "Seen by Dr Lee at KKH on 3 Dec 2026.";
  assert.ok(validate(c).length >= 3);
});

test("the page is listed and indexable and keeps its week boundary: Monday 08:00 in Singapore", () => {
  const page = rd("viva/index.html");
  assert.doesNotMatch(page, /<meta name="robots" content="noindex">/);
  assert.ok(page.includes("Educational simulation tool only. Not for clinical diagnosis or patient care. Do not enter identifiable patient data."));
  for (const f of ["sitemap.xml", "site-data.js", "index.html"]) assert.match(rd(f), /\/viva\b/, f);
  assert.ok(rd("viva/viva.js").includes("function sgtWeek(){return Math.floor((Date.now()/864e5+3)/7)}"), "viva.js sgtWeek must match tools/viva/lib.mjs");
  assert.ok(rd("week.js").includes("Math.floor((Date.now() / 864e5 + 3) / 7)"), "week.js must name the same card as /viva");
  assert.equal(rd("viva/cards.js").includes("approval"), false, "the approval block is not published");
});

test("references map to real prompts, and PubMed links match their PMIDs", () => {
  const c = clone(cards.find((x) => x.references.some((r) => r.for)));
  assert.deepEqual(validate(c), []);
  const bad = clone(c); bad.references[bad.references.findIndex((r) => r.for)].for = ["q6"];
  assert.ok(validate(bad).some((m) => /for must list/.test(m)));
  const wrongUrl = clone(c); const r = wrongUrl.references.find((x) => x.pmid); r.url = "https://pubmed.ncbi.nlm.nih.gov/1/";
  assert.ok(validate(wrongUrl).some((m) => /must match the pmid/.test(m)));
  const extra = clone(c); extra.references[0].note = "x";
  assert.ok(validate(extra).some((m) => /unknown field/.test(m)));
  const kind = clone(c); kind.references[0].kind = "blog";
  assert.ok(validate(kind).some((m) => /kind must be/.test(m)));
});

test("every card now carries at least two checked references, and each supports a named prompt", () => {
  for (const c of cards) {
    assert.ok(c.references.length >= 2, c.slug);
    assert.ok(c.references.some((r) => (r.for ?? []).length), `${c.slug}: no reference tied to a prompt`);
  }
});

test("the weakest mark sets the review interval, and the page uses the same rule", () => {
  assert.equal(reviewDays([8, 8, 7, 6, 8]), 7);
  assert.equal(reviewDays([4, 8]), 2);
  assert.equal(reviewDays([null, 7]), 14);
  assert.equal(reviewDays([]), null);
  const js = rd("viva/viva.js");
  assert.ok(js.includes(`const REVIEW_DAYS = ${JSON.stringify(REVIEW_DAYS).replace(/"/g, "")};`), "viva.js REVIEW_DAYS must match lib.mjs");
  assert.match(js, /localStorage/); assert.match(js, /keep\.checked/, "marks are kept only after opting in");
});

test("a marking guide cites only the card's references and holds approval back until it is approved too", async () => {
  const { loadGuides, validateGuide } = await import("./lib.mjs");
  const { guides, problems: gp } = loadGuides(ROOT, cards);
  assert.deepEqual(gp, []);
  const g = guides["perthes-disease"]; const card = cards.find((c) => c.slug === "perthes-disease");
  assert.ok(g && Object.keys(g.prompts).length >= 2);
  const bad = clone(g); bad.prompts.q2.pmids = ["99999999"];
  assert.ok(validateGuide(bad, card).some((m) => /must be a reference on the card/.test(m)));
  const data = rd("viva/cards.js");
  assert.match(data, new RegExp(`"slug":"perthes-disease"[^]*?"guide":\\{"approved":${isApproved(g)}`));
  const unapproved = clone(g); unapproved.prompts.q2.pass += " Edited.";
  assert.equal(isApproved(unapproved), false, "editing an approved guide breaks its approval");
});

test("URL-based guides require a reference mapped to the exact question; drafts never enter browser data", async () => {
  const {loadGuides, validateGuide} = await import("./lib.mjs");
  const {guides} = loadGuides(ROOT, cards);
  const card = cards.find(c => c.references.some(r => (r.for || []).includes("q1")));
  const url = card.references.find(r => (r.for || []).includes("q1")).url;
  const draft = {slug: card.slug, approval:{status:"draft",statement:null,content_hash:null},prompts:{q1:{pass:"An appropriately structured initial answer.",higher:"A clearly justified higher-level answer.",sources:[url]}}};
  assert.deepEqual(validateGuide(draft,card), []);
  draft.prompts.q1.sources=["https://example.com/not-a-source"];
  assert.ok(validateGuide(draft,card).some(e => /every URL must be a reference/.test(e)));
  const generated = JSON.parse(rd("viva/cards.js").split("window.VIVA = ")[1].trim().replace(/;$/,""));
  const approved = cards.filter(c => isApproved(c) && (!guides[c.slug] || isApproved(guides[c.slug])));
  assert.deepEqual(generated.cards.map(c=>c.slug),approved.map(c=>c.slug));
  for (const c of cards.filter(c=>!approved.includes(c))) assert.ok(!generated.cards.some(g=>g.slug===c.slug));
});

test("numeric marks appear only where an approved guide exists; other prompts get a source-based reflection", () => {
  const js = rd("viva/viva.js");
  assert.match(js, /if \(!hasGuide\(TARGETS\[i\]\)\) return reflectRow/);
  assert.doesNotMatch(js, /A 7 or 8 answer uses points like these/);
  assert.match(js, /do not give a mark, a score or a prediction/);
  assert.doesNotMatch(rd("viva/index.html"), /counts as 4/, "the safety flag is separate from the official scale");
});

test("every approved topic is listed in the page before JavaScript runs, and common short names find it", () => {
  const data = JSON.parse(rd("viva/cards.js").split("window.VIVA = ")[1].trim().replace(/;$/, ""));
  const page = rd("viva/index.html");
  for (const c of data.cards) assert.ok(page.includes(`data-slug="${c.slug}"`), c.slug);
  const find = (q) => data.cards.filter((c) => c.aliases.some((a) => a.toLowerCase() === q)).map((c) => c.slug);
  for (const [q, slug] of [["ddh", "developmental-dysplasia-of-the-hip"], ["scfe", "slipped-capital-femoral-epiphysis"], ["sufe", "slipped-capital-femoral-epiphysis"], ["ctev", "clubfoot"], ["lld", "leg-length-discrepancy"], ["nai", "non-accidental-injury"], ["oi", "osteogenesis-imperfecta"], ["cp", "cerebral-palsy-assessment"], ["acl", "paediatric-acl-injury"], ["aars", "torticollis"]])
    assert.ok(find(q).includes(slug), q);
});

test("the evidence stays closed until the learner says how sure they are, one prompt at a time", () => {
  const js = rd("viva/viva.js");
  assert.match(js, /open\.hidden = true;\n[^]*open\.append\(check\(t\), markRow\(i, label\(i\)\)\);/, "evidence, guide and marks start closed");
  assert.match(js, /if \(sure\[i\]\) return;/, "the first choice stands");
  assert.match(js, /box\.hidden = i > 0;/); assert.match(js, /if \(!last\) steps\[i \+ 1\]\.hidden = false;/);
  assert.equal(js.match(/\bcheck\(t\)/g).length, 1, "nothing else opens a prompt's evidence");
  assert.match(rd("viva/index.html"), /<div class="v-dist" id="v-dist-box" hidden>/);
});

test("the exam angle and the common unsafe answer wait for all six answers", () => {
  const page = rd("viva/index.html"), js = rd("viva/viva.js");
  assert.match(page, /<details class="v-drawer" id="v-evidence" hidden>/);
  assert.match(page, /<div id="v-end" hidden>[^]*id="v-angle"[^]*id="v-trap"[^]*?<\/div>/);
  assert.match(js, /if \(last\) \{ \$\("v-wait"\)\.hidden = true; \$\("v-end"\)\.hidden = false; \}/);
});

test("how sure the learner was is never stored, and reviews are dated in Singapore", () => {
  const js = rd("viva/viva.js");
  const stored = js.match(/kept\[card\.slug\] = \{([^}]*)\}/)[1];
  assert.deepEqual([...stored.matchAll(/(?:^|, )\s*(\w+): /g)].map((m) => m[1]), ["on", "marks", "reflect", "unsafe", "due"]);
  assert.doesNotMatch(stored, /sure/);
  assert.doesNotMatch(js, /new Date\(\)\.toISOString/, "a UTC day is the day before until 08:00 in Singapore");
  const sgtDay = new Function(`return ${js.match(/const sgtDay = (.*);\n/)[1]}`)();
  assert.equal(sgtDay(DATE("2026-12-29T00:01:00+08:00")), "2026-12-29"); assert.equal(sgtDay(DATE("2026-12-29T23:59:00+08:00")), "2026-12-29");
});

test("the learner chooses the assistant: the same three addresses as /finals, and nothing is sent from the page", () => {
  const at = (p) => [...rd(p).matchAll(/<a href="(https:\/\/(?:chatgpt\.com|claude\.ai|gemini\.google\.com)\/[^"]*)" target="_blank" rel="noopener noreferrer">(\w+)<\/a>/g)].map((m) => `${m[2]} ${m[1]}`).sort();
  assert.equal(at("viva/index.html").length, 3); assert.deepEqual(at("viva/index.html"), at("finals/index.html"));
  assert.doesNotMatch(rd("viva/viva.js"), /\bfetch\(|XMLHttpRequest|sendBeacon/);
});

test("the learner always sees which of the six questions they are on, and one press leads to the next", () => {
  const js = rd("viva/viva.js");
  assert.match(js, /`Question \$\{i \+ 1\} of \$\{TARGETS\.length\} · /);
  assert.match(rd("viva/index.html"), /id="v-dist-box" hidden><span class="v-label">Question 6 of 6 · For distinction</);
  assert.match(js, /"Go to your review" : "Next question"/);
  assert.match(js, /behavior: reduced\.matches \? "auto" : "smooth"/, "no scrolling movement when reduced motion is on");
  assert.equal(js.match(/\bgoTo\(/g).length, 2, "the page moves only when Next question or Start is pressed");
});

test("Start brings up the question now open, and the elbow lesson's card goes on to the lesson's next step", () => {
  const js = rd("viva/viva.js");
  assert.match(js, /const fresh = left === total \* 1000;/, "Resume leaves the page where it is");
  assert.match(js, /if \(fresh && now >= 0\) goTo\(now \? steps\[now\] : document\.querySelector\("\.v-stem"\)\);/, "question 1 comes up with its case, so the case is never skipped");
  assert.match(rd("viva/index.html"), /<a class="osg-continue" href="\/tools" id="v-onward">/, "every other card keeps its own way on");
  assert.match(js, /lesson && !lesson\.hidden && lesson\.querySelector\("li\.next a"\)/, "the lesson's own list names the next step");
});

test("copied FRCS prompts are task-led and preserve every reviewed question, safety trap and approved guide", () => {
  const js = rd("viva/viva.js");
  const data = JSON.parse(rd("viva/cards.js").split("window.VIVA = ")[1].trim().replace(/;$/, ""));
  const SCALE = new Function("return " + js.match(/const SCALE = (\[[\s\S]*?\]);/)[1])();
  const TARGETS = ["q1", "q2", "q3", "q4", "q5", "distinction"];
  const TARGET = t => t === "distinction" ? "distinction" : `Q${t.slice(1)}`;
  const compose = new Function("card", "SCALE", "TARGETS", "TARGET", "guided", "hasGuide", "return " + js.match(/const prompt = \(\) => (\[[\s\S]*?\]\.join\("\\n"\));/)[1]);
  const run = card => {
    const hasGuide = t => !!(card.guide?.approved && card.guide.prompts[t]);
    return compose(card, SCALE, TARGETS, TARGET, TARGETS.filter(hasGuide).length, hasGuide);
  };
  for (const card of data.cards) {
    const p = run(card);
    assert.doesNotMatch(p, /^Act as|^You are/i);
    assert.match(p, /one question at a time; wait for my spoken answer before revealing/);
    assert.match(p, /Interrupt unsafe answers immediately/);
    assert.match(p, /Blank answer: no feedback/);
    assert.match(p, /Never request or accept real patient details or images/);
    assert.match(p, /State uncertainty; no invented references or exam-result prediction/);
    assert.ok(p.includes(card.stem));
    assert.ok(p.includes(card.distinction));
    assert.ok(p.includes(card.safety_trap));
    card.questions.forEach((q, i) => assert.ok(p.includes(`${i+1}. ${q.prompt}`)));
    card.references.forEach(r => assert.ok(p.includes(r.label)));
    if (card.guide?.approved) {
      assert.match(p, /Mark answered questions only where a guide is provided/);
      for (const [t, g] of Object.entries(card.guide.prompts)) {
        assert.ok(p.includes(`Guide for ${TARGET(t)}. A 6 covers: ${g.pass} A 7 or 8 adds: ${g.higher}`));
      }
      const unapproved = clone(card);
      unapproved.guide.approved = false;
      assert.doesNotMatch(run(unapproved), /Guide for /);
    } else {
      assert.match(p, /do not give a mark, a score or a prediction/);
      assert.doesNotMatch(p, /Guide for |Good pass:/);
    }
  }
});

test("visible topics group by syllabus week without losing links, names or search and due states", () => {
  const js = rd("viva/viva.js"), from = js.indexOf("  const rows ="), to = js.indexOf("  // timer:", from);
  assert.ok(from >= 0 && to > from);
  const source = js.slice(from, to);
  class Element {
    constructor(text = "", cls = "") { this.textContent = text; this.className = cls; this.children = []; this.attrs = {}; this.hidden = false; }
    setAttribute(k, v) { this.attrs[k] = v; }
    append(e) { e.parent = this; this.children.push(e); }
    prepend(e) { e.parent = this; this.children.unshift(e); }
    remove() { this.parent.children = this.parent.children.filter(c => c !== this); }
    querySelector(q) { return q === "a" ? this.anchor : undefined; }
    querySelectorAll(q) { return this.children.filter(c => q.split(",").some(k => c.className.split(" ").includes(k.slice(1)))); }
    addEventListener(k, f) { this[k] = f; }
  }
  const V = {cards: [[1,"first","First station"],[2,"second","Second station"],[2,"third","Third station"],[3,"fourth","Fourth station"],[3,"fifth","Fifth station"]].map(([week,slug,title]) => ({week,slug,title,exam_angle:"",aliases:slug === "third" ? ["scfe"] : []}))};
  const lis = V.cards.map(c => { const li = new Element(); li.dataset = {slug:c.slug}; li.anchor = new Element(`Week ${c.week}: ${c.title}`); li.anchor.href = "?card=" + c.slug; return li; });
  const controls = Object.fromEntries(["v-search","v-filter-count","v-index-list","v-due"].map(x => [x, new Element()]));
  controls["v-search"].value = "";
  const document = {querySelectorAll: q => { assert.equal(q,"#v-list li"); return lis; }};
  new Function("document","V","$","el","card","kept","sgtDay","fmt",source)(document,V,x=>controls[x],(tag,text,cls)=>new Element(text,cls),V.cards[2],{third:{due:"2027-01-01"}},()=>"2027-01-02",()=>"2 Jan 2027");
  const headings = () => lis.flatMap(li => li.querySelectorAll(".v-week").map(e => e.textContent));
  assert.deepEqual(headings(),["Week 1","Week 2","Week 3"]);
  assert.equal(lis.filter(li=>!li.hidden).length,5);
  lis.forEach((li,i) => { assert.equal(li.anchor.textContent,V.cards[i].title); assert.equal(li.anchor.attrs["aria-label"],`Week ${V.cards[i].week}: ${V.cards[i].title}`); assert.equal(li.anchor.href,"?card="+V.cards[i].slug); });
  assert.equal(lis[2].anchor.attrs["aria-current"],"page");
  assert.equal(lis[2].querySelectorAll(".v-tag")[0].textContent,"due now");
  const search = q => { controls["v-search"].value=q;controls["v-search"].input(); };
  search("scfe"); assert.deepEqual(headings(),["Week 2"]); assert.deepEqual(lis.map(li=>li.hidden),[true,true,false,true,true]); assert.equal(controls["v-filter-count"].textContent,"1 of 5 topics match");
  assert.equal(controls["v-index-list"].open,true);
  search("no match"); assert.deepEqual(headings(),["Week 1","Week 2","Week 3"]); assert.equal(lis.filter(li=>!li.hidden).length,5);
  search(""); assert.deepEqual(headings(),["Week 1","Week 2","Week 3"]); assert.equal(lis[2].querySelectorAll(".v-tag").length,1);
  assert.match(rd("viva/viva.css"), /#v-list a\{[^}]*min-height:44px/);
});
