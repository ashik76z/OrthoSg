// Feedback digest: reads the form's columns, safety first, row links, trends, grouping, redaction, urgent alerts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const src = readFileSync(new URL('./digest.gs', import.meta.url), 'utf8');
const ctx = { module: { exports: {} } }; vm.runInNewContext(src, ctx);
const { buildDigest, buildAlert, redact, missingColumns, COL } = ctx.module.exports;
// Exact Row 1 headers A–AF, verified 31 Dec 2026. No response rows read.
const H = ['Timestamp', 'Which part of OrthoSG is this about?', 'Main purpose', 'Your role', 'Format used', 'Which AI tool did you paste the prompt into?', 'How useful was the prompt?', 'Did the AI give a wrong or unsafe answer?', 'Which feature were you using?', 'Topic name (optional)', 'Did you find a clinical error, unsafe AI answer or bug?', 'Study type or area', 'Did the Identifier check work as expected?', 'What was missing?', 'Game', 'Issue type', 'Are you reporting an error or unsafe content?', 'Severity', 'Where is it? (page or section)', 'What should it say?', 'Source (if known)', 'How useful was this?', 'How easy was it to use?', 'One thing we should change', 'Device', 'Which calculator?', 'Issue type', 'Which drill or lesson?', 'Issue type', 'Which exercise did you try?', 'Did the exercise help you recognise when to challenge or verify AI advice?', 'What is the single most useful improvement?'];
const now = new Date('2026-12-21T00:00:00Z');
const row = (o, h = H) => h.map((x) => o[x] ?? '');
const ERR = 'Are you reporting an error or unsafe content?', PART = 'Which part of OrthoSG is this about?', MISSING = 'What was missing?';
const opts = { url: 'https://docs.google.com/spreadsheets/d/abc/edit', gid: 7 };

test('every column the digest reads exists in the form sheet', () => { for (const c of Object.values(COL)) assert.ok(H.includes(c), c); });

test('last 7 days only; needs action first, critical and high on top, each with its row link', () => {
  const v = [H,
    row({ Timestamp: '2026-12-01T10:00:00Z', [ERR]: 'Yes', Severity: 'High' }),
    row({ Timestamp: '2026-12-19T10:00:00Z', [PART]: 'Atlas', [ERR]: 'Yes', Severity: 'Low', 'Where is it? (page or section)': 'DDH' }),
    row({ Timestamp: '2026-12-20T10:00:00Z', [PART]: 'Finals', 'Did the AI give a wrong or unsafe answer?': 'Yes', Severity: 'High - unsafe' }),
    row({ Timestamp: '2026-12-18T10:00:00Z', [MISSING]: 'Perthes viva', 'One thing we should change': 'bigger text' }),
    row({ Timestamp: 'not a date', [MISSING]: 'ignored' })];
  const d = buildDigest(v, now, opts);
  assert.equal(d.total, 3); assert.equal(d.safety, 2); assert.equal(d.high, 1);
  assert.ok(d.body.indexOf('High - unsafe') < d.body.indexOf('[Low]'));
  assert.ok(d.body.indexOf('NEEDS ACTION') < d.body.indexOf('THIS WEEK IN NUMBERS'));
  assert.match(d.body, /row 4, respond by 2026-12-23\)\n   Reported: wrong or unsafe AI answer/);
  assert.match(d.html, /#gid=7&amp;range=A4|#gid=7&range=A4/); assert.ok(!/https:\/\/docs/.test(d.body), 'plain text names rows; links stay in the HTML');
  assert.match(d.body, /Perthes viva/); assert.match(d.body, /bigger text/); assert.ok(!/ignored/.test(d.body));
  assert.match(d.subject, /^OrthoSG: 2 to triage \(1 high\) · 3 responses$/); assert.ok(d.subject.length <= 60);
});

test('week-on-week change, 4-week tally and average ratings by part', () => {
  const v = [H];
  for (let i = 0; i < 3; i++) v.push(row({ Timestamp: '2026-12-18T10:00:00Z', [PART]: 'Atlas', 'How useful was this?': String(4 + (i % 2)), 'How easy was it to use?': '5' }));
  v.push(row({ Timestamp: '2026-12-10T10:00:00Z', [PART]: 'Atlas' }), row({ Timestamp: '2026-12-02T10:00:00Z', [PART]: 'Finals' }), row({ Timestamp: '2026-11-25T10:00:00Z', [PART]: 'Finals' }));
  const d = buildDigest(v, now, opts);
  assert.match(d.body, /- Responses: 3 \(\+2 on last week\)/);
  assert.match(d.body, /- Last 4 weeks, oldest first: 1 · 1 · 1 · 3/);
  assert.match(d.body, /- Atlas: 3 \(\+2 on last week\), useful 4\.3\/5 \(3 ratings\), easy to use 5\/5 \(3 ratings\)/);
  assert.match(d.html, /<th scope="col"[^>]*>Useful<\/th>/);
});

