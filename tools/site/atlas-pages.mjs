// Atlas page furniture, generated from what each page already says, so nothing is typed twice:
//   site:crumbs  breadcrumb Atlas > region > page (region from the data-region of the card on /atlas)
//   site:trust   approval, reference count and 3D anatomy link in the page's own fact list
//   site:toc     "On this page" contents (from the page's own h2 headings, which get stable ids)
//   site:approval the approval sentence, from content/site/approvals.json
//   site:pn      previous and next page, in /atlas order
// Adds no clinical content. Used by tools/site/build.mjs; --check fails if a page drifts from this.
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const dec = (s) => String(s).replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
export const REGIONS = { body: "Whole body", elbow: "Elbow", physis: "Growth plate", hip: "Hip", knee: "Knee", foot: "Foot and ankle", spine: "Spine", shoulder: "Shoulder", wrist: "Wrist and hand" };
// the 3D anatomy region each page links to: [region of /atlas/anatomy, words of the link]
const IN_3D = { elbow: ["elbow", "See the adult elbow"], physis: ["whole", "See the adult skeleton"], hip: ["hip", "See the adult hip"], knee: ["knee", "See the adult knee"], foot: ["foot", "See the adult foot and ankle"], spine: ["spine", "See the adult spine"], shoulder: ["shoulder", "See the adult shoulder"], wrist: ["hand", "See the adult wrist and hand"] };
const slugify = (t) => dec(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);

// stable ids on the article's h2 headings (the visually hidden stage heading keeps its own); also feeds search
export const articleIds = (html, file, fail) => {
  const art = html.match(/<article[\s\S]*?<\/article>/);
  if (!art) fail(`${file}: no <article>`);
  const used = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  let a = art[0].replace(/<h2>References<\/h2>/, '<h2 id="refs">References</h2>');
  a = a.replace(/<h2>([^<]+)<\/h2>/g, (_, t) => {
    let id = slugify(t), i = 2;
    while (used.has(id)) id = `${slugify(t)}-${i++}`;
    used.add(id);
    return `<h2 id="${id}">${t}</h2>`;
  });
  const heads = [...a.matchAll(/<h2 id="([^"]+)">([^<]+)<\/h2>/g)].map((m) => ({ id: m[1], t: m[2] }));
  return { html: html.replace(art[0], a), heads };
};

// region of every card on /atlas, by slug
export const regionsFromIndex = (indexHtml, fail) => {
  const out = {};
  for (const m of indexHtml.matchAll(/<li data-region="([a-z-]+)"><a href="\/atlas\/([a-z0-9-]+)">/g)) {
    if (!REGIONS[m[1]]) fail(`atlas/index.html: unknown region "${m[1]}" (known: ${Object.keys(REGIONS).join(", ")})`);
    out[m[2]] = m[1];
  }
  return out;
};

export const atlasPage = ({ html, file, slug, title, approved, approval = "", prev, next, region, splice, fail }) => {
  let h = html;
  if (!region) fail(`${file}: its card on /atlas has no data-region`);
  if (!new RegExp(`<h1><span class="h1-t">${title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}</span> `).test(h))
    fail(`${file}: the h1 must open with <span class="h1-t">${title}</span> so the heading names the topic as search and the tab do`);
  if (!h.includes('<script src="/atlas/atlas-page.js" defer></script>')) fail(`${file}: must load /atlas/atlas-page.js`);

  const { html: withIds, heads } = articleIds(h, file, fail);
  h = withIds;
  const a = h.match(/<article[\s\S]*?<\/article>/)[0];
  if (heads.length < 2) fail(`${file}: fewer than two section headings`);
  const nrefs = ((a.match(/<ol class="refs">([\s\S]*?)<\/ol>/) ?? [])[1] ?? "").split("<li").length - 1;
  if (!nrefs || !heads.some((x) => x.id === "refs")) fail(`${file}: needs a References heading and an <ol class="refs"> list`);

  const ld = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
    { "@type": "ListItem", position: 1, name: "Atlas", item: "https://www.orthosg.org/atlas" },
    { "@type": "ListItem", position: 2, name: REGIONS[region], item: `https://www.orthosg.org/atlas#${region}` },
    { "@type": "ListItem", position: 3, name: dec(title), item: `https://www.orthosg.org/atlas/${slug}` }] };
  const crumbs = `      <nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="/atlas">Atlas</a></li><li><a href="/atlas#${region}">${esc(REGIONS[region])}</a></li><li><span aria-current="page">${esc(dec(title))}</span></li></ol></nav>
      <script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>`;
  const trust = `      <dt>Review</dt><dd>${approved ? `Approved by A/Prof Mohd Ashik on ${esc(approved)}` : "Clinical review pending for this revision"} · <a href="/about.html#ch6">how pages are checked</a></dd>
      <dt>References</dt><dd><a href="#refs">${nrefs} ${nrefs === 1 ? "source" : "sources"}, listed below</a></dd>${IN_3D[region] ? `
      <dt>3D anatomy</dt><dd><a href="/atlas/anatomy?r=${IN_3D[region][0]}">${IN_3D[region][1]} in 3D</a></dd>` : ""}`;
  const toc = `    <nav class="toc" aria-label="On this page"><h3>On this page</h3><ol>${heads.map((x) => `<li><a href="#${x.id}">${x.t}</a></li>`).join("")}</ol></nav>`;
  const pn = `  <nav class="pn" aria-label="More Atlas pages">${prev ? `<a class="pn-p" href="/atlas/${prev.slug}" rel="prev"><span>Previous</span>${esc(dec(prev.title))}</a>` : "<span></span>"}${next ? `<a class="pn-n" href="/atlas/${next.slug}" rel="next"><span>Next</span>${esc(dec(next.title))}</a>` : `<a class="pn-n" href="/atlas"><span>Back to</span>All Atlas pages</a>`}</nav>`;
  h = splice(h, "crumbs", crumbs, file);
  h = splice(h, "trust", trust, file);
  h = splice(h, "approval", `    <p class="osg-review">${approval}</p>`, file);
  h = splice(h, "toc", toc, file);
  h = splice(h, "pn", pn, file);
  return h;
};

// the facts line on each /atlas card, from the page itself: reading time, interactive, self-test, approval date
export const atlasCards = (indexHtml, pages, fail) => indexHtml.replace(/(<li data-region="[a-z-]+"><a href="\/atlas\/([a-z0-9-]+)">[\s\S]*?)<span class="card-m">[\s\S]*?<\/span><\/span><\/div><\/a><\/li>/g, (_, head, slug) => {
  const p = pages[slug] ?? fail(`atlas/index.html: card for ${slug} has no page`);
  const mins = (p.html.match(/<dt>Reading time<\/dt><dd>(\d+) minutes?<\/dd>/) ?? fail(`atlas/${slug}: no "Reading time" fact`))[1];
  const check = /<h2 id="check">/.test(p.html);
  const bits = [`<span>${mins} min</span>`, "<span>Interactive</span>", check ? '<span class="chk">Check yourself</span>' : "", `<span>${p.approved ? `Approved ${esc(p.approved)}` : "Review pending"}</span>`, '<span class="seen" hidden>Opened</span>'].filter(Boolean);
  return `${head}<span class="card-m">${bits.join("")}</span></div></a></li>`;
});
