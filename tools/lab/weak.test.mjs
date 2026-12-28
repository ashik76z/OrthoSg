// My weak spots: FSRS-4.5 scheduling, exam date, progress, streak, validation, backup, opt-in storage and privacy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
const W = req('../../lab/weak-spots/weak.js'), C = req('../../lab/weak-spots/catalogue.js');
const D = '2026-12-19';
const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };

const ref = (kind, id) => ({ kind, id });
const S = (extra = {}) => ({ retention: 0.9, daily: 20, exam: '', ...extra });

test('flag puts an item due today with no memory estimate, and re-flagging resets it', () => {
  let l = W.flag([], ref('drill', 'klein'), D);
  assert.deepEqual(l, [{ kind: 'drill', id: 'klein', s: 0, d: 0, last: '', due: D, reps: 0, lapses: 0 }]);
  l = W.review(l, l[0], 3, D, S()); assert.equal(l[0].reps, 1);
  l = W.flag(l, ref('drill', 'klein'), D); assert.equal(l.length, 1); assert.equal(l[0].reps, 0);
});

test('FSRS-4.5: the forgetting curve and interval match the published formulas', () => {
  assert.equal(W.R(0, 5), 1);
  assert.ok(Math.abs(W.R(10, 10) - 0.9) < 1e-9, 'R is 90% after S days');
  assert.ok(Math.abs(W.intervalFor(10, 0.9) - 10) < 1e-9, 'at 90% target the interval equals stability');
  assert.ok(W.intervalFor(10, 0.85) > 10 && W.intervalFor(10, 0.95) < 10);
});

test('first rating uses the default initial stabilities: forgot 1, shaky 1, got it 4, easy 14 days', () => {
  const e = W.flag([], ref('tool', 'kocher'), D)[0];
  assert.deepEqual(W.preview(e, D, S()), { 1: 1, 2: 1, 3: 4, 4: 14 });
});

test('repeated success spaces reviews out; forgetting brings it back tomorrow and counts a lapse', () => {
  let l = W.flag([], ref('tool', 'kocher'), D), day = D, gaps = [];
  for (let i = 0; i < 4; i++) { l = W.review(l, l[0], 3, day, S()); gaps.push(W.daysBetween(day, l[0].due)); day = l[0].due; }
  for (let i = 1; i < gaps.length; i++) assert.ok(gaps[i] > gaps[i - 1], 'gaps grow: ' + gaps);
  const before = l[0].s;
  l = W.review(l, l[0], 1, day, S());
  assert.equal(W.daysBetween(day, l[0].due), 1); assert.equal(l[0].lapses, 1); assert.ok(l[0].s < before);
  assert.ok(l[0].d > 5, 'difficulty rises after forgetting');
});

test('easy beats got it beats shaky, and a higher target recall means sooner reviews', () => {
  let l = W.review(W.flag([], ref('viva', 'clubfoot'), D), ref('viva', 'clubfoot'), 3, D, S());
  const day = l[0].due, p = W.preview(l[0], day, S());
  assert.ok(p[4] > p[3] && p[3] > p[2] && p[2] >= p[1]);
  assert.ok(W.preview(l[0], day, S({ retention: 0.95 }))[3] < W.preview(l[0], day, S({ retention: 0.85 }))[3]);
});

test('an exam date caps every interval so the next review lands before it', () => {
  const l = W.review(W.flag([], ref('viva', 'scoliosis'), D), ref('viva', 'scoliosis'), 4, D, S({ exam: '2026-12-25' }));
  assert.equal(l[0].due, '2026-12-24');
  const past = W.review(W.flag([], ref('viva', 'scoliosis'), D), ref('viva', 'scoliosis'), 4, D, S({ exam: '2026-12-01' }));
  assert.equal(past[0].due, '2027-01-02', 'a past exam date is ignored');
  assert.equal(W.examRisk(W.flag([], ref('viva', 'scoliosis'), D), S({ exam: '2027-01-30' })), 1);
  assert.equal(W.examRisk([], S()), null);
});

test('in the final 14 days before an exam reviews come closer together', () => {
  let l = W.flag([], ref('viva', 'perthes-disease'), D);
  l = W.review(l, l[0], 3, D, S()); const day = l[0].due;
  const far = W.preview(l[0], day, S({ exam: '2027-06-01' }))[3], near = W.preview(l[0], day, S({ exam: W.addDays(day, 14) }))[3];
  assert.ok(near < far, `near ${near} < far ${far}`);
  assert.equal(W.preview(l[0], day, S({ exam: W.addDays(day, 14), retention: 0.95 }))[3], near, 'never below a 95% target');
});