test('repeated topic requests are grouped with a count, most asked first', () => {
  const v = [H, row({ Timestamp: '2026-12-18T10:00:00Z', [PART]: 'Finals', [MISSING]: 'Perthes viva' }), row({ Timestamp: '2026-12-19T10:00:00Z', [PART]: 'Finals', [MISSING]: 'More Perthes viva please!' }),
    row({ Timestamp: '2026-12-19T11:00:00Z', [PART]: 'Atlas', [MISSING]: 'Clubfoot' })];
  const d = buildDigest(v, now, opts);
  assert.equal(d.requests, 2);
  assert.match(d.body, /TOPIC REQUESTS, most asked first\n- 2 × Finals: Perthes viva \(row 2, 3\)\n- Atlas: Clubfoot \(row 4\)/);
});

test('identifier-like text is removed before it is emailed, and the rows are named', () => {
  assert.equal(redact('Pt S1234567D seen').text, 'Pt [NRIC/FIN removed] seen');
  assert.equal(redact('call 9123 4567 or +65 6123-4567').n, 2);
  assert.equal(redact('mail jane.doe@example.com').text, 'mail [email removed]');
  assert.equal(redact('DOB 03/04/2015, MRN 12345678').text, 'DOB [date removed], [record number removed]');
  assert.equal(redact('Mrs Tan said patient Aisyah, 6, case no. 448812').text, '[name removed] said patient [name removed], 6, [record number removed]');
  assert.equal(redact('the Cobb angle in Perthes disease').n, 0, 'eponyms and capitalised terms stay');
  assert.equal(redact('Cobb angle 25 degrees, page 12, 2026 edition').n, 0, 'ordinary numbers stay');
  const v = [H, row({ Timestamp: '2026-12-20T00:00:00Z', [ERR]: 'Yes', Severity: 'High', 'What should it say?': 'My patient T7654321Z had this', [MISSING]: 'call me 81234567' })];
  const d = buildDigest(v, now, opts);
  assert.ok(!/T7654321Z|81234567/.test(d.body + d.html + d.subject));
  assert.deepEqual([...d.redactedRows], [2]);
  assert.match(d.body, /Possible identifiers removed here\. Clear them from row 2 of the sheet\./);
  assert.ok(!/other answers too/.test(d.body), 'the flag sits on the report, not in a separate line');
});

test('optional Triage status column closes rows and lists older open reports', () => {
  const h = H.concat('Triage status');
  const v = [h, row({ Timestamp: '2026-12-01T00:00:00Z', [ERR]: 'Yes', Severity: 'High', [PART]: 'Atlas' }, h), row({ Timestamp: '2026-12-02T00:00:00Z', [ERR]: 'Yes', 'Triage status': 'Done' }, h),
    row({ Timestamp: '2026-12-20T00:00:00Z', [ERR]: 'Yes', 'Triage status': 'fixed' }, h)];
  const d = buildDigest(v, now, opts);
  assert.equal(d.safety, 0); assert.equal(d.open, 1);
  assert.match(d.body, /STILL OPEN FROM EARLIER WEEKS\n- \[High\] Atlas, open 20 days, 17 past target \(row 2\)/);
  assert.match(d.subject, /· 1 open$/);
});

test('a failed patient-identifier check counts as a safety report', () => {
  const d = buildDigest([H, row({ Timestamp: '2026-12-20T00:00:00Z', 'Did the Identifier check work as expected?': 'No' })], now);
  assert.equal(d.safety, 1); assert.match(d.body, /paste check did not work/);
});

test('urgent alert: only for high, critical, unsafe AI or a failed paste check, with the real row number', () => {
  const hi = buildAlert(H, row({ Timestamp: '2026-12-20T00:00:00Z', [ERR]: 'Yes', Severity: 'Critical', [PART]: 'Atlas', 'What should it say?': 'see S1234567D' }), 41, opts);
  assert.match(hi.subject, /^OrthoSG urgent: Critical · Atlas$/); assert.match(hi.body, /Row 41: .*range=A41/); assert.ok(!/S1234567D|see/.test(hi.body), 'no free text from the reporter');
  assert.equal(buildAlert(H, row({ Timestamp: '2026-12-20T00:00:00Z', [ERR]: 'Yes', Severity: 'Low' }), 9, opts), null);
  assert.equal(buildAlert(H, row({ Timestamp: '2026-12-20T00:00:00Z', [MISSING]: 'Perthes' }), 9, opts), null);
  assert.ok(buildAlert(H, row({ Timestamp: '2026-12-20T00:00:00Z', 'Did the Identifier check work as expected?': 'No' }), 9, opts));
});

