'use strict';
// Atlas topic pages: marks the current section in "On this page", and, only if the visitor ticked
// "Mark the pages I have opened" on /atlas, adds this page to that list in this browser's localStorage.
// Nothing is sent anywhere.
(() => {
  const slug = location.pathname.replace(/\/index\.html$/, '').replace(/\/$/, '').split('/').pop();
  try {
    const KEY = 'osg-atlas-seen', s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (Array.isArray(s) && slug && !s.includes(slug)) localStorage.setItem(KEY, JSON.stringify([...s, slug]));
  } catch { /* storage off: nothing to mark */ }

  // A source link or deep link opens the corresponding reference disclosure.
  const revealReference = () => { if (location.hash === '#refs') { const d = document.getElementById('refs')?.closest('details'); if (d) d.open = true; } };
  revealReference();
  window.addEventListener('hashchange', revealReference);
  document.querySelectorAll('a[href="#refs"]').forEach(a => a.addEventListener('click', () => { const d = document.getElementById('refs')?.closest('details'); if (d) d.open = true; }));
  const links = [...document.querySelectorAll('.toc a[href^="#"]')];
  if (!links.length || !('IntersectionObserver' in window)) return;
  const byId = new Map(links.map((a) => [a.getAttribute('href').slice(1), a]));
  const heads = [...byId.keys()].map((id) => document.getElementById(id)).filter(Boolean);
  const vis = new Set();
  const mark = () => {
    let cur = heads.find((h) => vis.has(h)) ?? heads.filter((h) => h.getBoundingClientRect().top < 120).pop();
    links.forEach((a) => a.removeAttribute('aria-current'));
    if (cur) byId.get(cur.id).setAttribute('aria-current', 'true');
  };
  const io = new IntersectionObserver((es) => { es.forEach((e) => (e.isIntersecting ? vis.add(e.target) : vis.delete(e.target))); mark(); }, { rootMargin: '-15% 0px -60% 0px' });
  heads.forEach((h) => io.observe(h));
})();
