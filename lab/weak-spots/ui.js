'use strict';
// OrthoSG "My weak spots" page. Opt-in; ids, memory estimates and dates only; nothing leaves the browser unless the
// learner copies it or downloads a backup file.
(function () {
  const W = window.OSG_WEAK, C = window.OSG_WEAK_CAT; if (!W || !C) return;
  // the visit count gets this page's address only: a share link lists topics, so that part is cut off first
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  window.va('beforeSend', (e) => ({ ...e, url: e.url.split(/[?#]/)[0] }));
  const $ = (id) => document.getElementById(id);
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  let ls = null; try { ls = window.localStorage; } catch (e) { ls = null; }
  const st = W.store(ls || { getItem: () => null, setItem() { throw new Error('off'); }, removeItem() {} });
  // a calculator or simulator that has left the site drops out of saved lists, backups and shared links
  const live = (r) => !['tool', 'sim'].includes(r.kind) || !!C.get(r);
  const listed = (x) => ({ ...x, items: x.items.filter(live) });
  const load = () => listed(st.load());
  let state = load(), showAll = false, query = '';
  const day = () => W.today();
  const label = (r) => (C.get(r) || {}).label || r.id;
  const KIND = { viva: 'Viva card', tool: 'Calculator', drill: 'Line drill', sim: 'Simulator', finals: 'Finals topic' };
  const STATE = { new: 'New', learning: 'Learning', steady: 'Steady', secure: 'Secure' };
  const MEANS = { 1: 'could not do it', 2: 'did it, but slowly or with a mistake', 3: 'did it correctly', 4: 'did it quickly and was sure' };
  const commit = () => { st.save(state); render(); };
  const say = (t) => { $('ws-msg').textContent = t; };
  const pct = (x) => Math.round(x * 100) + '%';
  const span = (n) => (n < 14 ? n + (n === 1 ? ' day' : ' days') : n < 60 ? Math.round(n / 7) + ' wk' : n < 365 ? Math.round(n / 30) + ' mo' : Math.round(n / 365) + ' yr');
  const nice = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const btn = (text, fn, cls = 'ws-btn alt', aria) => { const b = mk('button', cls, text); b.type = 'button'; if (aria) b.setAttribute('aria-label', aria); b.addEventListener('click', fn); return b; };

  function name(r) {
    const c = C.get(r);
    const n = c ? mk('a', 'ws-name', c.label) : mk('span', 'ws-name', r.id);
    if (c) n.href = c.href;
    return n;
  }
  function row(r, actions, extra) {
    const li = mk('li', 'ws-row'), c = C.get(r);
    const head = mk('div', 'ws-head');
    head.append(mk('span', 'ws-kind', KIND[r.kind] || r.kind), name(r));
    if (c && c.draft) head.append(mk('span', 'ws-draft', 'draft page'));
    if (extra) head.append(extra);
    li.append(head);
    if (actions.length) { const box = mk('div', 'ws-acts'); actions.forEach((a) => box.append(a)); li.append(box); }
    return li;
  }
  function chip(e, d) {
    const s = W.strength(e), r = W.recall(e, d);
    const c = mk('span', 'ws-chip ws-' + s, STATE[s] + (r != null ? ' · ' + pct(r) + ' recall' : '') + (e.lapses ? ` · forgot ${e.lapses}×` : ''));
    c.title = r != null ? 'Estimated chance you can do this from memory today' : 'Not reviewed yet';
    return c;
  }

  function grade(r, g) {
    const d = day(), before = W.due(state.items, d).findIndex((e) => e.kind === r.kind && e.id === r.id);
    state.items = W.review(state.items, r, g, d, state.settings);
    // a day counts towards the streak once today's due reviews are cleared, or the daily limit is reached
    const doneToday = state.items.filter((x) => x.last === d).length;
    if (!W.due(state.items, d).length || doneToday >= state.settings.daily) state.days = W.logDay(state.days, d);
    state.hist = W.snapshot(state, d);
    const e = state.items.find((x) => x.kind === r.kind && x.id === r.id), was = W.strength(r);
    commit();
    say(W.strength(e) === 'secure' && was !== 'secure' ? `${label(r)} is now secure: it should hold for 3 weeks or more. Next review ${nice(e.due)}.`
      : `${label(r)}: ${W.GRADES[g].toLowerCase()}. Next review ${nice(e.due)}.`);
    const rows = $('ws-due').querySelectorAll('.ws-grade');
    const next = rows[Math.min(Math.max(before, 0), rows.length - 1)];
    (next || $('ws-due-h')).focus();
  }

  function renderSummary(d) {
    const s = W.summary(state.items, d), k = W.streak(state.days, d), cap = state.settings.daily;
    $('ws-stat-due').textContent = String(Math.min(s.due, cap)) + (s.due > cap ? ` of ${s.due}` : '');
    $('ws-stat-recall').textContent = s.recall == null ? '–' : pct(s.recall);
    $('ws-stat-streak').textContent = String(k.days);
    $('ws-stat-streak-note').textContent = k.days === 0 ? 'clear a day’s reviews to start' : k.today ? (k.rest ? 'done today · rest day used' : 'done today') : 'clear today’s reviews to keep it';
    $('ws-stat-secure').textContent = `${s.by.secure} of ${s.total}`;
    const bar = $('ws-mix'); bar.replaceChildren();
    for (const key of ['secure', 'steady', 'learning', 'new']) {
      if (!s.by[key]) continue;
      const seg = mk('span', 'ws-seg ws-' + key); seg.style.flexGrow = String(s.by[key]); bar.append(seg);
    }
    $('ws-mix-key').textContent = ['secure', 'steady', 'learning', 'new'].map((x) => `${STATE[x]} ${s.by[x]}`).join(' · ');
    const wk = W.week(state.days, d);
    $('ws-week').textContent = `${wk.n} of 7 days this week (aim ${wk.goal})`;
    renderKinds(d); renderTrend();
    $('ws-nudge').hidden = !W.backupDue(state, d);
    const ex = state.settings.exam;
    if (ex && ex >= d) {
      const left = W.daysBetween(d, ex), risk = W.examRisk(state.items, state.settings);
      $('ws-exam-line').textContent = `${left === 0 ? 'Exam today' : left + (left === 1 ? ' day' : ' days') + ' to your exam'}${left <= 14 && left > 0 ? ' (final fortnight: reviews come closer together)' : ''}. ${risk ? risk + (risk === 1 ? ' topic still needs' : ' topics still need') + ' reviews to hold until then; the schedule fits them in before the date.' : 'Every flagged topic should hold until then.'}`;
    } else $('ws-exam-line').textContent = ex ? 'Your exam date has passed. Change it in Settings.' : 'Add an exam date in Settings and every review is fitted in before it.';
  }

  function renderKinds(d) {
    const k = W.byKind(state.items, d), tb = $('ws-kinds-body'); tb.replaceChildren();
    const kinds = Object.keys(k);
    $('ws-kinds').hidden = kinds.length < 2;
    for (const kind of kinds) {
      const tr = mk('tr'), th = mk('th', null, KIND[kind] + 's'); th.setAttribute('scope', 'row');
      tr.append(th, mk('td', null, String(k[kind].n)), mk('td', null, String(k[kind].secure)), mk('td', null, k[kind].recall == null ? '–' : pct(k[kind].recall)));
      tb.append(tr);
    }
  }
  function renderTrend() {
    const h = state.hist || [];
    $('ws-trend-wrap').hidden = h.length < 2;
    const max = Math.max(1, ...h.map((x) => x.h));
    $('ws-trend').replaceChildren(...h.slice(-8).map((x) => {
      const li = mk('li', 'ws-trow'), bar = mk('span', 'ws-tbar'); bar.style.width = Math.max(2, (x.h / max) * 100) + '%';
      li.append(mk('span', 'ws-tday', 'w/c ' + nice(x.w).replace(/^\w+ /, '')), bar, mk('span', 'ws-tval', `topics hold about ${span(x.h)} · ${x.s} of ${x.n} secure`));
      return li;
    }));
  }

  function renderFocus(d) {
    const f = W.focus(state.items, d);
    $('ws-focus-wrap').hidden = f.length === 0;
    $('ws-focus').replaceChildren(...f.map((e) => { const c = C.get(e); const a = mk('a', 'ws-btn', 'Start'); a.href = c ? c.href : '#'; a.setAttribute('aria-label', 'Start ' + label(e)); return row(e, [a], chip(e, d)); }));
  }

  function renderDue(d) {
    const all = W.due(state.items, d), cap = state.settings.daily, list = showAll ? all : all.slice(0, cap);
    $('ws-due-empty').hidden = all.length > 0;
    const doneToday = state.items.filter((e) => e.last === d).length;
    const next = state.items.filter((e) => e.due > d).map((e) => e.due).sort()[0];
    const nextN = next ? state.items.filter((e) => e.due === next).length : 0;
    $('ws-due-empty').textContent = !state.items.length ? 'Nothing flagged yet. Pick a few topics under Flag topics.'
      : doneToday ? `Done for today: you reviewed ${doneToday} ${doneToday === 1 ? 'topic' : 'topics'}.${next ? ` Next: ${nextN} on ${nice(next)}.` : ''}`
      : `Nothing due today.${next ? ` Next: ${nextN} on ${nice(next)}.` : ''}`;
    $('ws-due').replaceChildren(...list.map((e) => {
      const p = W.preview(e, d, state.settings);
      const acts = [1, 2, 3, 4].map((g) => {
        const b = btn(`${W.GRADES[g]} · ${span(p[g])}`, () => grade(e, g), 'ws-btn alt ws-g' + g, `${W.GRADES[g]} (${MEANS[g]}): ${label(e)}, next review in ${span(p[g])}`);
        b.title = `${W.GRADES[g]}: you ${MEANS[g]}`;
        if (g === 1) b.classList.add('ws-grade');
        b.dataset.g = String(g);
        return b;
      });
      const li = row(e, acts, chip(e, d));
      li.addEventListener('keydown', (ev) => { if (/^[1-4]$/.test(ev.key) && !ev.altKey && !ev.ctrlKey && !ev.metaKey) { ev.preventDefault(); grade(e, +ev.key); } });
      return li;
    }));
    const more = all.length - list.length;
    $('ws-more').hidden = more <= 0 && !showAll;
    $('ws-more').textContent = showAll ? 'Show today’s limit only' : `Show ${more} more due today`;
  }

  function renderForecast(d) {
    const f = W.forecast(state.items, d), max = Math.max(1, ...f.map((x) => x.n));
    const chart = $('ws-chart'); chart.replaceChildren();
    const tb = $('ws-chart-table'); tb.replaceChildren();
    f.forEach((x, i) => {
      const col = mk('div', 'ws-col'); const b = mk('span', 'ws-colbar'); b.style.height = (x.n / max) * 100 + '%';
      col.append(mk('span', 'ws-coln', x.n ? String(x.n) : ''), b, mk('span', 'ws-cold', i === 0 ? 'Today' : nice(x.day).split(' ')[0].slice(0, 2)));
      chart.append(col);
      const tr = mk('tr'); tr.append(mk('th', null, i === 0 ? 'Today' : nice(x.day)), mk('td', null, String(x.n))); tb.append(tr);
    });
    const later = state.items.filter((e) => e.due > d).sort((a, b) => (a.due < b.due ? -1 : 1));
    $('ws-later-n').textContent = String(later.length);
    $('ws-later').replaceChildren(...later.map((e) => row(e, [mk('span', 'ws-when', nice(e.due)), btn('Remove', () => { state.items = W.remove(state.items, e); commit(); say(label(e) + ' removed.'); }, 'ws-btn alt', 'Remove ' + label(e))], chip(e, d))));
  }

  function renderCatalogue() {
    const flagged = new Set(state.items.map((e) => e.kind + ':' + e.id)), q = query.trim().toLowerCase();
    let shown = 0;
    const groups = ['viva', 'tool', 'drill', 'sim'].map((k) => {
      const items = C.items.filter((i) => i.kind === k && (!q || i.label.toLowerCase().includes(q)));
      shown += items.length;
      const sec = mk('details', 'ws-group'); if (q) sec.open = true;
      sec.append(mk('summary', null, `${KIND[k]}s (${items.length})`));
      const ul = mk('ul', 'ws-list');
      items.forEach((i) => ul.append(row(i, [flagged.has(k + ':' + i.id) ? mk('span', 'ws-when', 'Flagged') : btn('Flag', () => { state.items = W.flag(state.items, i, day()); commit(); say(`${i.label} flagged and due today.`); }, 'ws-btn alt', 'Flag ' + i.label)])));
      sec.append(ul); sec.hidden = items.length === 0; return sec;
    });
    $('ws-cat').replaceChildren(...groups);
    $('ws-cat-none').hidden = shown > 0;
  }

  function render() {
    const on = st.optedIn();
    $('ws-off').hidden = on; $('ws-on').hidden = !on;
    const shared = W.fromParam(new URLSearchParams(location.search).get('w') || '').filter(live);
    // once every shared topic is already in the list, the shared-link card has nothing left to offer
    $('ws-shared').hidden = shared.length === 0 || (st.optedIn() && shared.every((r) => state.items.some((e) => e.kind === r.kind && e.id === r.id)));
    if (shared.length) { $('ws-shared-n').textContent = String(shared.length); $('ws-shared-list').replaceChildren(...shared.map((r) => row(r, []))); }
    if (!on) return;
    const d = day();
    // a day with nothing due still counts once the learner has started reviewing
    if (state.items.some((e) => e.reps) && !W.due(state.items, d).length && !state.days.includes(d)) { state.days = W.logDay(state.days, d); st.save(state); }
    renderSummary(d); renderFocus(d); renderDue(d); renderForecast(d); renderCatalogue();
    $('ws-stored').textContent = JSON.stringify(W.cleanState(state), null, 1);
    $('ws-exam').value = state.settings.exam; $('ws-ret').value = String(state.settings.retention); $('ws-daily').value = String(state.settings.daily);
  }

  async function copy(text, done) {
    try { await navigator.clipboard.writeText(text); say(done); }
    catch (e) { const pre = $('ws-export'); pre.hidden = false; pre.textContent = text; say('Copying is blocked here, so the text is shown below to select and copy.'); }
  }
  function download() {
    const blob = new Blob([W.toBackup(state, day())], { type: 'application/json' }), a = mk('a');
    a.href = URL.createObjectURL(blob); a.download = 'orthosg-weak-spots-' + day() + '.json';
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    state.backup = day(); commit();
    say('Backup saved as a file. Open this page in another browser and choose Restore to carry on there.');
  }
  function restore(file) {
    if (!file) return;
    if (file.size > 200000) { say('That file is too large to be a weak spots backup.'); return; }
    file.text().then((t) => {
      const b = W.fromBackup(t);
      if (!b) { say('That file is not a weak spots backup, so nothing changed.'); return; }
      const before = state.items.length; state = listed(W.merge(state, b)); commit();
      const added = state.items.length - before;
      say(`Backup restored: ${added} new ${added === 1 ? 'topic' : 'topics'} from ${b.items.length} in the file. Where a topic was in both, the more recent review was kept.`);
    }, () => say('That file could not be read.'));
  }

  function init() {
    $('ws-optin').addEventListener('click', () => { st.optIn(); if (!st.optedIn()) { say('This browser is blocking storage, so weak spots cannot be kept here.'); return; } state = load(); render(); say('Weak spots are on for this browser only.'); });
    $('ws-add-shared').addEventListener('click', () => {
      if (!st.optedIn()) st.optIn();
      if (!st.optedIn()) { say('This browser is blocking storage, so the shared topics cannot be kept.'); return; }
      state = load();
      const d = day(); let n = 0;
      W.fromParam(new URLSearchParams(location.search).get('w') || '').filter(live).forEach((r) => { if (!state.items.some((e) => e.kind === r.kind && e.id === r.id)) { state.items = W.flag(state.items, r, d); n++; } });
      commit(); say(`${n} shared ${n === 1 ? 'topic' : 'topics'} added. Topics you already had kept their progress.`);
    });
    $('ws-more').addEventListener('click', () => { showAll = !showAll; render(); });
    $('ws-q').addEventListener('input', (e) => { query = e.target.value; renderCatalogue(); });
    $('ws-exam').addEventListener('change', (e) => { state.settings = W.cleanSettings({ ...state.settings, exam: e.target.value || '' }); commit(); say(state.settings.exam ? 'Exam date set. New reviews are fitted in before it.' : 'Exam date cleared.'); });
    $('ws-ret').addEventListener('change', (e) => { state.settings = W.cleanSettings({ ...state.settings, retention: +e.target.value }); commit(); say('Target saved. It applies from your next review of each topic.'); });
    $('ws-daily').addEventListener('change', (e) => { state.settings = W.cleanSettings({ ...state.settings, daily: +e.target.value }); commit(); say('Daily limit saved.'); });
    $('ws-copy-md').addEventListener('click', () => copy(W.toMarkdown(state.items, label, day(), state.settings), 'Study plan copied.'));
    $('ws-copy-link').addEventListener('click', () => copy(location.origin + location.pathname + '?w=' + encodeURIComponent(W.toParam(state.items)), 'Share link copied. It lists topics only, not your progress.'));
    $('ws-backup').addEventListener('click', download);
    $('ws-nudge-btn').addEventListener('click', download);
    $('ws-remind').addEventListener('click', () => {
      const blob = new Blob([W.reminderIcs(day(), location.origin + location.pathname)], { type: 'text/calendar' }), a = mk('a');
      a.href = URL.createObjectURL(blob); a.download = 'orthosg-weak-spots-reminder.ics';
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      say('Reminder file saved. Open it to add a daily 8 pm reminder to your calendar; change the time there if you like.');
    });
    $('ws-restore').addEventListener('change', (e) => { restore(e.target.files && e.target.files[0]); e.target.value = ''; });
    $('ws-forget').addEventListener('click', () => {
      if (!window.confirm('Clear every flagged topic, your schedule and your streak from this browser? A backup file is the only way to get them back.')) return;
      st.forget(); state = W.cleanState(null); render(); say('Everything on this page is cleared from this browser.');
    });
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
