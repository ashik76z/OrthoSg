// OrthoSG shared data and generated blocks.
// Reads one registry (content/site/registry.json) plus the files that already own their content:
//   atlas/*/index.html (titles, descriptions, approval line), games/index.html (GAMES list),
//   finals/index.html (formats and topics), content/literature/*.json (published papers),
//   content/about/changelog.json (change log).
// Writes:
//   site-data.js                      runtime data for the Daily Round, journeys, previews and search
//   index.html  shared header and footer (literature excerpts are managed separately)
//   about.html  block: log
//   every public page: the shared header (safety banner, main navigation from registry "nav", search button)
//                      via tools/site/shell.mjs; Home and About included, plus the shared footer and the lesson route
//   node tools/site/build.mjs           write
//   node tools/site/build.mjs --check   fail if anything committed differs from the data, or a link points nowhere (CI)
// Zero dependencies (Node 20+). Fails closed.
import { publicIssue } from "../literature/quarantine.mjs";
import { lessonOf, renderLesson, renderTutor } from "./lessons.mjs";
import { readFileSync, writeFileSync, readdirSync, existsSync, statSync, mkdirSync } from "node:fs";
import { atlasPage, regionsFromIndex, articleIds, atlasCards } from "./atlas-pages.mjs";
import { audit, human as approvalDate, load, statusLine } from "./approvals.mjs";
import { ENTITY, siteNode, editorNode, siteRef, editorRef, ldTag } from "./entity.mjs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { BANNER, NAV, sectionOf, shellHeader, shellFooter, lessonRoute, LESSON, SHELL_ASSETS } from "./shell.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CHECK = process.argv.includes("--check");
const rd = (p) => readFileSync(join(ROOT, p), "utf8");
const fail = (m) => { console.error(`site build: ${m}`); process.exit(1); };
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', rsquo: "’", lsquo: "‘", ndash: "–", mdash: "—", times: "×", nbsp: " ", middot: "·" };
const dec = (s) => s.replace(/&(#\d+|\w+);/g, (m, k) => (k[0] === "#" ? String.fromCodePoint(+k.slice(1)) : ENT[k] ?? m));
const WORD = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen", "Twenty"];
const word = (n) => WORD[n] ?? String(n);
const pad = (n) => String(n).padStart(2, "0");
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const human = (d) => { const [y, m, day] = d.split("-").map(Number); return `${day} ${MON[m - 1]} ${y}`; };

const reg = JSON.parse(rd("content/site/registry.json"));
const FORM = reg.feedback.form;

// Clinical approvals: every page shows its own record, and a missing or stale record stops the build
const { register, needed } = load(ROOT);
const approvalProblems = audit(register, { rd, needed });
if (approvalProblems.length) fail(`approval register\n- ${approvalProblems.join("\n- ")}`);
const approvalOf = (id) => register.items.find((i) => i.id === id) ?? fail(`no approval record for ${id}`);

// ---------- read the owning files ----------
// Atlas: order from the Atlas index, details from each page
const atlasOrder = [...rd("atlas/index.html").matchAll(/<li data-region="[a-z-]+"><a href="\/atlas\/([a-z0-9-]+)">/g)].map((m) => m[1]).filter((v, i, a) => a.indexOf(v) === i);
const atlasDirs = readdirSync(join(ROOT, "atlas")).filter((d) => existsSync(join(ROOT, "atlas", d, "index.html")));
for (const d of atlasDirs) if (!atlasOrder.includes(d)) fail(`atlas/${d} is not linked from atlas/index.html`);
const atlas = atlasOrder.map((slug) => {
  if (!atlasDirs.includes(slug)) fail(`atlas/index.html links /atlas/${slug}, which has no page`);
  const h = rd(`atlas/${slug}/index.html`);
  const title = dec((h.match(/<title>([^<]+?)\s*·\s*OrthoSG Atlas<\/title>/) ?? fail(`atlas/${slug}: title`))[1]);
  const desc = dec((h.match(/<meta name="description" content="([^"]+)"/) ?? fail(`atlas/${slug}: description`))[1]);
  const record = approvalOf(`atlas-${slug}`);
  if (record.status === "withheld") fail(`atlas/${slug}: withheld, so it must not be listed`);
  const approved = record.status === "approved" ? approvalDate(record.approved_on) : null;
  const sections = articleIds(h, `atlas/${slug}/index.html`, fail).heads.filter((x) => x.id !== "refs").map((x) => ({ id: x.id, t: dec(x.t) }));
  return { slug, href: `/atlas/${slug}`, title, desc, approved, sections };
});

// Games: the Arcade's own list
const gsrc = (rd("games/index.html").match(/const GAMES=\[([\s\S]*?)\];/) ?? fail("games/index.html: GAMES list not found"))[1];
const allGames = [...gsrc.matchAll(/\{([^{}]+)\}/g)].map((m) => {
  const f = (k) => (m[1].match(new RegExp(`\\b${k}:"([^"]*)"`)) ?? [])[1];
  return { slug: f("s"), name: f("n"), desc: f("d"), kind: f("t"), review: /\breview:true/.test(m[1]), archive: /\barchive:true/.test(m[1]) };
});
const games = allGames.filter(g => !g.review && !g.archive);
for (const g of games) { if (!g.slug || !g.name) fail("games: entry without s or n"); if (!existsSync(join(ROOT, "games", `${g.slug}.html`))) fail(`games: ${g.slug}.html missing`); }
for (const f of readdirSync(join(ROOT, "games")).filter((f) => f.endsWith(".html") && f !== "index.html"))
  if (!allGames.some((g) => `${g.slug}.html` === f)) fail(`games/${f} is not in the Arcade list`);

// Finals: formats and the fixed topic list
const fh = rd("finals/index.html");
const formats = [...fh.matchAll(/id="t-([a-z]+)"[^>]*><span class="f-name">([^<]+)<\/span><span class="f-for">([^<]+)<\/span>/g)]
  .map((m) => ({ id: m[1], name: dec(m[2]), for: dec(m[3]), href: `/finals#${m[1]}` }));
if (formats.length < 2) fail("finals/index.html: formats not found");
const topicsAvail = new Set([...fh.matchAll(/<option(?: value="([^"]+)"[^>]*)?>([^<]+)<\/option>/g)].map((m) => dec(m[1] ?? m[2])));
const vivaHref = (t) => { if (!topicsAvail.has(t)) fail(`finals topic not on /finals: "${t}"`); return `/finals?topic=${encodeURIComponent(t).replace(/%20/g, "+")}#viva`; };
for (const t of reg.daily.viva_topics) vivaHref(t);

// Literature: published issues only, newest first
const litFiles = readdirSync(join(ROOT, "content/literature")).filter((f) => /^\d{4}-\d{2}\.json$/.test(f)).sort().reverse();
// Public view only: a paper whose summary is not approved for its exact wording appears as a citation (title, journal, year).
const litRegister = JSON.parse(rd("content/site/approvals.json"));
const issues = litFiles.map((f) => publicIssue(JSON.parse(rd(`content/literature/${f}`)), litRegister)).filter((d) => d.status === "published");
const citeTitle = (t) => { const v = t.replace(/\.$/, "").split(/:\s/)[0]; return v.length > 90 ? v.slice(0, 88).replace(/\s\S*$/, "") + "…" : v; };
const papers = issues.flatMap((d) => d.articles.map((a) => a.withheld
  ? { pmid: a.pmid, title: citeTitle(a.title), full: a.title, level: null, design: null, meta: `${a.journal_abbrev} ${a.published_date.slice(0, 4)}`, year: a.published_date.slice(0, 4), cited: true,
      issue: d.issue_month, href: `/literature/${d.issue_month}#p-${a.pmid}` }
  : { pmid: a.pmid, title: a.home_title || a.title, full: a.title, level: a.level_of_evidence, design: a.study_design, meta: a.home_meta, year: a.published_date.slice(0, 4),
      issue: d.issue_month, href: `/literature/${d.issue_month}#p-${a.pmid}` }));
for (const p of papers) if (!existsSync(join(ROOT, "literature", p.issue, "index.html"))) fail(`literature/${p.issue}/ not built`);
const latestIssue = issues[0];

// Change log
const { entries: log } = JSON.parse(rd("content/about/changelog.json"));
const TYPES = { new: "New resource", improvement: "Improvement", correction: "Correction", editorial: "Editorial update" };
let prev = "9999-99-99";
for (const e of log) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date)) fail(`changelog: bad date ${e.date}`);
  if (e.date > prev) fail(`changelog: newest first (${e.date} after ${prev})`);
  if (!TYPES[e.type]) fail(`changelog ${e.date}: type must be one of ${Object.keys(TYPES).join(", ")}`);
  if (!e.title || !e.body) fail(`changelog ${e.date}: title and body`);
  prev = e.date;
}
if (log.length > 3) fail(`changelog: keep only the three most recent entries (found ${log.length}); older ones stay in the Git history`);

// ---------- resolve the registry ----------
const COUNTS = { atlas: atlas.length, games: games.length, finals: formats.length };
const labels = reg.review_labels;
const resources = reg.resources.filter((r) => r.visible !== false).map((r) => {
  for (const k of ["id", "title", "href", "intent", "summary", "review", "audience", "time"]) if (!r[k]) fail(`resource ${r.id}: ${k} missing`);
  if (!labels[r.review]) fail(`resource ${r.id}: review "${r.review}" unknown`);
  if (/\{count\}/.test(r.summary) && !COUNTS[r.count]) fail(`resource ${r.id}: summary needs a count source`);
  const summary = r.summary.replace("{count}", word(COUNTS[r.count] ?? 0));
  let links = r.links;
  if (links === "atlas") links = atlas.map((a) => ({ label: a.title, href: a.href }));
  else if (links === "games") links = [...games.slice(0, 4).map((g) => ({ label: g.name, href: `/games/${g.slug}.html` })), { label: `All practice drills`, href: "/games" }];
  else if (links === "literature") links = [
    { label: `${MONTH[+latestIssue.issue_month.slice(5) - 1]} ${latestIssue.issue_month.slice(0, 4)} issue`, href: `/literature/${latestIssue.issue_month}` },
    ...papers.filter((p) => p.issue === latestIssue.issue_month).slice(0, 3).map((p) => ({ label: p.title, href: p.href })),
  ];
  return { ...r, summary, links: links ?? [], count: COUNTS[r.count] ?? null };
});

// journeys: only pages that exist
const atlasBy = Object.fromEntries(atlas.map((a) => [a.slug, a]));
const gameBy = Object.fromEntries(games.map((g) => [g.slug, g]));
const vivaData = JSON.parse(rd("viva/cards.js").split("window.VIVA = ")[1].trim().replace(/;$/, ""));
const approvedVivaSlugs = new Set(vivaData.cards.filter(c => c.approved).map(c => c.slug));
const topics = reg.topics.map((t) => {
  const steps = [];
  for (const s of t.atlas ?? []) { const a = atlasBy[s] ?? fail(`topic ${t.id}: no atlas page ${s}`); steps.push({ kind: "Atlas", label: a.title, href: a.href }); }
  if (t.lab) steps.push({ kind: "Practice lab", label: t.lab.startsWith("/lab/draw-the-line/") ? "Draw the line on real bone shapes" : "Rehearse pinning in situ", href: t.lab });
  if (t.viva_card && !approvedVivaSlugs.has(t.viva_card)) fail(`topic ${t.id}: no reviewed viva ${t.viva_card}`);
  if (t.viva_card) steps.push({ kind: "Reviewed FRCS viva", label: vivaData.cards.find(c=>c.slug===t.viva_card).title, href: `/viva?card=${encodeURIComponent(t.viva_card)}` });
  if (t.finals_topic) steps.push({ kind: "Finals · AI practice", label: "Practise a spoken viva (unreviewed AI prompt)", href: vivaHref(t.finals_topic) });
  if (t.papers) {
    const re = new RegExp(t.papers, "i");
    papers.filter((p) => re.test(p.full) || re.test(p.title)).slice(0, 2)
      .forEach((p) => steps.push({ kind: p.cited ? `Literature · citation, ${p.year}` : `Literature · Level ${p.level}`, label: p.title, href: p.href }));
  }
  for (const s of t.games ?? []) { const g = gameBy[s] ?? fail(`topic ${t.id}: no game ${s}`); steps.push({ kind: "Practice lab", label: g.name, href: `/games/${g.slug}.html` }); }
  if (t.viva_card) steps.push({ kind: "Review · optional", label: "Add to My weak spots", href: `/lab/weak-spots/?w=${encodeURIComponent("viva:"+t.viva_card)}` });
  if (steps.length < 2) fail(`topic ${t.id}: fewer than two destinations`);
  return { id: t.id, title: t.title, href: `/atlas#pathway-${t.id}`, steps };
});
// lessons: one per topic with an approved viva card and a film or a lab; the same records feed the tutor view
const lessons = reg.topics.map((t) => lessonOf(t, { atlasBy, cards: vivaData.cards, papers })).filter(Boolean);
for (const t of topics) { const L = lessons.find((x) => x.id === t.id); if (L) t.steps.unshift({ kind: "Lesson", label: `Do the ${L.steps.length + 1}-step lesson`, href: `/lesson/${L.id}/` }); }
const heroTopic = topics.find((t) => t.id === reg.hero_topic) ?? fail("hero_topic not found");
const film = atlas.filter((a) => !reg.daily.film_exclude.includes(a.slug));

// every internal link must resolve to a file in this repository (or to the file a vercel.json rewrite serves)
const REWRITES = Object.fromEntries((JSON.parse(rd("vercel.json")).rewrites ?? []).map((r) => [r.source.replace(/\/$/, "") || "/", r.destination]));
const route = (href) => { const p = href.split(/[?#]/)[0]; return REWRITES[p.replace(/\/$/, "") || "/"] ?? p; };
const GENERATED = new Set(lessons.flatMap((L) => [`/lesson/${L.id}/`, `/lesson/${L.id}/tutor/`])); // written below by this build
const exists = (href) => {
  const p = route(href);
  if (!p.startsWith("/")) return true;
  if (GENERATED.has(p)) return true;
  const f = join(ROOT, p);
  return (existsSync(f) && statSync(f).isFile()) || existsSync(join(f, "index.html")) || existsSync(f + ".html");
};
const allLinks = [...resources.flatMap((r) => [r.href, r.preview, ...r.links.map((l) => l.href)]), ...topics.flatMap((t) => t.steps.map((s) => s.href)), ...formats.map((f) => f.href)];
const fileOf = (href) => { const f = join(ROOT, route(href)); return existsSync(f) && statSync(f).isFile() ? f : existsSync(join(f, "index.html")) ? join(f, "index.html") : f + ".html"; };
for (const h of allLinks) {
  if (!h) continue;
  if (!exists(h)) fail(`link points nowhere: ${h}`);
  const anchor = h.startsWith("/") && h.split("#")[1];   // the target must hold the anchor (Finals tabs use t-<id>)
  if (anchor && !new RegExp(`id="(t-)?${anchor}"`).test(readFileSync(fileOf(h), "utf8"))) fail(`anchor not found: ${h}`);
}

// ---------- site-data.js ----------
const calcSrc = rd("calc/index.html");
const calcs = [...calcSrc.matchAll(/<section class="wrap c-calc" id="([a-z-]+)"[^>]*>\s*<h2[^>]*>([^<]+)<\/h2>/g)].map((m) => ({ id: m[1], title: dec(m[2]), record: approvalOf(`calc-${m[1]}`) }));
const data = {
  banner: BANNER, form: FORM,
  labels: Object.fromEntries(Object.entries(labels).map(([k, v]) => [k, v.label])),
  resources: resources.map(({ id, title, href, intent, summary, audience, time, review, review_after, preview, links }) => ({ id, title, href, intent, summary, audience, time, review, review_after: review_after ?? null, preview, links })),
  atlas: atlas.map(({ slug, href, title, desc, sections }) => ({ slug, href, title, desc, sections })),
  film: film.map((a) => a.slug),
  games: games.map(({ slug, name, desc }) => ({ slug, name, desc })),
  formats,
  viva: reg.daily.viva_topics.map((t) => ({ topic: t, href: vivaHref(t) })),
  lessons: lessons.map((L) => ({ id: L.id, title: L.title, href: `/lesson/${L.id}/`, tutor: `/lesson/${L.id}/tutor/`, steps: L.steps.length + 1, kinds: [...L.steps.map((s) => s.kind.toLowerCase()), "review"] })),
  papers: papers.map(({ pmid, title, level, design, meta, cited, href, issue }) => (cited ? { pmid, title, meta, cited: true, href, issue } : { pmid, title, level, design, href, issue })),
  topics,
  vivaCycle: vivaData.cycle,
  vivaCards: vivaData.cards.map(({ slug, title, week, aliases }) => ({ slug, title, week, aliases })),
  tools: calcs.map((c) => ({ title: c.record.title, href: `/tools#${c.id}`, withheld: c.record.status === "withheld" })),
  drills: [...rd("lab/draw-the-line/index.html").matchAll(/data-drill="([a-z]+)"[^>]*>([^<]+)</g)].map((m) => ({ title: `Draw the line: ${dec(m[2])}`, href: `/lab/draw-the-line/#${m[1]}` })),
  research: [
    { label: "Build a research question", href: "/research#qbuilder" }, { label: "Choose a study design", href: "/research#navigator" },
    { label: "Research prompt library", href: "/research#prompts" }, { label: "Plan the months ahead", href: "/research#planner" },
    { label: "Research integrity and identifiers", href: "/research#integrity" }, { label: "Statistics helper", href: "/research#stats" },
  ],
  about: [
    { label: "Why OrthoSG exists", href: "/about.html#ch2" }, { label: "The editor", href: "/about.html#ch3" },
    { label: "How content is checked", href: "/about.html#ch6" }, { label: "Change log", href: "/about.html#ch7" },
    { label: "Report an error or suggest a topic", href: FORM },
  ],
};
for (const r of data.research) if (!new RegExp(`id="${r.href.split("#")[1]}"`).test(rd("research/index.html"))) fail(`research anchor missing: ${r.href}`);
const dataJs = `// Generated by tools/site/build.mjs from content/site/registry.json and the pages that own each list. Do not edit.\nwindow.OSG = ${JSON.stringify(data)};\n`;

// ---------- HTML blocks ----------
const logAboutItem = (e) => `<li><time datetime="${e.date}">${human(e.date)}</time><div><p class="log-type t-${e.type}">${TYPES[e.type]}</p><h3>${esc(e.title)}</h3><p>${esc(e.body)}</p></div></li>`;
const logAbout = `      <ol class="ab-log">
${log.slice(0, 3).map((e) => `        ${logAboutItem(e)}`).join("\n")}
      </ol>`;

// ---------- splice ----------
const splice = (text, name, body, file) => {
  const re = new RegExp(`(<!-- site:${name}:start[^>]*-->)[\\s\\S]*?(<!-- site:${name}:end -->)`);
  if (!re.test(text)) fail(`${file}: markers site:${name} not found`);
  return text.replace(re, (_, a, b) => `${a}\n${body}\n${b}`);
};

const out = new Map();
let home = rd("index.html");
home = splice(home, "lesson", `  <h2 id="lesson-h">${esc(LESSON.title)}</h2>
  <p>Read it, measure it, argue it, then check the evidence.</p>
  <ol>
${LESSON.steps.map((x, i) => `    <li><small>${i + 1} ${esc(x.kind)}</small><a href="${esc(x.href)}">${esc(x.label)}</a></li>`).join("\n")}
  </ol>${LESSON.hub ? `\n  <p><a class="ed-lesson-hub" href="${esc(LESSON.hub)}">Lesson overview, progress and tutor view</a></p>` : ""}`, "index.html");
// this week: /week.js names the card and a related drill from site-data.js; these links stand on their own if it cannot
const issueName = `${MONTH[+latestIssue.issue_month.slice(5) - 1]} ${latestIssue.issue_month.slice(0, 4)}`;
home = splice(home, "games", `  <h2 id="games-h">Practice games</h2>
  <ul>
${games.map((g) => `    <li><h3><a href="/games/${g.slug}.html">${esc(g.name)}</a></h3><p>${esc(g.desc)}</p></li>`).join("\n")}
  </ul>`, "index.html");
home = splice(home, "week", `  <h2 id="week-h">This week</h2>
  <a id="wk-viva" href="/viva">This week’s viva</a>
  <a id="wk-drill" href="/lab/draw-the-line/">Drill: Draw the line</a>
  <a href="/literature/${latestIssue.issue_month}">Latest digest: ${issueName}</a>`, "index.html");
const LD = "https://schema.org";
const entityHead = (title, graph) => `<meta name="description" content="${esc(ENTITY.sentence)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(ENTITY.sentence)}">
${ldTag({ "@context": LD, "@graph": graph })}`;
const titleOf = (h, f) => dec((h.match(/<title>([^<]+)<\/title>/) ?? fail(`${f}: title`))[1]);
home = splice(home, "seo", entityHead(titleOf(home, "index.html"), [siteNode, editorNode]), "index.html");
home = splice(home, "entity", `    <p class="ed-owner">${esc(ENTITY.sentence)} No account needed. <a href="/about.html#ch3">Who is responsible for this site</a></p>`, "index.html");
out.set("index.html", home);

let about = rd("about.html");
about = splice(about, "log", logAbout, "about.html");
about = splice(about, "seo", entityHead(titleOf(about, "about.html"), [
  { "@type": "AboutPage", url: `${ENTITY.url}about.html`, name: "About OrthoSG", inLanguage: "en-GB", dateModified: log[0].date, isPartOf: { "@id": siteNode["@id"] }, about: { "@id": siteNode["@id"] } }, siteNode, editorNode]), "about.html");
about = splice(about, "entity", `  <p class="ed-lede" id="ch2">${esc(ENTITY.sentence)}</p>`, "about.html");
out.set("about.html", about);
out.set("site-data.js", dataJs);

// ---------- search metadata ----------
// Social cards and structured data for the Atlas and Arcade, and the whole sitemap, come from the same
// lists as everything else, so a new Atlas page, game or literature issue is indexed without hand edits.
const SITE = "https://www.orthosg.org";
const OG_IMG = `${SITE}/og.png`;
const iso = (d) => { const [day, mon, y] = d.split(" "); return `${y}-${pad(MON.indexOf(mon) + 1)}-${pad(+day)}`; };
const metaOf = (h, re) => dec((h.replace(/<!-- site:seo:start[\s\S]*?site:seo:end -->/, "").match(re) ?? [])[1] ?? "");
const card = (h, { title, desc, url, type = "website", needDesc }) => {
  const has = (p) => new RegExp(`<meta property="og:${p}"`).test(h.replace(/<!-- site:seo:start[\s\S]*?site:seo:end -->/, ""));
  const L = [];
  if (needDesc) L.push(`<meta name="description" content="${esc(desc)}">`);
  if (!has("type")) L.push(`<meta property="og:type" content="${type}">`);
  if (!has("site_name")) L.push(`<meta property="og:site_name" content="OrthoSG">`);
  if (!has("title")) L.push(`<meta property="og:title" content="${esc(title)}">`);
  if (!has("description")) L.push(`<meta property="og:description" content="${esc(desc)}">`);
  if (!has("url")) L.push(`<meta property="og:url" content="${url}">`);
  if (!has("image")) L.push(`<meta property="og:image" content="${OG_IMG}">`);
  L.push(`<meta property="og:image:width" content="1200">`, `<meta property="og:image:height" content="630">`, `<meta name="twitter:card" content="summary_large_image">`);
  return L.join("\n");
};
const seoPage = (file, html, body) => { const s = splice(html, "seo", body, file); out.set(file, s); };

for (const a of atlas) {
  const f = `atlas/${a.slug}/index.html`, h = rd(f), url = `${SITE}${a.href}`;
  const ld = { "@context": "https://schema.org", "@type": ["MedicalWebPage", "LearningResource"], url, name: a.title, description: a.desc, inLanguage: "en-GB",
    educationalLevel: dec((h.match(/<dt>Level<\/dt><dd>([^<]+)<\/dd>/) ?? fail(`${f}: no "Level" fact`))[1]),
    // dates come only from the approval record; a page awaiting review states neither a date nor a reviewer
    isAccessibleForFree: true, author: editorRef, ...(a.approved ? { dateModified: iso(a.approved), lastReviewed: iso(a.approved), reviewedBy: editorRef } : {}),
    audience: { "@type": "Audience", audienceType: "Medical students and orthopaedic trainees" },
    isPartOf: siteRef };
  seoPage(f, h, `${card(h, { title: `${a.title} · OrthoSG Atlas`, desc: a.desc, url, type: "article" })}\n${ldTag(ld)}`);
}
// Atlas page furniture (breadcrumb, approval and references, contents, previous and next): tools/site/atlas-pages.mjs
{
  const regions = regionsFromIndex(rd("atlas/index.html"), fail);
  atlas.forEach((a, i) => {
    const f = `atlas/${a.slug}/index.html`;
    if (!exists(`/img/atlas-${a.slug}.webp`)) fail(`atlas/index.html: /img/atlas-${a.slug}.webp (the card picture) is missing`);
    out.set(f, atlasPage({ html: out.get(f) ?? rd(f), file: f, slug: a.slug, title: a.title, approved: a.approved, approval: statusLine(approvalOf(`atlas-${a.slug}`), rd), prev: atlas[i - 1], next: atlas[i + 1], region: regions[a.slug], splice, fail }));
  });
}
// Section pages: a CollectionPage or LearningResource that lists only live, listed pages.
const site = siteRef;
const learners = { "@type": "Audience", audienceType: "Medical students and orthopaedic trainees" };
{
  const f = "atlas/index.html", h = rd(f), desc = metaOf(h, /<meta name="description" content="([^"]+)"/);
  const ld = { "@context": "https://schema.org", "@type": "CollectionPage", url: `${SITE}/atlas`, name: "OrthoSG Atlas", description: desc, inLanguage: "en-GB", isAccessibleForFree: true, audience: learners, isPartOf: site,
    hasPart: atlas.map((a) => ({ "@type": "MedicalWebPage", name: a.title, url: `${SITE}${a.href}` })) };
  seoPage(f, h, `${card(h, { title: metaOf(h, /<title>([^<]+)<\/title>/), desc, url: `${SITE}/atlas` })}\n${ldTag(ld)}`);
}
{ // the Atlas cards' facts line, after the index's own search metadata
  const pages = Object.fromEntries(atlas.map((a) => [a.slug, { html: out.get(`atlas/${a.slug}/index.html`), approved: a.approved }]));
  out.set("atlas/index.html", atlasCards(out.get("atlas/index.html") ?? rd("atlas/index.html"), pages, fail));
  const pathways = topics.map(t => `    <details class="topic-pathway" id="pathway-${esc(t.id)}" name="topic-pathways">
      <summary>${esc(t.title)} <span>${t.steps.length} links</span></summary>
      <ol>
${t.steps.map(step=>`        <li><span>${esc(step.kind)}</span><a href="${esc(step.href)}">${esc(step.label)}</a></li>`).join("\n")}
      </ol>
    </details>`).join("\n");
  out.set("atlas/index.html", splice(out.get("atlas/index.html"),"pathways",pathways,"atlas/index.html"));

}
{
  const f = "games/index.html", h = rd(f), desc = metaOf(h, /<meta name="description" content="([^"]+)"/);
  const ld = { "@context": "https://schema.org", "@type": "CollectionPage", url: `${SITE}/games`, name: "OrthoSG Practice Lab", description: desc, inLanguage: "en-GB", isAccessibleForFree: true, audience: learners, isPartOf: site,
    hasPart: games.map((g) => ({ "@type": "LearningResource", learningResourceType: "Game", name: g.name, url: `${SITE}/games/${g.slug}.html` })) };
  seoPage(f, h, `${card(h, { title: metaOf(h, /<title>([^<]+)<\/title>/), desc, url: `${SITE}/games` })}\n${ldTag(ld)}`);
}
{
  const f = "finals/index.html", h = rd(f);
  const ld = { "@context": "https://schema.org", "@type": "LearningResource", url: `${SITE}/finals`, name: metaOf(h, /<meta property="og:title" content="([^"]+)"/) || "Orthopaedic finals practice prompts",
    description: metaOf(h, /<meta name="description" content="([^"]+)"/), learningResourceType: "Practice prompts", educationalLevel: "Undergraduate medical", inLanguage: "en-GB", isAccessibleForFree: true, audience: learners, isPartOf: site };
  seoPage(f, h, ldTag(ld));
}
{ // Research: the review label is the one the registry gives this section
  const f = "research/index.html", h = rd(f), r = resources.find((x) => x.href === "/research"), l = labels[r.review];
  seoPage(f, h, ldTag({ "@context": "https://schema.org", "@type": ["WebPage", "LearningResource"], url: `${SITE}/research`, name: titleOf(h, f), description: metaOf(h, /<meta name="description" content="([^"]+)"/),
    creativeWorkStatus: `${l.label}. ${l.about}`, inLanguage: "en-GB", isAccessibleForFree: true, audience: learners, editor: editorRef, isPartOf: site }));
}
for (const g of games) {
  const f = `games/${g.slug}.html`, h = rd(f);
  const own = metaOf(h, /<meta name="description" content="([^"]+)"/);
  const desc = own || `${g.desc} A paediatric orthopaedic learning drill from OrthoSG.`;
  seoPage(f, h, card(h, { title: metaOf(h, /<title>([^<]+)<\/title>/) || `${g.name} · OrthoSG Arcade`, desc, url: `${SITE}/games/${g.slug}.html`, needDesc: !own }));
}