test('due lists weakest first: lowest recall, then new flags', () => {
  const l = [{ kind: 'viva', id: 'scoliosis', s: 2, d: 5, last: '2026-12-10', due: '2026-12-12', reps: 1, lapses: 0 },
    { kind: 'drill', id: 'cobb', s: 0, d: 0, last: '', due: D, reps: 0, lapses: 0 },
    { kind: 'tool', id: 'paley', s: 20, d: 5, last: '2026-11-29', due: D, reps: 2, lapses: 0 },
    { kind: 'tool', id: 'pirani', s: 5, d: 5, last: D, due: '2026-12-24', reps: 1, lapses: 0 }];
  assert.deepEqual(W.due(l, D).map((e) => e.id), ['scoliosis', 'paley', 'cobb']);
  assert.deepEqual(W.focus(l, D, 2).map((e) => e.id), ['scoliosis', 'paley']);
  assert.ok(!W.focus(l, D).some((e) => e.id === 'pirani'), 'a topic reviewed today is not a focus area');
  const f = W.forecast(l, D, 14); assert.equal(f[0].n, 3); assert.equal(f[5].n, 1); assert.equal(f.length, 14);
  const s = W.summary(l, D); assert.deepEqual(s.by, { new: 1, learning: 2, steady: 1, secure: 0 }); assert.equal(s.due, 3); assert.ok(s.recall > 0 && s.recall < 1);
});

test('streak counts review days, forgives one missed day in seven, and waits for today', () => {
  assert.deepEqual(W.streak([], D), { days: 0, today: false, rest: false });
  assert.equal(W.streak(['2026-12-17', '2026-12-18', D], D).days, 3);
  assert.deepEqual(W.streak(['2026-12-17', '2026-12-18'], D), { days: 2, today: false, rest: false });
  assert.equal(W.streak(['2026-12-15', '2026-12-16', '2026-12-18', D], D).days, 4, 'one gap is a rest day');
  assert.equal(W.streak(['2026-12-13', '2026-12-15', '2026-12-16', '2026-12-18', D], D).days, 4, 'a second gap within a week ends the run there');
  assert.equal(W.streak(['2026-12-16', D], D).days, 1, 'two missed days in a row end it');
  assert.deepEqual(W.logDay(['2026-12-18', 'junk'], D), ['2026-12-18', D]);
});

test('clean drops malformed, free-text, duplicate and unknown-kind entries, and caps the list', () => {
  const ok = { kind: 'drill', id: 'cobb', s: 3.7, d: 5.2, last: '2026-12-15', due: D, reps: 1, lapses: 0 };
  const bad = [{ ...ok, id: 'Has Spaces' }, { ...ok, kind: 'note' }, { ...ok, s: -1 }, { ...ok, d: 11 }, { ...ok, due: 'tomorrow' }, { ...ok, last: '2027-01-01' },
    { ...ok, lapses: 5 }, { ...ok, answer: 'secret' }, { ...ok, s: 9 }];
  assert.deepEqual(W.clean(bad), [ok]);
  assert.deepEqual(W.clean('nope'), []);
  const many = Array.from({ length: 300 }, (_, i) => ({ kind: 'viva', id: 'v' + i, reps: 0, lapses: 0, due: D }));
  assert.equal(W.clean(many).length, W.MAX);
});

test('Leitner (v1) entries are converted, keeping their due date', () => {
  assert.deepEqual(W.clean([{ kind: 'drill', id: 'klein', box: 0, due: D }, { kind: 'viva', id: 'clubfoot', box: 3, due: D }, { kind: 'viva', id: 'x', box: 9, due: D }]), [
    { kind: 'drill', id: 'klein', s: 0, d: 0, last: '', due: D, reps: 0, lapses: 0 },
    { kind: 'viva', id: 'clubfoot', s: 8, d: 5, last: '2026-12-11', due: D, reps: 3, lapses: 0 }]);
});

