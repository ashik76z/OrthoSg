// OrthoSG shared data and generated blocks.
// Reads one registry (content/site/registry.json) plus the files that already own their content:
//   atlas/*/index.html (titles, descriptions, approval line), games/index.html (GAMES list),
//   finals/index.html (formats and topics), content/literature/*.json (published papers),
//   content/about/changelog.json (change log).
// Writes:
//   site-data.js                      runtime data for the Daily Round, journeys, previews and search
//   index.html  blocks: film, journey, quick, round, paths, log, foot
//   about.html  blocks: film, res, log, foot
//   every public page: the shared header (safety banner, main navigation from registry "nav", search button)
//                      via tools/site/shell.mjs; Home and About keep their own header with the same nav entries
//   node tools/site/build.mjs           write
//   node tools/site/build.mjs --check   fail if anything committed differs from the data, or a link points nowhere (CI)
// Zero dependencies (Node 20+). Fails closed.
import { readFileSync, writeFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { atlasPage, regionsFromIndex, articleIds, atlasCards } from "./atlas-pages.mjs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { BANNER, NAV, sectionOf, shellHeader, homeNavLinks, SHELL_ASSETS } from "./shell.mjs";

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

// ---------- read the owning files ----------
// Atlas: order from the Atlas index, details from each page
const atlasOrder = [...rd("atlas/index.html").matchAll(/href="\/atlas\/([a-z0-9-]+)"/g)].map((m) => m[1]).filter((v, i, a) => a.indexOf(v) === i);
const atlasDirs = readdirSync(join(ROOT, "atlas")).filter((d) => existsSync(join(ROOT, "atlas", d, "index.html")));
for (const d of atlasDirs) if (!atlasOrder.includes(d)) fail(`atlas/${d} is not linked from atlas/index.html`);
const atlas = atlasOrder.map((slug) => {
  if (!atlasDirs.includes(slug)) fail(`atlas/index.html links /atlas/${slug}, which has no page`);
  const h = rd(`atlas/${slug}/index.html`);
  const title = dec((h.match(/<title>([^<]+?)\s*·\s*OrthoSG Atlas<\/title>/) ?? fail(`atlas/${slug}: title`))[1]);
  const desc = dec((h.match(/<meta name="description" content="([^"]+)"/) ?? fail(`atlas/${slug}: description`))[1]);
  const approved = (h.match(/Approved for publication by [^,]+, (\d{1,2} \w{3} \d{4})/) ?? [])[1] ?? null;
  if (!approved) fail(`atlas/${slug}: no approval line; only approved pages are listed`);
  const sections = articleIds(h, `atlas/${slug}/index.html`, fail).heads.filter((x) => x.id !== "refs").map((x) => ({ id: x.id, t: dec(x.t) }));
  return { slug, href: `/atlas/${slug}`, title, desc, approved, sections };
});

// Games: the Arcade's own list
const gsrc = (rd("games/index.html").match(/const GAMES=\[([\s\S]*?)\];/) ?? fail("games/index.html: GAMES list not found"))[1];
const games = [...gsrc.matchAll(/\{([^{}]+)\}/g)].map((m) => {
  const f = (k) => (m[1].match(new RegExp(`\\b${k}:"([^"]*)"`)) ?? [])[1];
  return { slug: f("s"), name: f("n"), desc: f("d"), kind: f("t"), review: /\breview:true/.test(m[1]) };
}).filter((g) => !g.review);
for (const g of games) { if (!g.slug || !g.name) fail("games: entry without s or n"); if (!existsSync(join(ROOT, "games", `${g.slug}.html`))) fail(`games: ${g.slug}.html missing`); }
for (const f of readdirSync(join(ROOT, "games")).filter((f) => f.endsWith(".html") && f !== "index.html"))
  if (!games.some((g) => `${g.slug}.html` === f) && !/review:true/.test(gsrc)) fail(`games/${f} is not in the Arcade list`);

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
const issues = litFiles.map((f) => JSON.parse(rd(`content/literature/${f}`))).filter((d) => d.status === "published");
const papers = issues.flatMap((d) => d.articles.map((a) => ({
  pmid: a.pmid, title: a.home_title || a.title, full: a.title, level: a.level_of_evidence, design: a.study_design, meta: a.home_meta,
  issue: d.issue_month, href: `/literature/${d.issue_month}#p-${a.pmid}`,
})));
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
  else if (links === "games") links = [...games.slice(0, 4).map((g) => ({ label: g.name, href: `/games/${g.slug}.html` })), { label: `All ${word(games.length).toLowerCase()} games`, href: "/games" }];
  else if (links === "literature") links = [
    { label: `${MONTH[+latestIssue.issue_month.slice(5) - 1]} ${latestIssue.issue_month.slice(0, 4)} issue`, href: `/literature/${latestIssue.issue_month}` },
    ...papers.filter((p) => p.issue === latestIssue.issue_month).slice(0, 3).map((p) => ({ label: p.title, href: p.href })),
  ];
  return { ...r, summary, links: links ?? [], count: COUNTS[r.count] ?? null };
});

