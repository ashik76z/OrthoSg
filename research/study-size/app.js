(() => {
  const $ = s => document.querySelector(s), cv = $('#ss-cv'), g = cv && cv.getContext && cv.getContext('2d');
  if (!g) return;                                   // printed figures stay in place
  const M = Model, S = Scene, root = document.documentElement, still = matchMedia('(prefers-reduced-motion: reduce)');
  root.classList.add('ss-js');
  // Chapters: what the figure shows, and whether the reader's own setting applies.
  const CH = [
    { id: 'puzzle', kind: 'floor', n: M.SMALL, note: 'Fixed example' },
    { id: 'sixty-four', kind: 'floor', n: M.REF, note: 'Fixed example' },
    { id: 'take-away', kind: 'floor', n: M.REF, own: true, showRef: true },
    { id: 'hundred', kind: 'tray', n: M.SMALL, own: true },
    { id: 'lucky-few', kind: 'tray', n: M.SMALL, own: true },
    { id: 'before', kind: 'floor', n: M.SMALL, ghosts: true, showRef: true, note: 'Fixed example', refLabel: '64, had it carried on' }
  ].map(c => Object.assign(c, { el: document.getElementById(c.id) }));
  const state = { ch: 0, own: null, guess: null, solved: false };           // reader inputs
  const cam = { yaw: 0, pitch: 0, preset: 'angled' };
  let W = 0, H = 0, head = 60, dpr = 1, raf = 0, last = 0, A = null;                  // A = what is on screen now
  const chapter = () => CH[state.ch], nNow = () => chapter().own && state.own ? state.own : chapter().n;
  const views = () => S.viewsFor(chapter().kind, W, H);

  function target() { const c = chapter(), n = nNow(); return S.settled(c.kind, n, { ghosts: !!c.ghosts, showRef: !!c.showRef, refLabel: c.refLabel || '64 throws each (start)', top: c.kind === 'tray' && W > 640 ? 6 : head, view: { yaw: cam.yaw, pitch: cam.pitch } }); }
  function snap() { const T = target(); A = { kind: T.kind, w: S.throws.map(T.w), ma: T.ma, mb: T.mb, gap: T.gap, lo: T.lo, hi: T.hi, m: T.marbles.map(o => ({ ...o })), yaw: cam.yaw, pitch: cam.pitch }; }
  function step(ts) {
    raf = 0; const T = target(), dt = Math.min(50, ts - (last || ts - 16)); last = ts;
    if (!A || A.kind !== T.kind || still.matches) snap();
    let moving = false; const k = 1 - Math.exp(-dt / 85), go = (o, p, v, e) => { const d = v - o[p]; if (Math.abs(d) > e) { o[p] += d * k; moving = true; } else o[p] = v; };
    S.throws.forEach((t, i) => go(A.w, i, T.w(t), .01)); for (const p of ['ma', 'mb', 'gap', 'lo', 'hi']) go(A, p, T[p], .002);
    T.marbles.forEach((o, i) => { go(A.m[i], 'x', o.x, .004); go(A.m[i], 'z', o.z, .004); A.m[i].found = o.found; });
    go(A, 'yaw', cam.yaw, .1); go(A, 'pitch', cam.pitch, .1);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    S.draw(g, W, H, Object.assign(T, { w: t => A.w[t.k === 'a' ? t.i : 100 + t.i], ma: A.ma, mb: A.mb, gap: A.gap, lo: A.lo, hi: A.hi, marbles: A.m, view: { yaw: A.yaw, pitch: A.pitch } }));
    if (moving && !document.hidden) raf = requestAnimationFrame(step); else last = 0;
  }
  const paint = () => { if (!raf) raf = requestAnimationFrame(step); };

  function describe() {
    const c = chapter(), n = nNow(), s = M.study(M.TEAM, n), h = M.hundred(n), f = M.num;
    const res = 'gap ' + f(s.gap) + ' m, 95% interval ' + f(s.lo) + ' to ' + f(s.hi) + ' m, P ' + M.pText(s.p);
    if (c.kind === 'floor') return { title: 'One made-up study', text: res[0].toUpperCase() + res.slice(1) + '. ' + (s.found ? '<b>Clears zero: difference found.</b>' : '<i>Crosses zero: too uncertain to tell.</i>'), aria: 'Hall floor with ' + n + ' paper planes of Fold A and ' + n + ' of Fold B. Fold A average ' + f(s.ma) + ' metres, Fold B average ' + f(s.mb) + ' metres. ' + (c.ghosts ? 'Dotted outlines mark the 52 throws of each fold that were never made. ' : '') + res };
    const pw = Math.round(100 * M.power(n));
    return { title: '100 made-up teams', text: '<b>' + h.found + ' of 100 teams found the difference.</b> Average gap they reported: ' + (h.found ? f(h.meanFound) + ' m' : 'none') + '. Calculated chance of finding it: ' + pw + '%.', aria: 'Tray of 100 marbles, one per team, placed by the gap each team measured with ' + n + ' throws of each fold. ' + h.found + ' teams found the difference, ' + (100 - h.found) + ' did not, and ' + h.wrongWay + ' had Fold A ahead. Behind it, the fixed row for 64 throws of each fold: 81 found it.' };
  }
  function sync() {
    const c = chapter(), n = nNow(), d = describe();
    $('#ss-ttl').textContent = n + ' throws of each fold'; $('#ss-sub').textContent = d.title + (c.own ? (state.own ? ' \u00b7 your setting' : '') : ' \u00b7 fixed example');
    $('#ss-read').innerHTML = d.text; cv.setAttribute('aria-label', d.aria);
    $('#ss-ctl').hidden = !c.own; const r = $('#ss-n'); r.value = n; r.setAttribute('aria-valuetext', n + ' throws of each fold'); $('#ss-lab').textContent = n;
    $('#ss-less').disabled = n <= M.MIN; $('#ss-more').disabled = n >= M.MAX;
    document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(cam.preset === b.dataset.view)));
    guess(); paint();
  }
  let sayT; const say = t => { clearTimeout(sayT); sayT = setTimeout(() => { $('#ss-live').textContent = t; }, 450); };
  function setN(v) { v = S.clamp(Math.round(v), M.MIN, M.MAX); state.own = v; if (state.guess && chapter().id === 'take-away' && !M.study(M.TEAM, v).found) state.solved = true; sync(); say(v + ' throws of each fold. ' + $('#ss-read').textContent); }
  function guess() {
    const f = $('#ss-fb'), G = { low: 'below 20 throws', mid: 'at 20 to 40 throws', high: 'above 40 throws' };
    document.querySelectorAll('[name=ss-g]').forEach(r => { r.disabled = state.solved; r.checked = r.value === state.guess; });
    f.textContent = !state.guess ? '' : !state.solved ? 'Noted: ' + G[state.guess] + '. Now take throws away with the slider under the figure.' : 'You predicted it would fade ' + G[state.guess] + '. It fades at 50, ' + (state.guess === 'high' ? 'so you had it.' : 'earlier than you expected.');
  }
  function view(name) { cam.preset = name; Object.assign(cam, views()[name]); sync(); }
  function reset() { state.own = null; state.guess = null; state.solved = false; sync(); say('Experiment reset. ' + $('#ss-read').textContent); }
  function setChapter(i) { if (i === state.ch) return; const kind = chapter().kind; state.ch = i; if (kind !== chapter().kind || cam.preset !== 'angled') { cam.preset = 'angled'; Object.assign(cam, views().angled); A = null; } sync(); }

  const stage = $('.ss-stage'), shell = $('.osg-shell'), banner = $('.osg-banner');
  // tall windows pin the whole site header; small ones pin only its safety line (see study-size.css)
  const pinned = () => getComputedStyle(shell).display === 'contents' ? banner.offsetHeight : shell.offsetHeight;
  const stacked = () => getComputedStyle($('.ss-wrap')).display === 'flex';
  const tiny = matchMedia('(max-width:599px) and (max-height:480px)'), home = stage.parentNode;
  function place() { const box = document.querySelector('#take-away .ss-btns'); if (tiny.matches) { if (stage.parentNode === home) box.after(stage); } else if (stage.parentNode !== home) home.append(stage); }
  function pick() { if (tiny.matches) return setChapter(2); const top = pinned() + (stacked() ? stage.offsetHeight : 0), y = top + (innerHeight - top) * (stacked() ? .6 : .45); let i = 0; CH.forEach((c, k) => { if (c.el.getBoundingClientRect().top <= y) i = k; }); setChapter(i); }
  function measure() {
    place();
    root.style.setProperty('--ss-pin', pinned() + 'px'); root.style.setProperty('--ss-stageh', (stacked() ? stage.offsetHeight : 0) + 'px');
    const b = $('.ss-canvas').getBoundingClientRect(); head = $('.ss-top').offsetHeight + 4; const w = Math.round(b.width), h = Math.round(b.height), d = Math.min(3, devicePixelRatio || 1);
    if (w && h && (w !== W || h !== H || d !== dpr)) { W = w; H = h; dpr = d; if (cam.preset) { Object.assign(cam, views()[cam.preset]); A = null; } cv.width = w * d; cv.height = h * d; g.setTransform(d, 0, 0, d, 0, 0); last = 0; step(performance.now()); }
    pick();
  }
  // inputs
  const bring = el => setChapter(CH.findIndex(c => c.el.contains(el)));    // a control in the text always drives its own figure
  $('#ss-n').addEventListener('input', e => setN(+e.target.value)); $('#ss-less').onclick = () => setN(nNow() - 1); $('#ss-more').onclick = () => setN(nNow() + 1); $('#ss-reset').onclick = reset;
  document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => view(b.dataset.view)); $('#ss-rv').onclick = () => view('angled');
  document.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { bring(b); setN(+b.dataset.n); });
  document.querySelectorAll('[name=ss-g]').forEach(r => r.onchange = () => { bring(r); state.guess = r.value; sync(); say($('#ss-fb').textContent); });
  const turn = d => { const base = views().angled.yaw; cam.yaw = S.clamp(cam.yaw + d, base - 32, base + 46); cam.preset = ''; sync(); };
  let drag = null; cv.addEventListener('pointerdown', e => { drag = e.clientX; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (drag !== null) { const d = e.clientX - drag; if (Math.abs(d) > 1) { drag = e.clientX; turn(d * .22); } } });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => cv.addEventListener(t, () => { drag = null; }));
  cv.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); turn(e.key === 'ArrowLeft' ? -6 : 6); } });
  addEventListener('scroll', pick, { passive: true }); addEventListener('resize', measure); addEventListener('hashchange', () => setTimeout(measure, 60));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { last = 0; paint(); } }); still.addEventListener('change', paint);
  if (window.ResizeObserver) { const o = new ResizeObserver(measure); o.observe($('.ss-canvas')); o.observe(banner); o.observe(shell); }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measure(); paint(); });
  Object.assign(cam, views().angled); sync(); measure();
  window.__studySize = { state, cam, nNow, settled: () => !raf };
})();