// Calculators: the list, the count and the review line on each come from the page's own sections and the register
const calcLive = calcs.filter((c) => c.record.status !== "withheld");
{
  const f = "calc/index.html"; let h = calcSrc;
  const names = calcLive.map((c) => c.record.title), n = word(calcLive.length);
  const list = `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  const desc = `${n} teaching explorers for orthopaedic rules and scores: ${list}. How each works and where it fails.`;
  h = splice(h, "seo", `<meta name="description" content="${esc(desc)}">\n${card(h, { title: "Teaching calculators · OrthoSG", desc, url: `${SITE}/tools` })}\n${ldTag({ "@context": "https://schema.org", "@type": "CollectionPage", url: `${SITE}/tools`, name: "OrthoSG teaching calculators", description: desc, inLanguage: "en-GB", isAccessibleForFree: true, audience: learners, isPartOf: site, hasPart: calcLive.map((c) => ({ "@type": "LearningResource", name: c.record.title, url: `${SITE}/tools#${c.id}` })) })}`, f);
  h = splice(h, "calc-lede", `  <p class="lede">${n} rules and scores from orthopaedic exams: what goes in, what comes out, and where each one fails. Try one, then practise a case.</p>`, f);
  h = splice(h, "calc-nav", `  <ul>${calcs.map((c) => `<li><a href="#${c.id}">${esc(c.record.title)}${c.record.status === "withheld" ? " <small>withheld</small>" : ""}</a></li>`).join("")}</ul>`, f);
  for (const c of calcs) {
    h = splice(h, `review-${c.id}`, `  <p class="osg-review">${statusLine(c.record, rd)}</p>`, f);
    h = h.replace(new RegExp(`(<section class="wrap c-calc" id="${c.id}")(?: data-review="[a-z]+")?`), `$1 data-review="${c.record.status}"`);
  }
  out.set(f, h);
}
// Drills and games: their review line
for (const i of register.items.filter((x) => x.kind === "files")) out.set(i.page, splice(out.get(i.page) ?? rd(i.page), "review", `<p class="osg-review wrap">${statusLine(i, rd)}</p>`, i.page));

for (const L of lessons) { out.set(`lesson/${L.id}/index.html`, renderLesson(L, SITE)); out.set(`lesson/${L.id}/tutor/index.html`, renderTutor(L, SITE)); }
// sitemap: home, every visible resource (viva, tools and lab pages included; unlisted routes excluded), About, Atlas pages, games and published literature issues
const smap = [["/", null], ...resources.map((r) => [r.href, null]), ["/about.html", null],
  ...atlas.map((a) => [a.href, a.approved ? iso(a.approved) : null]), ...lessons.flatMap((L) => [[`/lesson/${L.id}/`, null], [`/lesson/${L.id}/tutor/`, null]]), ...games.map((g) => [`/games/${g.slug}.html`, null]),
  ...issues.map((d) => [`/literature/${d.issue_month}`, (d.reviewed_at ?? d.generated_at ?? "").slice(0, 10) || null])];
const seen = new Set();
const smapXml = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Generated by tools/site/build.mjs. Do not edit by hand. -->
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${smap.filter(([p]) => !seen.has(p) && seen.add(p)).map(([p, lm]) => {
  if (!exists(p)) fail(`sitemap: ${p} has no page`);
  return `  <url><loc>${SITE}${p}</loc>${lm ? `<lastmod>${lm}</lastmod>` : ""}</url>`;
}).join("\n")}
</urlset>
`;
out.set("sitemap.xml", smapXml);

// ---------- the shared shell on every public page ----------
// Every public page carries the shared header, footer and exact banner; lesson pages also carry the route.
// Literature pages are written by tools/literature/build.mjs from the same shell.mjs, so this only checks them.
const SKIP = new Set([".git", ".github", "node_modules", "tools", "content", "fellowship", "parallax", "img", "fonts"]); // parallax: unlisted private preview, own checks in tools/parallax
const htmlFiles = (dir = "") => readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((d) => {
  const rel = dir ? `${dir}/${d.name}` : d.name;
  if (d.isDirectory()) return SKIP.has(d.name) || d.name.startsWith(".") ? [] : htmlFiles(rel);
  return d.name.endsWith(".html") ? [rel] : [];
});
const SHELL_RE = /<header class="osg-shell">[\s\S]*?<\/header>/, FOOT_RE = /<footer class="osg-foot"[\s\S]*?<\/footer>/, ROUTE_RE = /<nav class="osg-route"[\s\S]*?<\/nav>\n?/;
for (const s of LESSON.steps) if (!exists(s.href)) fail(`lesson step points nowhere: ${s.href}`);
for (const f of htmlFiles().sort()) {
  let h = out.get(f) ?? rd(f);
  if ((h.match(/<header class="osg-shell">/g) ?? []).length !== 1) fail(`${f}: needs exactly one shared header (<header class="osg-shell">)`);
  if ((h.match(/<footer class="osg-foot"/g) ?? []).length !== 1) fail(`${f}: needs exactly one shared footer (<footer class="osg-foot">)`);
  let next = h.replace(SHELL_RE, shellHeader(sectionOf(f))).replace(FOOT_RE, () => shellFooter);
  const route = lessonRoute(f);
  if (route) next = next.replace(ROUTE_RE, "").replace(/<footer class="osg-foot"/, () => `${route}\n<footer class="osg-foot"`);
  for (const a of SHELL_ASSETS) if (next.split(a).length !== 2) fail(`${f}: must load ${a} exactly once`);
  if (f.startsWith("literature/")) { if (next !== h) fail(`${f}: shared header or footer out of date; run node tools/literature/build.mjs`); continue; }
  if (next !== h || out.has(f)) out.set(f, next);
  h = next;
  if (!h.includes(BANNER)) fail(`${f}: the safety banner is missing or altered`);
}
for (const n of NAV) if (!exists(n.href)) fail(`nav points nowhere: ${n.href}`);


const drift = [];
for (const [f, s] of out) {
  if (CHECK) { if (!existsSync(join(ROOT, f)) || rd(f) !== s) drift.push(f); }
  else { mkdirSync(dirname(join(ROOT, f)), { recursive: true }); writeFileSync(join(ROOT, f), s); }
}
if (drift.length) fail(`out of date: ${drift.join(", ")}. Run node tools/site/build.mjs and commit.`);
console.log(`${CHECK ? "check ok" : "built"}: ${[...out.keys()].join(", ")} | ${resources.length} resources, ${atlas.length} atlas pages, ${games.length} games, ${formats.length} finals formats, ${papers.length} papers, ${topics.length} topics, ${log.length} log entries`);