test('share parameter round-trips ids and rejects anything else', () => {
  const l = W.flag(W.flag([], ref('viva', 'clubfoot'), D), ref('drill', 'klein'), D);
  assert.equal(W.toParam(l), 'drill:klein,viva:clubfoot');
  assert.deepEqual(W.fromParam('drill:klein,viva:clubfoot,drill:klein'), [ref('drill', 'klein'), ref('viva', 'clubfoot')]);
  assert.deepEqual(W.fromParam('drill:<script>,name:Jane Doe,viva:,x'), []);
  assert.deepEqual(W.fromParam('a'.repeat(5000)), []);
});

test('backup file round-trips the whole schedule, rejects other files, and merge keeps the newer review', () => {
  let a = W.cleanState({ items: W.review(W.flag([], ref('drill', 'cobb'), D), ref('drill', 'cobb'), 3, D, S()), days: [D], settings: S({ exam: '2027-03-01' }) });
  const text = W.toBackup(a, D);
  assert.deepEqual(W.fromBackup(text), a);
  assert.equal(W.fromBackup('{"items":[]}'), null); assert.equal(W.fromBackup('not json'), null); assert.equal(W.fromBackup('x'.repeat(300000)), null);
  const evil = W.fromBackup(JSON.stringify({ app: 'orthosg-weak-spots', items: [{ kind: 'drill', id: 'cobb', reps: 0, lapses: 0, due: D, note: 'patient Jane' }], settings: { exam: 'soon', retention: 0.5 } }));
  assert.ok(!JSON.stringify(evil).includes('Jane')); assert.equal(evil.settings.exam, ''); assert.equal(evil.settings.retention, 0.9);
  const older = W.cleanState({ items: W.flag([], ref('drill', 'cobb'), '2026-12-01').concat(W.flag([], ref('tool', 'paley'), D)) });
  const m = W.merge(a, older);
  assert.equal(m.items.length, 2); assert.equal(m.items.find((e) => e.id === 'cobb').reps, 1);
});

test('Markdown plan names topics, strength and exam date, and carries no answers', () => {
  const l = W.review(W.flag(W.flag([], ref('drill', 'cobb'), D), ref('viva', 'zzz'), D), ref('drill', 'cobb'), 3, D, S());
  const md = W.toMarkdown(l, (r) => (C.get(r) || {}).label, D, S({ exam: '2027-03-01' }));
  assert.match(md, /Exam date: 2027-03-01/);
  assert.match(md, /- \[drill\] Cobb angle \(learning, about 100% recall today, next review 2026-12-23\)/);
  assert.match(md, /- \[viva\] zzz \(new, next review 2026-12-19\)/);
});

test('storage is untouched until opt-in, migrates v1, and forget clears every key', () => {
  const ls = mem(), s = W.store(ls);
  assert.equal(s.optedIn(), false); assert.equal(s.save({ items: W.flag([], ref('drill', 'klein'), D) }), false); assert.equal(ls.m.size, 0);
  s.optIn(); ls.setItem(W.OLD, JSON.stringify([{ kind: 'drill', id: 'klein', box: 1, due: D }]));
  const st = s.load(); assert.equal(st.items[0].reps, 1); assert.equal(st.items[0].s, 2);
  assert.equal(s.save({ ...st, extra: 'x' }), true); assert.equal(ls.getItem(W.OLD), null);
  assert.deepEqual(Object.keys(JSON.parse(ls.getItem(W.KEY))).sort(), ['backup', 'days', 'hist', 'items', 'settings']);
  ls.setItem(W.KEY, '{broken'); assert.deepEqual(s.load().items, []);
  s.forget(); assert.equal(ls.m.size, 0);
  const blocked = W.store({ getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() { throw new Error('x'); } });
  assert.equal(blocked.optedIn(), false); blocked.optIn(); blocked.forget(); assert.deepEqual(blocked.load().items, []);
});

test('weekly snapshot keeps one entry a week of typical hold and secure count; bad entries are dropped', () => {
  let st = W.cleanState({ items: W.review(W.flag([], ref('drill', 'cobb'), D), ref('drill', 'cobb'), 3, D, S()) });
  assert.equal(W.weekStart(D), '2026-12-14');
  st.hist = W.snapshot(st, D); st.hist = W.snapshot(st, '2026-12-20');
  assert.deepEqual(st.hist, [{ w: '2026-12-14', h: 4, s: 0, n: 1 }]);
  assert.deepEqual(W.cleanState({ hist: [{ w: 'x', h: 1, s: 0, n: 1 }, { w: D, h: 2, s: 5, n: 1 }, { w: D, h: 2, s: 0, n: 1, note: 'x' }] }).hist, [{ w: D, h: 2, s: 0, n: 1 }]);
  assert.deepEqual(W.snapshot(W.cleanState({ items: W.flag([], ref('drill', 'cobb'), D) }), D), [], 'no snapshot until something is reviewed');
});

