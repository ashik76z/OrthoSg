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
