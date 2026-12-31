// OrthoSG shared shell markup. One source for the safety banner, the main navigation and the search button,
// used by tools/site/build.mjs for every public page. Navigation entries live in content/site/registry.json ("nav").
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const BANNER = "Educational simulation tool only. Not for clinical diagnosis or patient care. Do not enter identifiable patient data.";
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export const NAV = (() => {
  const nav = JSON.parse(readFileSync(join(ROOT, "content/site/registry.json"), "utf8")).nav;
  if (!Array.isArray(nav) || nav.length < 2) throw new Error("registry.json: nav must list the main sections");
  for (const n of nav) {
    if (!n.label || !/^\/[a-z0-9./-]*$/.test(n.href ?? "")) throw new Error(`registry.json nav: bad entry ${JSON.stringify(n)}`);
  }
  return nav;
})();

// the nav section a page belongs to: "research/index.html" -> "/research"
// pages served under another path by a vercel.json rewrite count under that path: "calc/index.html" -> "/tools"
const SERVED_AS = Object.fromEntries((JSON.parse(readFileSync(join(ROOT, "vercel.json"), "utf8")).rewrites ?? []).map((r) => [r.destination.replace(/^\/+/, ""), r.source.replace(/\/$/, "")]));
export const sectionOf = (file) => {
  const p = SERVED_AS[file.replace(/^\/+/, "")] ?? "/" + file.replace(/^\/+/, "").replace(/(^|\/)index\.html$/, "").replace(/\/$/, "");
  return NAV.find((n) => { const href = n.href.replace(/\/$/, ""); return p === href || p.startsWith(href.replace(/\.html$/, "") + "/"); })?.href ?? null;
};

const SEARCH_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
export const SEARCH_BUTTON = (cls) => `<button type="button" class="${cls}" aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K">${SEARCH_ICON}<span class="find-l">Search</span><kbd class="find-k" aria-hidden="true">Ctrl K</kbd></button>`;

// a link off the site carries rel, as elsewhere
export const EXT = (href) => (/^https?:/.test(href) ? ' rel="noopener noreferrer"' : "");

// the shared header for every section page
export const shellHeader = (current) => `<header class="osg-shell">
  <p class="osg-banner">${BANNER}</p>
  <div class="osg-bar">
    <a class="osg-brand" href="/" aria-label="OrthoSG home">ortho<span>SG</span></a>
    <button type="button" class="osg-toggle" aria-expanded="false" aria-controls="osg-nav" aria-label="Menu"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 7h18M3 12h18M3 17h18"/></svg></button>
    <nav class="osg-nav" aria-label="Main" id="osg-nav">${NAV.map((n) => `<a href="${esc(n.href)}"${n.href === current ? ' aria-current="page"' : ""}>${esc(n.label)}</a>`).join("")}</nav>
    ${SEARCH_BUTTON("find osg-find")}
  </div>
</header>`;

// one footer for every public page: the learning sections, the policy, how to share feedback or report an error, and the exact banner
export const shellFooterFor = (file = "") => {
  const reg = JSON.parse(readFileSync(join(ROOT, "content/site/registry.json"), "utf8"));
  const learn = [...NAV.filter((n) => n.href !== "/about.html"), ...reg.resources.filter((r) => r.visible !== false && !NAV.some((n) => n.href === r.href)).map((r) => ({ label: r.title, href: r.href }))];
  return `<footer class="osg-foot" id="site-foot">
  <div class="osg-foot-in">
    <div class="osg-foot-cols">
      <nav class="osg-foot-learn" aria-label="Learning sections">
        <h2>Learn</h2>
        <ul>${learn.map((n) => `<li><a href="${esc(n.href)}">${esc(n.label)}</a></li>`).join("")}</ul>
      </nav>
      <nav aria-label="About OrthoSG">
        <h2>About</h2>
        <ul><li><a href="/about.html#ch3">Who is responsible</a></li><li><a href="/about.html#ch6">How content is checked</a></li><li><a href="/about.html#privacy-title">Privacy</a></li><li><a href="/about.html#ch7">Recent changes</a></li></ul>
      </nav>
      <div>
        <h2>Use with care</h2>
        <p class="safety">${BANNER}</p>
        <a class="osg-fix" href="${esc(reg.feedback.pageForms?.[file] ?? reg.feedback.form)}" rel="noopener noreferrer">Share feedback or report an error</a>
      </div>
    </div>
    <div class="osg-foot-base">
      <a class="osg-brand" href="/" aria-label="OrthoSG home">ortho<span>SG</span></a>
      <p>&copy; 2027 OrthoSG. Edited by ${esc(reg.entity.editor.name)}. Not affiliated with or endorsed by any institution.</p>
    </div>
  </div>
</footer>`;
};
export const shellFooter = shellFooterFor();

// a lesson that crosses sections (registry "lesson"): the same ordered steps on each page that carries one
export const LESSON = JSON.parse(readFileSync(join(ROOT, "content/site/registry.json"), "utf8")).lesson;
export const lessonRoute = (file) => {
  const at = LESSON.steps.findIndex((s) => s.file === file);
  if (at < 0) return null;
  const drill = LESSON.steps[at].href.split("#")[1]; // the drill this step opens, so the page can offer the next step when it is finished
  return `<nav class="osg-route" aria-labelledby="osg-route-h"${drill ? ` data-from="${esc(drill)}"` : ""}${LESSON.steps[at].card ? ` data-card="${esc(LESSON.steps[at].card)}" hidden` : ""}>
  <div class="osg-route-in">
    <h2 id="osg-route-h">${esc(LESSON.title)}</h2>
    <p>Step ${at + 1} of ${LESSON.steps.length}.${LESSON.steps[at + 1] ? ` Next: ${esc(LESSON.steps[at + 1].kind.toLowerCase())}.` : ""}</p>
    <ol>${LESSON.steps.map((s, i) => `<li${i === at ? ' aria-current="step"' : i === at + 1 ? ' class="next"' : ""}><small>${i + 1} ${esc(s.kind)}</small>${i === at ? `<b>${esc(s.label)}</b>` : `<a href="${esc(s.href)}"${EXT(s.href)}>${esc(s.label)}</a>`}</li>`).join("")}</ol>${LESSON.hub ? `
    <p class="osg-route-hub"><a href="${esc(LESSON.hub)}">Lesson overview, progress and tutor view</a></p>` : ""}
  </div>
</nav>`;
};

// assets every shell page loads, once each
export const SHELL_ASSETS = ['<link rel="stylesheet" href="/tokens.css">', '<link rel="stylesheet" href="/shell.css">', '<link rel="stylesheet" href="/search.css">', '<link rel="stylesheet" href="/ui.css">', '<script src="/shell.js" defer></script>', '<script src="/search.js" defer></script>'];