// journeys: only pages that exist
const atlasBy = Object.fromEntries(atlas.map((a) => [a.slug, a]));
const gameBy = Object.fromEntries(games.map((g) => [g.slug, g]));
const topics = reg.topics.map((t) => {
  const steps = [];
  for (const s of t.atlas ?? []) { const a = atlasBy[s] ?? fail(`topic ${t.id}: no atlas page ${s}`); steps.push({ kind: "Atlas", label: a.title, href: a.href }); }
  if (t.finals_topic) steps.push({ kind: "Finals", label: "Practise a spoken viva on this topic", href: vivaHref(t.finals_topic) });
  if (t.papers) {
    const re = new RegExp(t.papers, "i");
    papers.filter((p) => re.test(p.full) || re.test(p.title)).slice(0, 2)
      .forEach((p) => steps.push({ kind: `Literature · Level ${p.level}`, label: p.title, href: p.href }));
  }
  for (const s of t.games ?? []) { const g = gameBy[s] ?? fail(`topic ${t.id}: no game ${s}`); steps.push({ kind: "Arcade", label: `Play ${g.name}`, href: `/games/${g.slug}.html` }); }
  if (steps.length < 2) fail(`topic ${t.id}: fewer than two destinations`);
  return { id: t.id, title: t.title, steps };
});
const heroTopic = topics.find((t) => t.id === reg.hero_topic) ?? fail("hero_topic not found");
const film = atlas.filter((a) => !reg.daily.film_exclude.includes(a.slug));

