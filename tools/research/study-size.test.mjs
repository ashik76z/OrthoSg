// node --test tools/research/study-size.test.mjs : the study-size essay. Numbers against SciPy, sentences against numbers, and the page's boundaries.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { load } from './study-size.build.mjs';

const rd = (f) => readFileSync(f, 'utf8'), DIR = 'research/study-size/', html = rd(DIR + 'index.html');
const { M, S } = load(), want = JSON.parse(rd('tools/research/study-size.expected.json'));
const text = html.replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) < e, `${m}: ${a} against ${b}`);

test('gaps, intervals, P values, team counts and power match SciPy', () => {
  for (const [t, n, gap, lo, hi, p] of want.study) { const s = M.study(t - 1, n); for (const [k, v] of Object.entries({ gap, lo, hi, p })) near(s[k], v, 1e-6, `team ${t}, ${n} throws, ${k}`); }
  for (const [n, found, wrong, mean] of want.teams) { const h = M.hundred(n); assert.deepEqual([h.found, h.wrongWay, h.falseWay], [found, wrong, 0], `${n} throws`); near(h.meanFound, mean, 1e-6, `${n} throws`); }
  for (const [n, d, p] of want.power) near(M.power(n, d), p, 1e-5, `power ${n}, ${d}`);
});

test('the team followed changes its answer once, between 50 and 51 throws', () => {
  const sig = []; for (let n = M.MIN; n <= M.MAX; n++) sig.push(M.study(M.TEAM, n).sig);
  assert.equal(sig.filter((v, i) => i && v !== sig[i - 1]).length, 1);
  assert.equal(M.study(M.TEAM, 50).sig, false); assert.equal(M.study(M.TEAM, 51).sig, true);
});

test('every number in the words is the number the model gives', () => {
  const f = (v) => M.num(v), s = (n) => M.study(M.TEAM, n), h = (n) => M.hundred(n), pc = (v) => Math.round(100 * v) + '%';
  for (const say of [`(P = ${f(s(12).p)})`, `(P = ${s(64).p.toFixed(3)})`, `${f(s(64).ma)} m and ${f(s(64).mb)} m`, `measured gap is ${f(s(64).gap)} m`, `from ${f(s(64).lo)} m to ${f(s(64).hi)} m`,
    `less than a centimetre (P = ${s(51).p.toFixed(3)})`, `At 50 it crosses (P = ${f(s(50).p)})`, `At 12 throws the measured gap is ${f(s(12).gap)} m`, `${h(64).found} of the 100 teams find`, `With 12, only ${h(12).found} do. The other ${100 - h(12).found}`,
    `In ${h(12).wrongWay} of them`, `it is ${pc(M.power(64))} at 64 throws of each fold and ${pc(M.power(12))} at 12`, `a gap of ${f(h(12).meanFound)} m`, `less than ${f(h(12).minFound)} m`, `averaged ${f(h(64).meanFound)} m`, `interval from ${f(s(12).lo)} m to ${f(s(12).hi)} m`]) assert.ok(text.includes(say), say);
  assert.ok(text.includes(`With 12 throws, ${h(12).found} of our 100 teams found the gap`)); near(h(12).meanFound / 0.5, 2, 0.15, 'about twice the truth');
  assert.ok(s(51).lo > 0 && s(51).lo < 0.01);
  const need = (d) => { let n = 2; while (M.power(n, d) < 0.8) n++; return n; };
  for (const [d, n] of [['1.00', 17], ['0.50', 64], ['0.25', 253]]) { assert.equal(need(+d), n); assert.ok(html.includes(`<td>${d} m</td><td>${n}</td>`), d); }
});

test('still figures and results table are current', () => { execFileSync('node', ['tools/research/study-size.build.mjs', '--check']); assert.equal(html.match(/<figure class="ss-still">/g).length, 5); });

test('the puzzle comes first, then the aim and question; the answer, takeaways and one question to use close it', () => {
  const at = ['<h1', 'class="ss-reports"', 'What this example shows', 'The question to answer', 'id="before"', 'id="takeaways"', 'The answer.', 'how big a difference could this study have missed?', 'id="notes"'].map((k) => html.indexOf(k));
  assert.ok(at.every((v, i) => v > 0 && (!i || v > at[i - 1])), at.join()); assert.equal(html.match(/<ol class="ss-take">[\s\S]*?<\/ol>/)[0].match(/<li>/g).length, 5);
});

test('made-up data is said plainly, and nothing clinical is taught', () => {
  assert.match(text, /The study is made up/); assert.match(text, /No planes were thrown and no people were studied/); assert.match(text, /No statistician has reviewed the wording/);
  const main = text.slice(text.indexOf('OrthoSG Research'), text.indexOf('Sources')).replace(/Educational simulation tool only\.[^.]*\.[^.]*\./g, '');
  assert.doesNotMatch(main, /\b(patients?|fractures?|surgery|surgical|treatments?|diagnos\w*|X-rays?|radiograph\w*|dose|hospital)\b/i);
});

test('the page is linked from Research, Home, search and the sitemap, is self-contained and stores nothing', () => {
  assert.doesNotMatch(html, /noindex/);
  for (const f of ['sitemap.xml', 'site-data.js', 'index.html', 'research/index.html']) assert.equal(rd(f).match(/\/research\/study-size\//g)?.length, 1, f);
  for (const f of ['index.html', 'viva/index.html']) for (const t of ['header', 'footer']) assert.doesNotMatch(rd(f).match(new RegExp(`<${t}[\\s\\S]*?</${t}>`))[0], /study-size/, `${f} ${t}`);
  for (const f of ['data.js', 'model.js', 'scene.js', 'app.js']) assert.doesNotMatch(rd(DIR + f), /localStorage|sessionStorage|document\.cookie|fetch\(|import\(|https?:/, f);
  const out = [...html.matchAll(/<a href="(https?:[^"]+)"/g)].map((m) => m[1]); assert.equal(out.filter((u) => u.startsWith('https://doi.org/')).length, 5);
  assert.ok(S.throws.length === 200);
});
