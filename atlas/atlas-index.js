'use strict';
// Atlas index: region filter (also from the address, e.g. /atlas#hip) and an opt-in "opened" mark.
// The mark lives in this browser's localStorage under "osg-atlas-seen" only after the visitor ticks the box.
// Nothing is sent anywhere. Without JavaScript every card shows and the controls stay hidden.
(() => {
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  // Open the exact topic when linked from search, without recording learner progress.
  const openPathway = () => {
    const slug = location.hash.slice(1);
    if (slug !== "pathways" && !slug.startsWith("pathway-")) return;
    const section = document.getElementById("pathways");
    const target = document.getElementById(slug);
    if (!section || !target || !section.contains(target)) return;
    section.open = true;
    if (target !== section) target.open = true;
    target.scrollIntoView({block:"start",behavior:"auto"});
  };
  openPathway();
  addEventListener("hashchange",openPathway);
  const cards = $$('.cards > li');
  const bar = document.querySelector('.filt');
  const st = bar && bar.querySelector('.filt-st');
  if (!cards.length || !bar) return;

  // counts come from the cards, so a new page needs no edit here
  const count = (f) => cards.filter((li) => f === 'all' || li.dataset.region === f).length;
  $$('button', bar).forEach((b) => { const n = b.querySelector('.n'); if (n) n.textContent = count(b.dataset.f); });

  const apply = (f, announce) => {
    if (!$$('button', bar).some((b) => b.dataset.f === f)) f = 'all';
    $$('button', bar).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.f === f)));
    cards.forEach((li) => { li.hidden = !(f === 'all' || li.dataset.region === f); });
    if (announce && st) {
      const label = bar.querySelector(`[data-f="${f}"]`).firstChild.textContent.trim();
      st.textContent = f === 'all' ? `Showing all ${count('all')} pages` : `Showing ${count(f)} ${label.toLowerCase()} ${count(f) === 1 ? 'page' : 'pages'}`;
    }
  };
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-f]'); if (!b) return;
    apply(b.dataset.f, true);
    history.replaceState(null, '', b.dataset.f === 'all' ? location.pathname : `#${b.dataset.f}`);
  });
  bar.hidden = false;
  apply(location.hash.slice(1) || 'all', false);
  addEventListener('hashchange', () => apply(location.hash.slice(1) || 'all', true));

  // opt-in "opened" marks
  const KEY = 'osg-atlas-seen';
  const mem = document.querySelector('.mem'), box = document.getElementById('mem');
  let store = null;
  try { store = window.localStorage; store.getItem(KEY); } catch { store = null; }
  if (!store || !mem || !box) return;
  const seen = () => { try { return JSON.parse(store.getItem(KEY) || 'null'); } catch { return null; } };
  const paint = () => {
    const s = seen();
    box.checked = Array.isArray(s);
    cards.forEach((li) => {
      const slug = li.querySelector('a').getAttribute('href').split('/').pop();
      const on = Array.isArray(s) && s.includes(slug);
      li.querySelector('.seen').hidden = !on;
      li.classList.toggle('is-seen', on);
    });
    // "carry on": the last page opened, or the first not yet opened
    const cont = document.querySelector('.cont');
    if (cont) {
      const link = (li) => li.querySelector('a');
      const name = (li) => li.querySelector('h2').textContent;
      const last = Array.isArray(s) && s.length ? cards.find((li) => link(li).getAttribute('href') === `/atlas/${s[s.length - 1]}`) : null;
      const fresh = Array.isArray(s) ? cards.find((li) => !s.includes(link(li).getAttribute('href').split('/').pop())) : null;
      cont.textContent = '';
      if (last) { cont.append('Last opened: '); const a = document.createElement('a'); a.href = link(last).getAttribute('href'); a.textContent = name(last); cont.append(a); }
      if (fresh) { cont.append(last ? ' · Not yet opened: ' : 'Start with: '); const a = document.createElement('a'); a.href = link(fresh).getAttribute('href'); a.textContent = name(fresh); cont.append(a); }
      cont.hidden = !(last || fresh) || !Array.isArray(s);
    }
  };
  box.addEventListener('change', () => { if (box.checked) store.setItem(KEY, '[]'); else store.removeItem(KEY); paint(); });
  mem.hidden = false;
  paint();
})();