// every internal link must resolve to a file in this repository (or to the file a vercel.json rewrite serves)
const REWRITES = Object.fromEntries((JSON.parse(rd("vercel.json")).rewrites ?? []).map((r) => [r.source.replace(/\/$/, "") || "/", r.destination]));
const route = (href) => { const p = href.split(/[?#]/)[0]; return REWRITES[p.replace(/\/$/, "") || "/"] ?? p; };
const exists = (href) => {
  const p = route(href);
  if (!p.startsWith("/")) return true;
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
const data = {
  banner: BANNER, form: FORM,
  labels: Object.fromEntries(Object.entries(labels).map(([k, v]) => [k, v.label])),
  resources: resources.map(({ id, title, href, intent, summary, audience, time, review, review_after, preview, links }) => ({ id, title, href, intent, summary, audience, time, review, review_after: review_after ?? null, preview, links })),
  atlas: atlas.map(({ slug, href, title, desc, sections }) => ({ slug, href, title, desc, sections })),
  film: film.map((a) => a.slug),
  games: games.map(({ slug, name, desc }) => ({ slug, name, desc })),
  formats,
  viva: reg.daily.viva_topics.map((t) => ({ topic: t, href: vivaHref(t) })),
  papers: papers.map(({ pmid, title, level, design, href, issue }) => ({ pmid, title, level, design, href, issue })),
  topics,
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
const mark = (k) => `<span class="mark m-${k}" aria-hidden="true"></span>`;
const reviewText = (r) => r.review_after ? `${labels[r.review].label}, then ${labels[r.review_after].label.toLowerCase()}` : labels[r.review].label;

// the opening film: one original illustration, geometry from tools/elbow-xray/xray.py (viewBox 70 0 340 400)
const filmSvg = (id) => `<svg viewBox="70 0 340 400" role="img" aria-labelledby="${id}-t ${id}-d">
          <title id="${id}-t">Lateral view of a child’s elbow at 90 degrees of flexion</title>
          <desc id="${id}-d">Original radiograph-style illustration showing the humerus, the capitellar ossification centre, the radial head and the olecranon. Not a patient X-ray.</desc>
          <image href="/img/home-elbow-lateral.webp" x="70" y="0" width="340" height="400"/>
          <g class="lm" aria-hidden="true">
            <g><circle cx="201" cy="112" r="3.5"/><path d="M197 112H150"/><text x="146" y="116" text-anchor="end">humerus</text></g>
            <g class="lm-key"><circle cx="226" cy="276" r="21" class="ring"/><path d="M240 262L300 206"/><text x="304" y="204">capitellum</text><text x="304" y="218" class="sm">ossification centre</text></g>
            <g><circle cx="252" cy="282" r="3.5"/><path d="M254 286L298 346"/><text x="302" y="352">radial head</text></g>
            <g><circle cx="178" cy="300" r="3.5"/><path d="M175 304L136 350"/><text x="132" y="356" text-anchor="end">olecranon</text></g>
          </g>
          <g class="ahl" aria-hidden="true">
            <line class="ahl-line" x1="222" y1="12" x2="222" y2="328"/>
            <line class="third" x1="219.5" y1="262" x2="219.5" y2="290"/>
            <line class="third" x1="232.5" y1="262" x2="232.5" y2="290"/>
            <text x="228" y="40">anterior humeral line</text>
          </g>
          <text class="lbl" x="78" y="20" aria-hidden="true">POSTERIOR</text>
          <text class="lbl" x="402" y="20" text-anchor="end" aria-hidden="true">ANTERIOR</text>
        </svg>`;

const journeyHtml = `<div class="journey" id="journey" aria-labelledby="jr-title">
          <p class="jr-k">Take this topic further</p>
          <h3 class="jr-t" id="jr-title">${esc(heroTopic.title)}</h3>
          <ol class="jr-list">
${heroTopic.steps.map((s, i) => `            <li><a href="${esc(s.href)}"><span class="jr-n">${pad(i + 1)}</span><span class="jr-l">${esc(s.label)}</span><span class="jr-m">${esc(s.kind)}</span></a></li>`).join("\n")}
          </ol>
        </div>`;

const inHero = (href) => heroTopic.steps.some((s) => s.href.split("?")[0] === href);   // the round never repeats the opening film's links
const g0 = games.find((g) => !inHero(`/games/${g.slug}.html`)) ?? games[0], f0 = film.find((a) => !inHero(a.href)) ?? film[0], v0 = data.viva[0];
const roundItem = (kind, n, label, href, title, body, time) => `      <li class="rd" data-kind="${kind}">
        <p class="rd-k"><span class="rd-n">${n}</span> ${label}</p>
        <h3><a href="${esc(href)}" data-f="link">${esc(title)}</a></h3>
        <p class="rd-b" data-f="body">${esc(body)}</p>
        <p class="rd-t">${time}<span class="rd-done" data-f="done"></span></p>
      </li>`;

const pathsHtml = `    <ol class="paths" id="paths">
${resources.map((r, i) => `      <li class="path" id="path-${r.id}">
        <h3 class="path-h"><a class="path-row" href="${esc(r.href)}" data-panel="pd-${r.id}"><span class="path-n">${pad(i + 1)}</span><span class="path-i">${esc(r.intent)}</span><span class="path-r">${esc(r.title)}</span></a></h3>
        <div class="path-d" id="pd-${r.id}">
${r.preview ? `          <figure class="path-fig"><img src="${esc(r.preview)}" alt="" width="640" height="400" loading="lazy" decoding="async"></figure>\n` : ""}          <div class="path-txt">
            <p class="path-name">${esc(r.title)}</p>
            <p class="path-sum">${esc(r.summary)}</p>
            <dl class="path-meta">
              <div><dt>For</dt><dd>${esc(r.audience)}</dd></div>
              <div><dt>Time</dt><dd>${esc(r.time)}</dd></div>
              <div><dt>Review</dt><dd><a href="/about.html#ch6">${mark(r.review)}${esc(reviewText(r))}</a></dd></div>
            </dl>
${r.links.length ? `            <ul class="path-links">
${r.links.slice(0, 6).map((l) => `              <li><a href="${esc(l.href)}">${esc(l.label)}</a></li>`).join("\n")}
            </ul>\n` : ""}            <a class="btn" href="${esc(r.href)}">Open ${esc(r.title)} <span aria-hidden="true">→</span></a>
          </div>
        </div>
      </li>`).join("\n")}
    </ol>`;

// Home opening: one row linking every live resource, so the first screen reaches every section (a phone included)
const quickHtml = `      <p class="hx-quick-k" id="hx-quick-k">Go straight to</p>
      <ul class="hx-quick-list">
${resources.map((r) => `        <li><a href="${esc(r.href)}">${esc(r.title)}</a></li>`).join("\n")}
      </ul>`;

const logHome = log.slice(0, 3).map((e) => `      <li><time datetime="${e.date}">${human(e.date)}</time><div><p class="log-type t-${e.type}">${TYPES[e.type]}</p><h3>${esc(e.title)}</h3><p>${esc(e.body)}</p></div></li>`).join("\n");
const logAboutItem = (e) => `<li><time datetime="${e.date}">${human(e.date)}</time><div><p class="log-type t-${e.type}">${TYPES[e.type]}</p><h3>${esc(e.title)}</h3><p>${esc(e.body)}</p></div></li>`;
const logAbout = `      <ol class="ab-log">
${log.slice(0, 3).map((e) => `        ${logAboutItem(e)}`).join("\n")}
      </ol>${log.length > 3 ? `
      <details class="ab-earlier"><summary>Earlier changes <span>(${log.length - 3})</span></summary>
      <ol class="ab-log">
${log.slice(3).map((e) => `        ${logAboutItem(e)}`).join("\n")}
      </ol>
      </details>` : ""}`;

const resAbout = resources.map((r, i) => `      <li><span class="ab-num">${pad(i + 1)}</span><h3><a href="${esc(r.href)}">${esc(r.title)}</a></h3><p>${esc(r.summary)}</p><p class="ab-state">${mark(r.review)}${esc(labels[r.review].label)}</p>${r.preview ? `<figure class="ab-prev" aria-hidden="true"><img src="${esc(r.preview)}" alt="" width="640" height="400" loading="lazy" decoding="async"></figure>` : ""}<span class="ab-arrow" aria-hidden="true">→</span></li>`).join("\n");

const foot = `<footer class="foot" id="site-foot">
  <div class="wrap">
    <p class="foot-state" aria-hidden="true"><span>Built for the curious.</span> <em>Grounded in evidence.</em></p>
    <div class="foot-cols">
      <nav aria-label="Resources">
        <h2>Learn</h2>
        <ul>
${resources.map((r) => `          <li><a href="${esc(r.href)}">${esc(r.title)}</a></li>`).join("\n")}
        </ul>
      </nav>
      <nav aria-label="About OrthoSG">
        <h2>OrthoSG</h2>
        <ul>
          <li><a href="/about.html">About</a></li>
          <li><a href="/about.html#ch6">How content is checked</a></li>
          <li><a href="/about.html#ch7">Change log</a></li>
          <li><a href="${esc(FORM)}" rel="noopener noreferrer">Report an error or suggest a topic</a></li>
        </ul>
      </nav>
      <div class="foot-care">
        <h2>Use with care</h2>
        <p class="safety">${BANNER}</p>
        <p>Independent and free. Not an official resource of any hospital, medical school or examination board.</p>
      </div>
    </div>
    <div class="foot-base">
      <a class="brand" href="/" aria-label="OrthoSG home">ortho<span>SG</span></a>
      <p class="copy">&copy; 2026 OrthoSG</p>
      <a class="foot-top" href="#main">Back to top <span aria-hidden="true">↑</span></a>
    </div>
  </div>
</footer>`;

// ---------- splice ----------
const splice = (text, name, body, file) => {
  const re = new RegExp(`(<!-- site:${name}:start[^>]*-->)[\\s\\S]*?(<!-- site:${name}:end -->)`);
  if (!re.test(text)) fail(`${file}: markers site:${name} not found`);
  return text.replace(re, (_, a, b) => `${a}\n${body}\n${b}`);
};
const keep = (text, a, b) => { const i = text.indexOf(a), j = text.indexOf(b); return i >= 0 && j > i ? text.slice(i, j + b.length) : null; };

// Home and About: their own header styling, the shared nav entries, and the shared search assets
const homeNav = (text, current, file) => {
  const re = /(<nav aria-label="Main" id="main-nav">)[\s\S]*?(<\/nav>)/;
  if (!re.test(text)) fail(`${file}: main nav not found`);
  for (const a of ['<link rel="stylesheet" href="/search.css">', '<script src="/search.js" defer></script>'])
    if (text.split(a).length !== 2) fail(`${file}: must load ${a} exactly once`);
  return text.replace(re, (_, a, b) => `${a}\n${homeNavLinks(current)}\n    ${b}`);
};

const out = new Map();
let home = rd("index.html");
const litpick = keep(home, "<!-- litpick:start -->", "<!-- litpick:end -->") ?? fail("index.html: litpick markers (owned by tools/literature/build.mjs) not found");
const roundHtml = `    <ol class="round-list">
${roundItem("film", "01", "The film", f0.href, f0.title, f0.desc, "About 3 minutes · Atlas")}
    ${litpick}
${roundItem("viva", "03", "The viva", v0.href, `Spoken viva: ${v0.topic}`, "Copy a five-minute viva prompt, then answer aloud in your assistant’s voice mode.", "About 5 minutes · Finals")}
${roundItem("game", "04", "The game", `/games/${g0.slug}.html`, g0.name, g0.desc, "About 90 seconds · Arcade")}
    </ol>`;
home = splice(home, "film", filmSvg("hf"), "index.html");
home = splice(home, "journey", journeyHtml, "index.html");
home = splice(home, "round", roundHtml, "index.html");
home = splice(home, "quick", quickHtml, "index.html");
home = splice(home, "paths", pathsHtml, "index.html");
home = splice(home, "log", logHome, "index.html");
home = splice(home, "foot", foot, "index.html");
home = homeNav(home, null, "index.html");
out.set("index.html", home);

let about = rd("about.html");
about = splice(about, "film", filmSvg("af"), "about.html");
about = splice(about, "res", resAbout, "about.html");
about = splice(about, "log", logAbout, "about.html");
about = splice(about, "foot", foot, "about.html");
about = homeNav(about, "/about.html", "about.html");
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
  const ld = { "@context": "https://schema.org", "@type": "MedicalWebPage", url, name: a.title, description: a.desc, inLanguage: "en-GB",
    isAccessibleForFree: true, lastReviewed: iso(a.approved), reviewedBy: { "@type": "Person", name: "Mohd Ashik", honorificPrefix: "A/Prof" },
    audience: { "@type": "Audience", audienceType: "Medical students and orthopaedic trainees" },
    isPartOf: { "@type": "WebSite", name: "OrthoSG", url: `${SITE}/` } };
  seoPage(f, h, `${card(h, { title: `${a.title} · OrthoSG Atlas`, desc: a.desc, url, type: "article" })}\n<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>`);
}
// Atlas page furniture (breadcrumb, approval and references, contents, previous and next): tools/site/atlas-pages.mjs
{
  const regions = regionsFromIndex(rd("atlas/index.html"), fail);
  atlas.forEach((a, i) => {
    const f = `atlas/${a.slug}/index.html`;
    if (!exists(`/img/atlas-${a.slug}.webp`)) fail(`atlas/index.html: /img/atlas-${a.slug}.webp (the card picture) is missing`);
    out.set(f, atlasPage({ html: out.get(f) ?? rd(f), file: f, slug: a.slug, title: a.title, approved: a.approved, prev: atlas[i - 1], next: atlas[i + 1], region: regions[a.slug], splice, fail }));
  });
}
// Section pages: a CollectionPage or LearningResource that lists only live, listed pages.
const ldTag = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`;
const site = { "@type": "WebSite", name: "OrthoSG", url: `${SITE}/` };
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
}
{
  const f = "games/index.html", h = rd(f), desc = metaOf(h, /<meta name="description" content="([^"]+)"/);
  const ld = { "@context": "https://schema.org", "@type": "CollectionPage", url: `${SITE}/games`, name: "OrthoSG Arcade", description: desc, inLanguage: "en-GB", isAccessibleForFree: true, audience: learners, isPartOf: site,
    hasPart: games.map((g) => ({ "@type": "LearningResource", learningResourceType: "Game", name: g.name, url: `${SITE}/games/${g.slug}.html` })) };
  seoPage(f, h, `${card(h, { title: metaOf(h, /<title>([^<]+)<\/title>/), desc, url: `${SITE}/games` })}\n${ldTag(ld)}`);
}
{
  const f = "finals/index.html", h = rd(f);
  const ld = { "@context": "https://schema.org", "@type": "LearningResource", url: `${SITE}/finals`, name: metaOf(h, /<meta property="og:title" content="([^"]+)"/) || "Orthopaedic finals practice prompts",
    description: metaOf(h, /<meta name="description" content="([^"]+)"/), learningResourceType: "Practice prompts", educationalLevel: "Undergraduate medical", inLanguage: "en-GB", isAccessibleForFree: true, audience: learners, isPartOf: site };
  seoPage(f, h, ldTag(ld));
}
for (const g of games) {
  const f = `games/${g.slug}.html`, h = rd(f);
  const own = metaOf(h, /<meta name="description" content="([^"]+)"/);
  const desc = own || `${g.desc} A free paediatric orthopaedic practice game from the OrthoSG Arcade.`;
  seoPage(f, h, card(h, { title: metaOf(h, /<title>([^<]+)<\/title>/) || `${g.name} · OrthoSG Arcade`, desc, url: `${SITE}/games/${g.slug}.html`, needDesc: !own }));
}

// sitemap: home, every visible resource (the fellowship, viva, tools and lab pages included), About, Atlas pages, games and published literature issues
const smap = [["/", null], ...resources.map((r) => [r.href, null]), ["/about.html", null],
  ...atlas.map((a) => [a.href, iso(a.approved)]), ...games.map((g) => [`/games/${g.slug}.html`, null]),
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
// Every page except Home and About carries the shared header; all of them carry the exact banner.
// Literature pages are written by tools/literature/build.mjs from the same shell.mjs, so this only checks them.
const SKIP = new Set([".git", ".github", "node_modules", "tools", "content", "fellowship", "img", "fonts"]);
const htmlFiles = (dir = "") => readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((d) => {
  const rel = dir ? `${dir}/${d.name}` : d.name;
  if (d.isDirectory()) return SKIP.has(d.name) || d.name.startsWith(".") ? [] : htmlFiles(rel);
  return d.name.endsWith(".html") ? [rel] : [];
});
const SHELL_RE = /<header class="osg-shell">[\s\S]*?<\/header>/;
for (const f of htmlFiles().sort()) {
  let h = out.get(f) ?? rd(f);
  if (f === "index.html" || f === "about.html") { if (SHELL_RE.test(h)) fail(`${f}: keeps its own header`); }
  else {
    if ((h.match(/<header class="osg-shell">/g) ?? []).length !== 1) fail(`${f}: needs exactly one shared header (<header class="osg-shell">)`);
    const next = h.replace(SHELL_RE, shellHeader(sectionOf(f)));
    for (const a of SHELL_ASSETS) if (next.split(a).length !== 2) fail(`${f}: must load ${a} exactly once`);
    if (f.startsWith("literature/")) { if (next !== h) fail(`${f}: shared header out of date; run node tools/literature/build.mjs`); continue; }
    if (next !== h || out.has(f)) out.set(f, next);
    h = next;
  }
  if (!h.includes(BANNER)) fail(`${f}: the safety banner is missing or altered`);
}
for (const n of NAV) if (!exists(n.href)) fail(`nav points nowhere: ${n.href}`);


const drift = [];
for (const [f, s] of out) {
  if (CHECK) { if (!existsSync(join(ROOT, f)) || rd(f) !== s) drift.push(f); }
  else writeFileSync(join(ROOT, f), s);
}
if (drift.length) fail(`out of date: ${drift.join(", ")}. Run node tools/site/build.mjs and commit.`);
console.log(`${CHECK ? "check ok" : "built"}: ${[...out.keys()].join(", ")} | ${resources.length} resources, ${atlas.length} atlas pages, ${games.length} games, ${formats.length} finals formats, ${papers.length} papers, ${topics.length} topics, ${log.length} log entries`);
