'use strict';
// OrthoSG shared shell: compact menu below 700 px. Without JavaScript the nav stays visible and scrolls.
(() => {
  const shell = document.querySelector('.osg-shell');
  const btn = shell && shell.querySelector('.osg-toggle');
  if (!shell) return;
  // expose the shell height so section headers and sticky asides sit below it
  const h = () => document.documentElement.style.setProperty('--osg-h', `${shell.offsetHeight}px`);
  h(); addEventListener('resize', h);
  if (!btn) return;
  shell.classList.add('osg-js');
  const set = (open) => {
    shell.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', open);
    btn.setAttribute('aria-label', open ? 'Close menu' : 'Menu');
  };
  btn.addEventListener('click', () => set(!shell.classList.contains('open')));
  new ResizeObserver(h).observe(shell);
  shell.querySelectorAll('.osg-nav a').forEach((a) => a.addEventListener('click', () => set(false)));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && shell.classList.contains('open')) { set(false); btn.focus(); }
  });
})();

// Offline copy of the live Atlas and Finals pages (see /sw.js). Off on pages not served over https or localhost.
(() => {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  if (!document.querySelector('link[rel="manifest"]')) { const l = document.createElement('link'); l.rel = 'manifest'; l.href = '/manifest.webmanifest'; document.head.appendChild(l); }
  addEventListener('load', () => { navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {}); });
})();

// Clinical review dates: once the date has passed in Singapore, the page itself says its review is overdue.
window.OSG_REVIEW = (() => {
  const overdue = (iso, now = Date.now()) => new Date(now + 288e5).toISOString().slice(0, 10) > iso;
  return { overdue };
})();
document.querySelectorAll('[data-review-by]').forEach((e) => {
  if (!window.OSG_REVIEW.overdue(e.dataset.reviewBy)) return;
  e.classList.add('late');
  e.textContent = e.textContent.replace('Review due by', 'Review overdue since').replace(/\.$/, '. Check current guidance before relying on this page.');
});
