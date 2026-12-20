'use strict';
// OrthoSG "My weak spots" page. Opt-in; ids and dates only; nothing leaves the browser unless the learner copies it.
(function () {
  const W = window.OSG_WEAK, C = window.OSG_WEAK_CAT; if (!W || !C) return;
  const $ = (id) => document.getElementById(id);
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  let ls = null; try { ls = window.localStorage; } catch (e) { ls = null; }
  const st = W.store(ls || { getItem: () => null, setItem() { throw new Error('off'); }, removeItem() {} });
  let list = st.load();
  const day = () => W.today();
  const label = (r) => (C.get(r) || {}).label || r.id;
  const KIND = { viva: 'Viva card', tool: 'Calculator', drill: 'Line drill', sim: 'Simulator', finals: 'Finals topic' };
  const commit = () => { st.save(list); render(); };
  const say = (t) => { $('ws-msg').textContent = t; };

  function row(r, actions) {
    const li = mk('li', 'ws-row'), c = C.get(r);
    const name = c ? mk('a', 'ws-name', c.label) : mk('span', 'ws-name', r.id);
    if (c) name.href = c.href;
    li.append(mk('span', 'ws-kind', KIND[r.kind] || r.kind), name);
    if (c && c.draft) li.append(mk('span', 'ws-draft', 'draft page'));
    const box = mk('span', 'ws-acts'); actions.forEach((a) => box.append(a)); li.append(box);
    return li;
  }
  const btn = (text, fn, cls = 'ws-btn alt') => { const b = mk('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; };

  function render() {
    const on = st.optedIn();
    $('ws-off').hidden = on; $('ws-on').hidden = !on;
    const shared = W.fromParam(new URLSearchParams(location.search).get('w') || '');
    $('ws-shared').hidden = shared.length === 0;
    if (shared.length) {
      $('ws-shared-n').textContent = String(shared.length);
      const ul = $('ws-shared-list'); ul.replaceChildren(...shared.map((r) => row(r, [])));
    }
    if (!on) return;
    const d = day(), dueList = W.due(list, d);
    $('ws-count').textContent = list.length ? `${list.length} flagged, ${dueList.length} due today.` : 'Nothing flagged yet.';
    $('ws-due').replaceChildren(...dueList.map((r) => row(r, [
      btn('Got it', () => { list = W.review(list, r, true, d); commit(); say(`${label(r)}: next review in a few days.`); }),
      btn('Still weak', () => { list = W.review(list, r, false, d); commit(); say(`${label(r)}: back to tomorrow.`); }),
    ])));
    const later = list.filter((e) => e.due > d);
    $('ws-later').replaceChildren(...later.map((r) => row(r, [mk('span', 'ws-when', 'next ' + r.due), btn('Remove', () => { list = W.remove(list, r); commit(); })])));
    const flagged = new Set(list.map((e) => e.kind + ':' + e.id));
    const groups = ['viva', 'tool', 'drill', 'sim'].map((k) => {
      const sec = mk('details', 'ws-group'); sec.append(mk('summary', null, KIND[k] + 's'));
      const ul = mk('ul', 'ws-list');
      C.items.filter((i) => i.kind === k).forEach((i) => ul.append(row(i, [flagged.has(k + ':' + i.id) ? mk('span', 'ws-when', 'flagged') : btn('Flag', () => { list = W.flag(list, i, day()); commit(); say(`${i.label} flagged.`); })])));
      sec.append(ul); return sec;
    });
    $('ws-cat').replaceChildren(...groups);
  }

  async function copy(text, done) {
    try { await navigator.clipboard.writeText(text); say(done); }
    catch (e) { const pre = $('ws-export'); pre.hidden = false; pre.textContent = text; say('Copying is blocked here, so the text is shown below to select and copy.'); }
  }

  function init() {
    $('ws-optin').addEventListener('click', () => { st.optIn(); if (!st.optedIn()) { say('This browser is blocking storage, so weak spots cannot be kept here.'); return; } list = st.load(); render(); say('Weak spots are on for this browser only.'); });
    $('ws-add-shared').addEventListener('click', () => {
      if (!st.optedIn()) st.optIn();
      if (!st.optedIn()) { say('This browser is blocking storage, so the shared topics cannot be kept.'); return; }
      const d = day(); W.fromParam(new URLSearchParams(location.search).get('w') || '').forEach((r) => { if (!list.some((e) => e.kind === r.kind && e.id === r.id)) list = W.flag(list, r, d); });
      commit(); say('Shared topics added.');
    });
    $('ws-copy-md').addEventListener('click', () => copy(W.toMarkdown(list, label, day()), 'Study plan copied.'));
    $('ws-copy-link').addEventListener('click', () => copy(location.origin + location.pathname + '?w=' + encodeURIComponent(W.toParam(list)), 'Share link copied. It lists topics only.'));
    $('ws-forget').addEventListener('click', () => { st.forget(); list = []; render(); say('Everything on this page is cleared from this browser.'); });
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