test('HTML escapes what people typed; long text is clipped; an empty week reports zero', () => {
  const d = buildDigest([H, row({ Timestamp: '2026-12-20T00:00:00Z', [MISSING]: '<img src=x onerror=alert(1)> ' + 'x'.repeat(1000) })], now);
  assert.ok(!d.html.includes('<img')); assert.ok(d.body.length < 1600);
  assert.equal(buildDigest([H], now).total, 0);
});

test('the script sends only to its installer and never writes to the sheet', () => {
  assert.ok(!/setValue|setValues|appendRow|deleteRow|insertRow|clear\(|UrlFetchApp|GmailApp|DriveApp/.test(src));
  for (const m of src.matchAll(/MailApp\.sendEmail\(([^;]*)\)/g)) assert.match(m[1], /Session\.getEffectiveUser\(\)\.getEmail\(\)/);
});

test('averages need 3 ratings; recurring places are flagged; old open reports are capped at 5; held alerts are noted', () => {
  const h = H.concat('Triage status');
  const v = [h, row({ Timestamp: '2026-12-19T00:00:00Z', [PART]: 'Atlas', 'How useful was this?': '5' }, h),
    row({ Timestamp: '2026-12-19T00:00:00Z', [PART]: 'Atlas', [ERR]: 'Yes', Severity: 'Medium', 'Where is it? (page or section)': 'SCFE page /atlas/scfe' }, h),
    row({ Timestamp: '2026-12-08T00:00:00Z', [PART]: 'Atlas', [ERR]: 'Yes', Severity: 'Low', 'Where is it? (page or section)': 'SCFE page  /atlas/scfe', 'Triage status': 'done' }, h)];
  for (let i = 0; i < 7; i++) v.push(row({ Timestamp: `2026-11-${10 + i}T00:00:00Z`, [ERR]: 'Yes', Severity: 'Low' }, h));
  const d = buildDigest(v, now, { ...opts, held: 2 });
  assert.ok(!/useful 5\/5/.test(d.body), 'one rating is not averaged');
  assert.match(d.body, /Recurring: the same place was reported 1 more time in the 3 weeks before/);
  assert.match(d.body, /Page: https:\/\/www\.orthosg\.org\/atlas\/scfe/);
  assert.equal(d.open, 7); assert.match(d.body, /- and 2 more/);
  assert.match(d.body, /2 urgent alerts were held back/);
});

test('set-up check names any form question that is missing or renamed', () => {
  assert.deepEqual([...missingColumns(H)], []);
  assert.deepEqual([...missingColumns(H.filter((h) => h !== 'Severity'))], ['Severity']);
});

test('parts with no change and no ratings are folded into one line', () => {
  const v = [H, row({ Timestamp: '2026-12-19T00:00:00Z', [PART]: 'Atlas' }), row({ Timestamp: '2026-12-10T00:00:00Z', [PART]: 'Atlas' }), row({ Timestamp: '2026-12-19T00:00:00Z', [PART]: 'Finals' })];
  const d = buildDigest(v, now, opts);
  assert.match(d.body, /- Finals: 1 \(\+1 on last week\)\n- Other parts: Atlas/);
});

test('response-time targets: due date on each report, overdue open reports first, previous digest date shown', () => {
  const h = H.concat('Triage status');
  const v = [h, row({ Timestamp: '2026-12-10T00:00:00Z', [ERR]: 'Yes', Severity: 'Low', [PART]: 'Arcade' }, h), row({ Timestamp: '2026-12-12T00:00:00Z', [ERR]: 'Yes', Severity: 'Critical', [PART]: 'Atlas' }, h),
    row({ Timestamp: '2026-12-20T00:00:00Z', [ERR]: 'Yes', Severity: 'Critical', [PART]: 'Finals' }, h)];
  const d = buildDigest(v, now, { ...opts, lastRun: '2026-12-14' });
  assert.match(d.body, /row 4, respond by 2026-12-21\)/);
  assert.match(d.body, /STILL OPEN FROM EARLIER WEEKS\n- \[Critical\] Atlas, open 9 days, 8 past target \(row 3\)\n- \[Low\] Arcade, open 11 days \(row 2\)/);
  assert.match(d.body, /Previous digest: 2026-12-14\./);
});

