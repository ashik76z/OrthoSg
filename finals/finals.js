'use strict';
// /finals: fixed topic and stage choices fill the prompt; nothing typed on this page goes anywhere.
(() => {
  document.documentElement.classList.add('js');
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const panels = [...document.querySelectorAll('.fmt')];
  const topic = document.getElementById('topic'), level = document.getElementById('level');
  const status = document.getElementById('status'), copyBtn = document.getElementById('copy');
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } };

  const fill = () => {
    document.querySelectorAll('[data-v="topic"]').forEach((s) => { s.textContent = topic.value; });
    document.querySelectorAll('[data-v="level"]').forEach((s) => { s.textContent = level.value; });
  };
  const pick = (sel, saved) => { if (saved && [...sel.options].some((o) => o.value === saved)) sel.value = saved; };
  pick(topic, store('osg-finals-topic')); pick(level, store('osg-finals-level'));
  topic.addEventListener('change', () => { store('osg-finals-topic', topic.value); fill(); if (status) status.textContent = ''; });
  level.addEventListener('change', () => { store('osg-finals-level', level.value); fill(); if (status) status.textContent = ''; });
  fill();

  const select = (tab, focus) => {
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1;
      const p = document.getElementById(t.getAttribute('aria-controls'));
      if (on) p.removeAttribute('data-hide'); else p.setAttribute('data-hide', '');
    });
    if (focus) tab.focus();
    if (status) status.textContent = '';
    history.replaceState(null, '', `#${tab.id.slice(2)}`);
  };
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab, false));
    tab.addEventListener('keydown', (e) => {
      let j = null;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') j = (i + 1) % tabs.length;
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') j = 0; else if (e.key === 'End') j = tabs.length - 1;
      if (j !== null) { e.preventDefault(); select(tabs[j], true); }
    });
  });
  const deep = document.getElementById(`t-${location.hash.slice(1)}`);
  if (deep) select(deep, false);

  const current = () => panels.find((p) => !p.hasAttribute('data-hide'));
  const text = (p) => p.querySelector('.prompt').innerText.replace(/\n{3,}/g, '\n\n').trim();
  async function copy(t) {
    try { await navigator.clipboard.writeText(t); return true; }
    catch {
      const ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.append(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} ta.remove(); return ok;
    }
  }
  copyBtn?.addEventListener('click', async () => {
    const p = current(); const ok = await copy(text(p));
    copyBtn.textContent = ok ? 'Copied' : 'Copy failed';
    setTimeout(() => { copyBtn.textContent = 'Copy prompt'; }, 1800);
    if (status) status.textContent = ok ? `“${p.querySelector('h2').textContent}” prompt copied. Paste it into a new chat.` : 'Copy failed. Select the prompt text and copy it manually.';
  });
})();
