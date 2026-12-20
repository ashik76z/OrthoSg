import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const ctx = { module: { exports: {} } }; vm.runInNewContext(readFileSync(new URL('./digest.gs', import.meta.url), 'utf8'), ctx);
const { buildDigest, COL } = ctx.module.exports;
const H = ['Timestamp', 'Which part of OrthoSG is this about?', 'Main purpose', 'Your role', 'Format used', 'Which AI tool did you paste the prompt into?', 'How useful was the prompt?', 'Did the AI give a wrong or unsafe answer?', 'Issue month', 'Paper title', 'Error type', 'Study pathway', 'Did the patient-identifier paste check work as expected?', 'What was missing?', 'Game', 'Issue type', 'Are you reporting an error or unsafe content?', 'Severity', 'Where is it? (page or section)', 'What should it say?', 'Source (if known)', 'How useful was this?', 'How easy was it to use?', 'One thing we should change', 'Device'];
const now = new Date('2026-12-21T00:00:00Z');
const row = (o) => H.map((h) => o[h] ?? '');
test('every column the digest reads exists in the form sheet', () => { for (const c of Object.values(COL)) assert.ok(H.includes(c), c); });
test('last 7 days only; safety first with high severity on top; requests and changes listed', () => {
  const v = [H,
    row({ Timestamp: '2026-12-01T10:00:00Z', 'Are you reporting an error or unsafe content?': 'Yes', Severity: 'High' }),
    row({ Timestamp: '2026-12-19T10:00:00Z', 'Which part of OrthoSG is this about?': 'Atlas', 'Are you reporting an error or unsafe content?': 'Yes', Severity: 'Low', 'Where is it? (page or section)': 'DDH' }),
    row({ Timestamp: '2026-12-20T10:00:00Z', 'Which part of OrthoSG is this about?': 'Finals', 'Did the AI give a wrong or unsafe answer?': 'Yes', Severity: 'High - unsafe' }),
    row({ Timestamp: '2026-12-18T10:00:00Z', 'What was missing?': 'Perthes viva', 'One thing we should change': 'bigger text' }),
    row({ Timestamp: 'not a date', 'What was missing?': 'ignored' })];
  const d = buildDigest(v, now);
  assert.equal(d.total, 3); assert.equal(d.safety, 2);
  assert.ok(d.body.indexOf('High - unsafe') < d.body.indexOf('[Low]'));
  assert.match(d.body, /Perthes viva/); assert.match(d.body, /bigger text/); assert.ok(!/ignored/.test(d.body));
  assert.match(d.subject, /2 to triage, 3 responses/);
});
test('a failed patient-identifier check counts as a safety report', () => {
  const d = buildDigest([H, row({ Timestamp: '2026-12-20T00:00:00Z', 'Did the patient-identifier paste check work as expected?': 'No' })], now);
  assert.equal(d.safety, 1); assert.match(d.body, /paste check did not work/);
});
test('long text is clipped and an empty week reports zero', () => {
  const d = buildDigest([H, row({ Timestamp: '2026-12-20T00:00:00Z', 'What was missing?': 'x'.repeat(1000) })], now);
  assert.ok(d.body.length < 1200);
  assert.equal(buildDigest([H], now).total, 0);
});