test('by type, weekly goal and backup reminder', () => {
  const items = W.review(W.flag(W.flag([], ref('drill', 'cobb'), D), ref('tool', 'paley'), D), ref('drill', 'cobb'), 3, D, S());
  const k = W.byKind(items, D); assert.equal(k.drill.n, 1); assert.equal(k.drill.recall, 1); assert.equal(k.tool.recall, null);
  assert.deepEqual(W.week(['2026-12-12', '2026-12-14', D], D), { n: 2, goal: 5 });
  const many = Array.from({ length: 5 }, (_, i) => W.flag([], ref('viva', 'v' + i), D)[0]);
  assert.equal(W.backupDue({ items: many, days: ['2026-12-17', '2026-12-18', D], backup: '' }, D), true);
  assert.equal(W.backupDue({ items: many, days: ['2026-12-17', '2026-12-18', D], backup: '2026-12-10' }, D), false);
  assert.equal(W.backupDue({ items: many, days: [D], backup: '' }, D), false);
});

test('calendar reminder is a daily 8 pm event that carries only the page address', () => {
  const ics = W.reminderIcs(D, 'https://www.orthosg.org/lab/weak-spots/');
  assert.match(ics, /RRULE:FREQ=DAILY/); assert.match(ics, /DTSTART:20261219T200000\r\n/); assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.ok(!/ATTENDEE|ORGANIZER|cobb/i.test(ics));
});

test('catalogue: all approved viva cards, 6 calculators, 6 drills, no simulator, valid and unique', () => {
  const n = (k) => C.items.filter((i) => i.kind === k).length;
  const bank=JSON.parse(readFileSync('viva/cards.js','utf8').split('window.VIVA = ')[1].trim().replace(/;$/,''));
  assert.deepEqual(C.items.filter(i=>i.kind==='viva').map(i=>[i.id,i.href]),bank.cards.map(c=>[c.slug,'/viva?card='+encodeURIComponent(c.slug)]));
  assert.deepEqual([n('viva'), n('tool'), n('drill'), n('sim')], [bank.cards.length, 6, 6, 0]);
  assert.ok(C.items.every((i) => W.validRef(i) && i.href.startsWith('/') && !i.href.startsWith('/fellowship')));
  assert.equal(new Set(C.items.map((i) => i.kind + ':' + i.id)).size, C.items.length);
});

test('page: banner, indexable, opt-in wording, no network, no innerHTML, no institution names, in the sitemap', () => {
  const html = readFileSync('lab/weak-spots/index.html', 'utf8');
  const js = ['weak.js', 'catalogue.js', 'ui.js'].map((f) => readFileSync('lab/weak-spots/' + f, 'utf8')).join('\n');
  assert.ok(html.includes('Educational simulation tool only. Not for clinical diagnosis or patient care. Do not enter identifiable patient data.'));
  assert.doesNotMatch(html, /<meta name="robots" content="noindex">/);
  assert.match(html, /Off until you turn it on/);
  assert.ok(!/<textarea|<form/i.test(html));
  const inputs = html.match(/<input[^>]*>/g) || [];
  assert.deepEqual(inputs.map((x) => x.match(/type="([a-z]+)"/)[1]).sort(), ['date', 'file', 'search'], 'only a search box, an exam date and a backup file picker');
  assert.ok(!/ws-q'\)\.value[^;]*save|query[^;]*setItem/.test(js), 'the search text is never stored');
  assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|innerHTML|document\.cookie|indexedDB/.test(js));
  assert.ok(!/KKH|SingHealth|Duke-NUS|\bNUS\b|NTU|Panopto|Elentra/i.test(html + js));
  assert.ok(readFileSync('sitemap.xml', 'utf8').includes('https://www.orthosg.org/lab/weak-spots/'));
  assert.match(readFileSync('lab/weak-spots/weak.css', 'utf8'), /\.ws \[hidden\]\{display:none!important\}/, 'hidden panels stay hidden whatever their class says');
});
