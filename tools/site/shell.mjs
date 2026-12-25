// OrthoSG shared shell markup. One source for the safety banner, the main navigation and the search button,
// used by tools/site/build.mjs (Atlas, Arcade, Finals, Research, 404, plus the Home and About nav) and by
// tools/literature/lib.mjs (Literature pages). Navigation entries live in content/site/registry.json ("nav").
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

// the nav section a page belongs to: "/atlas/scfe/index.html" -> "/atlas", "games/x.html" -> "/games"
// pages served under another path by a vercel.json rewrite count under that path: "calc/index.html" -> "/tools"
const SERVED_AS = Object.fromEntries((JSON.parse(readFileSync(join(ROOT, "vercel.json"), "utf8")).rewrites ?? []).map((r) => [r.destination.replace(/^\/+/, ""), r.source.replace(/\/$/, "")]));
export const sectionOf = (file) => {
  const p = SERVED_AS[file.replace(/^\/+/, "")] ?? "/" + file.replace(/^\/+/, "").replace(/(^|\/)index\.html$/, "").replace(/\/$/, "");
  return NAV.find((n) => p === n.href || p.startsWith(n.href.replace(/\.html$/, "") + "/"))?.href ?? null;
};

const SEARCH_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
export const SEARCH_BUTTON = (cls) => `<button type="button" class="${cls}" aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K">${SEARCH_ICON}<span class="find-l">Search</span><kbd class="find-k" aria-hidden="true">Ctrl K</kbd></button>`;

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

// the links inside the Home and About header (their own styling, same entries)
export const homeNavLinks = (current) => NAV.map((n) => `      <a href="${esc(n.href)}"${n.href === "/about.html" ? ' class="nav-about"' : ""}${n.href === current ? ' aria-current="page"' : ""}>${esc(n.label)}</a>`).join("\n");

// assets every shell page loads, once each
export const SHELL_ASSETS = ['<link rel="stylesheet" href="/shell.css">', '<link rel="stylesheet" href="/search.css">', '<link rel="stylesheet" href="/ui.css">', '<script src="/shell.js" defer></script>', '<script src="/search.js" defer></script>', '<script src="/ui.js" defer></script>'];
