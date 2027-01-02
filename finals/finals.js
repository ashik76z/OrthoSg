'use strict';
// /finals: a fixed topic choice fill the prompt; nothing typed on this page goes anywhere.
(() => {
  document.documentElement.classList.add('js');
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const panels = [...document.querySelectorAll('.fmt')];
  const topic = document.getElementById('topic');
  const status = document.getElementById('status'), copyBtn = document.getElementById('copy');
  // the last topic and the must-know filter are kept only while "Keep my progress" is ticked; otherwise nothing is stored
  const PREFS = ['osg-finals-topic', 'osg-finals-must'];
  const keeping = () => !!document.getElementById('keep-progress')?.checked;
  const store = (k, v) => { try { if (v === undefined) return keeping() ? localStorage.getItem(k) : null; if (keeping()) localStorage.setItem(k, v); } catch { return null; } };
  try { const on = localStorage.getItem('osg-finals-progress') !== null, box = document.getElementById('keep-progress'); if (box) box.checked = on; if (!on) PREFS.forEach((k) => localStorage.removeItem(k)); } catch {}

  // "Also on OrthoSG" links for the chosen topic's domain, from /finals/domains.js
  const links = document.getElementById('domain-links');
  const showLinks = () => {
    if (!links) return;
    const d = (window.FINALS_DOMAINS || []).find((x) => x.topics.includes(topic.value));
    links.replaceChildren();
    if (!d || !d.links.length) { links.hidden = true; return; }
    links.append(`Also on OrthoSG for ${d.title}: `);
    d.links.forEach((l, i) => {
      if (i) links.append(', ');
      const a = document.createElement('a'); a.href = l.href; a.textContent = `${l.label} (${l.kind})`; links.append(a);
    });
    links.hidden = false;
  };
  const fill = () => {
    document.querySelectorAll('[data-v="topic"]').forEach((s) => { s.textContent = topic.value; });
    showLinks();
  };
  const pick = (sel, saved) => { if (saved && [...sel.options].some((o) => o.value === saved)) sel.value = saved; };
  pick(topic, store('osg-finals-topic'));
  // a link may name a topic from the fixed list (e.g. from the homepage Daily Round): /finals?topic=Perthes+disease#viva
  pick(topic, new URLSearchParams(location.search).get('topic'));
  topic.addEventListener('change', () => { store('osg-finals-topic', topic.value); fill(); if (status) status.textContent = ''; });
  fill();

  // ---- priority tiers, progress and "suggest my next topic" ----
  // Tiers come from the original topic list. Progress is opt-in: nothing is kept unless "Keep my progress" is ticked,
  // and then only {topic: {on, conf, due}} in localStorage. Review spacing: not yet 1 day, shaky 3, secure 10.
  const D = window.FINALS_DOMAINS || [];
  const tierOf = (t) => { for (const d of D) if (d.tiers && d.tiers[t]) return d.tiers[t]; return null; };
  const cantMiss = (t) => D.some((d) => (d.cant_miss || []).includes(t));
  const SHORT = { 'must know, must see': 'must see', 'must know, good to see': 'must know', 'good to know': 'good to know' };
  const DUE = [1, 3, 10], CONF = ['not yet', 'shaky', 'secure'];
  const day = (n = 0) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const nice = (iso) => new Date(iso + 'T00:00:00+08:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Singapore' });
  const PKEY = 'osg-finals-progress';
  const keepBox = document.getElementById('keep-progress'), mustOnly = document.getElementById('must-only');
  const info = document.getElementById('t-info'), dom = document.getElementById('t-domain'), suggestBtn = document.getElementById('suggest');
  let prog = null;
  try { prog = JSON.parse(localStorage.getItem(PKEY) || 'null'); } catch {}
  const kept = !!prog; prog = prog || {};
  if (keepBox) keepBox.checked = kept;
  const persist = () => { try { if (keepBox && keepBox.checked) localStorage.setItem(PKEY, JSON.stringify(prog)); else localStorage.removeItem(PKEY); } catch {} };

  const rebuild = () => {
    if (!D.length || !mustOnly) return;
    const keep = topic.value, first = topic.options[0].cloneNode(true);
    topic.replaceChildren(first);
    D.forEach((d) => {
      const g = document.createElement('optgroup'); g.label = d.title;
      d.topics.filter((t) => !mustOnly.checked || d.tiers[t] !== 'good to know').forEach((t) => {
        const o = document.createElement('option'); o.value = t; o.dataset.tier = d.tiers[t]; o.textContent = `${t} · ${SHORT[d.tiers[t]]}${cantMiss(t) ? ' · can’t miss' : ''}`; g.append(o);
      });
      if (g.children.length) topic.append(g);
    });
    pick(topic, keep);
  };
  const describe = () => {
    if (!info) return;
    const t = topic.value, tier = tierOf(t), p = prog[t];
    showDue();
    if (!tier) { info.textContent = ''; if (dom) dom.textContent = ''; return; }
    let line = `OrthoSG study priority: ${tier}.${cantMiss(t) ? ' Editorial can’t-miss flag for safety-focused revision.' : ''}`;
    if (p) line += ` Last practised ${nice(p.on)}, felt ${CONF[p.conf]}; ${p.due <= day() ? 'due again now' : `revisit on ${nice(p.due)}`}.`;
    info.textContent = line;
    document.querySelectorAll('input[name="conf"]').forEach((r) => { r.checked = !!p && +r.value === p.conf; });
    const d = D.find((x) => x.topics.includes(t));
    if (dom && d) {
      const done = d.topics.filter((x) => prog[x]), due = done.filter((x) => prog[x].due <= day()).length;
      const left = d.topics.filter((x) => d.tiers[x] === 'must know, must see' && !prog[x]).length;
      dom.textContent = `${d.title}: ${done.length} of ${d.topics.length} topics practised, ${done.filter((x) => prog[x].conf === 2).length} secure, ${due} due. Must-see topics not yet practised: ${left}.`;
    }
  };
  // topics due today, each one tap away
  const dueBox = document.getElementById('t-due');
  function showDue() {
    if (!dueBox) return;
    const list = D.flatMap((d) => d.topics).filter((t) => prog[t] && prog[t].due <= day()).sort((a, b) => prog[a].due.localeCompare(prog[b].due));
    dueBox.replaceChildren();
    if (!list.length) return;
    dueBox.append(`Due for review (${list.length}): `);
    list.slice(0, 8).forEach((t) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = t; b.addEventListener('click', () => { topic.value = t; store('osg-finals-topic', t); fill(); describe(); }); dueBox.append(b, ' '); });
  }
  document.querySelectorAll('input[name="conf"]').forEach((r) => r.addEventListener('change', () => {
    const t = topic.value; if (!tierOf(t)) return;
    prog[t] = { on: day(), conf: +r.value, due: day(DUE[+r.value]) };
    persist(); describe();
  }));
  keepBox?.addEventListener('change', () => { if (keepBox.checked) { store('osg-finals-topic', topic.value); store('osg-finals-must', mustOnly?.checked ? '1' : '0'); } else { prog = {}; try { PREFS.forEach((k) => localStorage.removeItem(k)); } catch {} } persist(); describe(); });
  mustOnly?.addEventListener('change', () => { store('osg-finals-must', mustOnly.checked ? '1' : '0'); rebuild(); fill(); describe(); });
  // next topic: anything due first (earliest due), then unpractised topics by priority, current domain first
  const suggest = () => {
    const today = day(), all = D.flatMap((d) => d.topics.map((t) => [t, d]));
    const due = all.filter(([t]) => prog[t] && prog[t].due <= today).sort((a, b) => prog[a[0]].due.localeCompare(prog[b[0]].due) || prog[a[0]].conf - prog[b[0]].conf);
    if (due.length) return [due[0][0], 'due for review'];
    const cm = all.find(([t]) => cantMiss(t) && !prog[t]);
    if (cm) return [cm[0], 'OrthoSG can’t-miss topic not yet practised'];
    const cur = D.find((d) => d.topics.includes(topic.value));
    const ordered = cur ? [...all.filter(([, d]) => d === cur), ...all.filter(([, d]) => d !== cur)] : all;
    for (const tier of ['must know, must see', 'must know, good to see', 'good to know']) {
      if (mustOnly?.checked && tier === 'good to know') break;
      const next = ordered.find(([t, d]) => d.tiers[t] === tier && !prog[t]);
      if (next) return [next[0], `not yet practised, ${tier}`];
    }
    const shaky = all.filter(([t]) => prog[t]).sort((a, b) => prog[a[0]].conf - prog[b[0]].conf || prog[a[0]].due.localeCompare(prog[b[0]].due));
    return shaky.length ? [shaky[0][0], 'your least secure topic'] : [null, ''];
  };
  suggestBtn?.addEventListener('click', () => {
    const [t, why] = suggest(); if (!t) return;
    topic.value = t; store('osg-finals-topic', t); fill(); describe();
    if (status) status.textContent = `Suggested: ${t} (${why}).`;
  });
  if (mustOnly && store('osg-finals-must') === '1') { mustOnly.checked = true; rebuild(); fill(); }
  topic.addEventListener('change', describe);
  describe();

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
    if (status) status.textContent = ok ? `“${p.querySelector('h2').textContent}” prompt copied. Paste it into a new chat. After you have answered, record how secure you feel under Track this topic.` : 'Copy failed. Select the prompt text and copy it manually.';
  });
})();
