'use strict';
// OrthoSG homepage: the opening film and question, the Daily Round, and the "What brings you here" index.
// Uses window.OSG (/site-data.js) and window.OSGUI (/site.js). Without JavaScript every block is readable in place.
(() => {
  const OSG = window.OSG, UI = window.OSGUI;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // old links to the homepage finals trainer now open the full page
  const legacy = location.hash.match(/^#finals-(\w+)$/);
  if (legacy) { const map = { sprint: 'sprint', sba: 'sba', osce: 'exam', imaging: 'imaging', viva: 'viva', plan: 'plan' }; location.replace(`/finals#${map[legacy[1]] || 'sprint'}`); return; }

  // ---- the opening film and question (wording approved 16 Dec 2026) ----
  const filmEl = $('#film'), stage = $('#fig-stage'), fb = $('#qa-fb');
  const film = UI && UI.film(filmEl, stage);
  const FB = {
    mid: ['Correct.', 'In children aged 5 and over the line crosses the middle third. Under 5 it varies, and under 2 it often crosses the anterior third. Check you have a true lateral first.'],
    ant: ['Not on a normal film.', 'If the line misses the capitellum, the capitellum has shifted backwards. Look for an extension-type supracondylar fracture.'],
    post: ['Too far back.', 'From age 5 the line crosses the middle third. In younger children it can sit further forward, in the anterior third.'],
  };
  const opts = $$('.qa-opt');
  opts.forEach((b) => b.addEventListener('click', () => {
    const a = b.dataset.a, ok = a === 'mid';
    opts.forEach((x) => { const on = x === b; x.setAttribute('aria-pressed', on); x.classList.toggle('ok', on && ok); x.classList.toggle('no', on && !ok); });
    if (fb) {
      fb.className = `qa-fb ${ok ? 'ok' : 'no'}`; fb.textContent = '';
      const h = document.createElement('strong'); h.textContent = FB[a][0];
      const p = document.createElement('p'); p.textContent = `${FB[a][1]} The line is now drawn on the film.`;
      fb.append(h, p);
    }
    film?.line(true);
    filmEl?.classList.add('answered');
  }));

  // ---- the Daily Round: same for everyone, by Singapore calendar day (UTC+8, no daylight saving) ----
  const sgt = new Date(Date.now() + 8 * 3600e3);
  const day = Math.floor(sgt.getTime() / 864e5);
  const iso = sgt.toISOString().slice(0, 10);
  const D = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const dt = $('#round-date');
  if (dt) { dt.dateTime = iso; dt.textContent = `${D[sgt.getUTCDay()]} ${sgt.getUTCDate()} ${M[sgt.getUTCMonth()]}`; }

  const item = (kind) => $(`.rd[data-kind="${kind}"]`);
  const fill = (li, href, title, body) => {
    if (!li) return;
    const a = $('[data-f="link"]', li), t = $('[data-f="title"]', li) || a, b = $('[data-f="body"]', li);
    if (a && href) a.href = href;
    if (t && title) t.textContent = title;
    if (b && body) b.textContent = body;
  };
  if (OSG) {
    const v = OSG.viva[(day * 3 + 1) % OSG.viva.length];
    if (v) fill(item('viva'), v.href, `Spoken viva: ${v.topic}`);
  }
  // optional, this browser tab only: mark what you have opened today
  const KEY = `osg-round-${iso}`;
  const seen = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || '[]'); } catch { return []; } };
  const paint = () => { const s = seen(); $$('.rd').forEach((li) => { const on = s.includes(li.dataset.kind); li.classList.toggle('done', on); const d = $('[data-f="done"]', li); if (d) d.textContent = on ? 'Opened' : ''; }); };
  $$('.rd [data-f="link"]').forEach((a) => a.addEventListener('click', () => {
    const k = a.closest('.rd').dataset.kind, s = seen();
    if (!s.includes(k)) { s.push(k); try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch {} }
    paint();
  }));
  paint();
  const shareBtn = $('#round-share');
  if (shareBtn && UI) { shareBtn.hidden = false; shareBtn.addEventListener('click', () => UI.share('https://www.orthosg.org/#daily-round', 'The Daily Round on OrthoSG', $('#round-status'))); }

  // ---- what brings you here: a panel beside the list on wide screens, an accordion on narrow ones ----
  const list = $('#paths');
  if (list) {
    const wide = matchMedia('(min-width: 1001px)');
    const fine = matchMedia('(hover: hover) and (pointer: fine)');
    const rows = $$('.path', list).map((li) => {
      const a = $('.path-row', li), panel = $('.path-d', li);
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'path-row'; b.id = `${li.id}-btn`;
      b.setAttribute('aria-controls', panel.id); b.setAttribute('aria-expanded', 'false');
      b.append(...a.childNodes); a.replaceWith(b);
      panel.setAttribute('role', 'region'); panel.setAttribute('aria-labelledby', b.id);
      return { li, b, panel };
    });
    // wide screens: the open panel sits level with its own row (kept inside the list), so a lower row never opens a panel out of view
    const size = () => {
      const on = rows.find((r) => r.li.classList.contains('on'));
      const h = on && wide.matches ? on.panel.offsetHeight : 0;
      list.style.setProperty('--ph', `${h ? h + 30 : 0}px`);
      if (on) on.panel.style.setProperty('--pt', `${h ? Math.max(0, Math.min(on.li.offsetTop - 26, list.offsetHeight - h)) : 0}px`);
    };
    const show = (r, toggle) => {
      const closing = toggle && r.li.classList.contains('on') && !wide.matches;
      rows.forEach((x) => { const on = x === r && !closing; x.li.classList.toggle('on', on); x.b.setAttribute('aria-expanded', on); });
      size();
    };
    list.classList.add('enh');
    rows.forEach((r) => {
      r.b.addEventListener('click', () => show(r, true));
      r.b.addEventListener('focus', () => { if (wide.matches) show(r); });
      let t; r.b.addEventListener('pointerenter', () => { if (wide.matches && fine.matches) { t = setTimeout(() => show(r), 90); } });
      r.b.addEventListener('pointerleave', () => clearTimeout(t));
    });
    show(rows[0]);
    addEventListener('resize', size, { passive: true });
    $$('img', list).forEach((i) => i.addEventListener('load', size));
    const hash = location.hash.match(/^#path-(\w+)$/);
    if (hash) { const r = rows.find((x) => x.li.id === `path-${hash[1]}`); if (r) show(r); }
  }
})();

// Offline copy of the live home and Finals pages (see /sw.js).
(() => {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  if (!document.querySelector('link[rel="manifest"]')) { const l = document.createElement('link'); l.rel = 'manifest'; l.href = '/manifest.webmanifest'; document.head.appendChild(l); }
  addEventListener('load', () => { navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {}); });
})();