test('at most 3 parts are listed in full; the rest are named on one line', () => {
  const v = [H]; for (const p of ['A', 'B', 'C', 'D', 'E']) for (let i = 0; i < p.charCodeAt(0) - 64; i++) v.push(row({ Timestamp: '2026-12-19T00:00:00Z', [PART]: p }));
  const d = buildDigest(v, now, opts);
  assert.match(d.body, /- E: 5 \(\+5 on last week\)\n- D: 4 \(\+4 on last week\)\n- C: 3 \(\+3 on last week\)\n- Other parts: B, A/);
});


test('live A–AF headers are exact, including appended questions and repeated issue type headers', () => {
  assert.equal(H.length, 32);
  assert.deepEqual(H.slice(29), [COL.exercise, COL.recognition, COL.improvement]);
  assert.deepEqual(H.map((h,i)=>h==='Issue type' ? i+1 : null).filter(Boolean), [16,27,29]);
  assert.deepEqual([...missingColumns(H)], []);
  assert.deepEqual([...missingColumns(H.slice(0,29))], H.slice(29));
});

test('playbook counts only approved choices, keeps new improvement text in the sheet, and does not infer learning or safety', () => {
  const part = 'AI Playbook for Medical Students';
  const date = { Timestamp: '2026-12-19T10:00:00Z', [PART]: part };
  const v = [H,
    row({...date, [COL.exercise]:'Evidence interpretation', [COL.recognition]:'Yes', [COL.improvement]:'Synthetic S1234567D and <img src=x>'}),
    row({...date, [COL.exercise]:'Privacy', [COL.recognition]:'No'}),
    row({...date, [COL.exercise]:'None', [COL.recognition]:'Not applicable'}),
    row({...date, [COL.exercise]:'Synthetic private name', [COL.recognition]:'unexpected value'}),
    row({...date, [PART]:'Atlas', [COL.exercise]:'Privacy', [COL.recognition]:'Yes'})];
  const d = buildDigest(v, now, opts);
  assert.equal(d.total,5); assert.equal(d.safety,0);
  assert.match(d.body,/AI Playbook: self-reported feedback only \(not a validated learning outcome\)/);
  assert.match(d.body,/Exercise tried: Evidence interpretation: 1 · Privacy: 1 · None: 1/);
  assert.match(d.body,/Perceived help recognising when to challenge or verify AI advice: Yes: 1 · No: 1 · Not applicable: 1/);
  assert.match(d.body,/Improvements submitted: 1 \(review in sheet: row 2\)/);
  assert.match(d.html,/range=A2/);
  assert.doesNotMatch(d.body+d.html+d.subject,/S1234567D|<img|Synthetic private name|unexpected value/);
  assert.equal(buildAlert(H,v[2],3,opts),null);
});

test('playbook error and existing live clinical and identifier paths retain urgent triage', () => {
  const date = {Timestamp:'2026-12-20T00:00:00Z', [PART]:'AI Playbook for Medical Students'};
  const severe = row({...date,[ERR]:'Yes',Severity:'Could mislead clinical understanding',[COL.improvement]:'S1234567D'});
  const minor = row({...date,[ERR]:'Yes',Severity:'Minor inaccuracy'});
  const typo = row({...date,[ERR]:'Yes',Severity:'Typo or formatting'});
  const ai = row({...date,[COL.clinicalIssue]:'Yes — AI examiner gave a wrong or unsafe answer'});
  const pii = row({...date,[COL.piiCheck]:'No'});
  const d = buildDigest([H,severe,minor,typo,ai,pii],now,opts);
  assert.equal(d.safety,5);
  assert.match(d.body,/Could mislead clinical understanding.*respond by 2026-12-23/);
  assert.match(d.body,/wrong or unsafe AI answer/);
  assert.match(d.body,/patient-identifier paste check did not work/);
  for (const r of [severe,ai,pii]) assert.ok(buildAlert(H,r,3,opts));
  for (const r of [minor,typo]) assert.equal(buildAlert(H,r,3,opts),null);
  assert.doesNotMatch(buildAlert(H,severe,2,opts).body,/S1234567D/);
});

test('legacy identifier title remains recognised in both digest and alert', () => {
  const legacy='Did the patient-identifier paste check work as expected?';
  const h=H.map(x=>x===COL.piiCheck?legacy:x);
  const r=row({Timestamp:'2026-12-20T00:00:00Z',[legacy]:'No'},h);
  assert.deepEqual([...missingColumns(h)],[]);
  assert.equal(buildDigest([h,r],now).safety,1);
  assert.ok(buildAlert(h,r,2,opts));
});
