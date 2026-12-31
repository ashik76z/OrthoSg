/**
 * OrthoSG feedback digest (Google Apps Script). DRAFT: not installed anywhere yet.
 * Bound to the form responses sheet. It reads the sheet and emails the person who installs it:
 *  - every Monday, a digest of the last 7 days: what needs action first (error and safety reports, high severity on
 *    top, each with a link to its row), then the week's numbers against the week before and a 4-week tally,
 *    repeated topic requests grouped with a count, suggested changes, and average ratings by part of the site;
 *  - straight away, a short alert when a new response reports high or critical severity, an unsafe AI answer or a
 *    failed patient-identifier paste check (at most 10 alerts a day).
 * Anything in free text that looks like a patient or personal identifier (NRIC or FIN, phone, email, long number,
 * full date) is replaced before it is emailed, and the digest names the rows to clean up in the sheet.
 * It sends to the installer's own address only and never edits the sheet. Install: see tools/feedback/README.md.
 */
var SHEET_NAME = 'Form responses 1';
var STATUS_COLUMN = 'Triage status'; // optional column the owner may add; "done", "fixed", "closed" or "no action" close a row
var ALERTS_PER_DAY = 10;
var RESPOND_WITHIN_DAYS = { critical: 1, high: 3, medium: 7, low: 14, other: 7 }; // DRAFT targets: the owner sets these
var COL = {
  time: 'Timestamp', part: 'Which part of OrthoSG is this about?', aiWrong: 'Did the AI give a wrong or unsafe answer?',
  clinicalIssue: 'Did you find a clinical error, unsafe AI answer or bug?',
  piiCheck: 'Did the Identifier check work as expected?', missing: 'What was missing?',
  isError: 'Are you reporting an error or unsafe content?', severity: 'Severity', where: 'Where is it? (page or section)',
  shouldSay: 'What should it say?', source: 'Source (if known)', change: 'One thing we should change',
  useful: 'How useful was this?', ease: 'How easy was it to use?',
  exercise: 'Which exercise did you try?',
  recognition: 'Did the exercise help you recognise when to challenge or verify AI advice?',
  improvement: 'What is the single most useful improvement?'
};
var PLAYBOOK = 'AI Playbook for Medical Students';
var EXERCISES = ['Evidence interpretation', 'AI advice and reasoning', 'Privacy', 'Applying evidence to a new context', 'None'];
var RECOGNITION = ['Yes', 'Partly', 'No', 'Not applicable'];
var DAY_MS = 24 * 3600 * 1000;

// Look up exact question titles; retain compatibility with the earlier identifier-check title.
function columnIndex(head, key) {
  var i = head.indexOf(COL[key]);
  return i < 0 && key === 'piiCheck' ? head.indexOf('Did the patient-identifier paste check work as expected?') : i;
}
function severityRank(sev) {
  return /critical/i.test(sev) ? 0 : /high|unsafe|could mislead clinical understanding/i.test(sev) ? 1
    : /medium|moderate/i.test(sev) ? 2 : /low|minor|typo or formatting/i.test(sev) ? 3 : 2;
}
function safetySignals(read) {
  var yes = function (s) { return /^yes\b/i.test(s); };
  var issue = read('clinicalIssue');
  return { err: yes(read('isError')) || yes(issue), ai: yes(read('aiWrong')) || /^yes.*AI examiner gave a wrong or unsafe answer/i.test(issue), pii: /^no\b/i.test(read('piiCheck')) };
}

/** Replace anything that looks like an identifier. Returns the cleaned text and how many were replaced. */
function redact(s) {
  var n = 0, out = String(s == null ? '' : s);
  var rules = [
    [/\b[STFGM]\d{7}[A-Z]\b/gi, '[NRIC/FIN removed]'],
    [/\b(?:MRN|HRN|NRIC|FIN|IC|case|record|hospital|patient)\s*(?:no\.?|number|#|id)?\s*[:#-]?\s*[A-Z]{0,3}\d{4,}[A-Z]?\b/gi, '[record number removed]'],
    [/\b(?:Mr|Mrs|Ms|Mdm|Miss|Mstr|Master|Dr|Prof)\.?\s+[A-Z][a-z'-]+(?:\s+[A-Z][a-z'-]+)?/g, '[name removed]'],
    [/\b(patient|pt|child|boy|girl|son|daughter|baby)(\s+(?:called|named|is))?\s+[A-Z][a-z'-]+\b/g, '$1 [name removed]'],
    [/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email removed]'],
    [/\b\d{1,2}[\/.-]\d{1,2}[\/.-](?:19|20)\d{2}\b|\b(?:19|20)\d{2}-\d{2}-\d{2}\b/g, '[date removed]'],
    [/(?:\+?65[\s-]?)?\b[689]\d{3}[\s-]?\d{4}\b/g, '[phone removed]'],
    [/\b\d{7,}\b/g, '[number removed]']
  ];
  for (var i = 0; i < rules.length; i++) out = out.replace(rules[i][0], function () { n++; var m = arguments; return rules[i][1].replace('$1', typeof m[1] === 'string' ? m[1] : ''); });
  return { text: out, n: n };
}

/** Pure: turns sheet values into a digest. opts: { url, gid } build row links; firstRow is the sheet row of values[1]. */
function buildDigest(values, now, opts) {
  opts = opts || {};
  var head = values[0] || [], idx = {};
  for (var k in COL) idx[k] = columnIndex(head, k);
  var statusIdx = head.indexOf(STATUS_COLUMN);
  var cleaned = {}; // row number -> true when something was redacted
  var raw = function (r, k) { return idx[k] < 0 ? '' : String(r[idx[k]] == null ? '' : r[idx[k]]).trim(); };
  var get = function (r, k, rowNo) { var x = redact(raw(r, k)); if (x.n) cleaned[rowNo] = true; return x.text; };
  var clip = function (s) { s = s.replace(/\s+/g, ' '); return s.length > 300 ? s.slice(0, 297) + '...' : s; };
  var t0 = now.getTime(), since = t0 - 7 * DAY_MS;
  var link = function (rowNo) { return opts.url ? opts.url + '#gid=' + (opts.gid || 0) + '&range=A' + rowNo : ''; };
  var signals = function (r) { return safetySignals(function (k) { return raw(r, k); }); };
  var isSafety = function (r) { var s = signals(r); return s.err || s.ai || s.pii; };
  var isClosed = function (r) { return statusIdx >= 0 && /^(done|fixed|closed|no action|resolved)\b/i.test(String(r[statusIdx] || '').trim()); };
  var rank = severityRank;
  var target = function (sev) { var n = rank(sev); return n === 0 ? RESPOND_WITHIN_DAYS.critical : n === 1 ? RESPOND_WITHIN_DAYS.high : n === 3 ? RESPOND_WITHIN_DAYS.low : /medium|moderate/i.test(sev) ? RESPOND_WITHIN_DAYS.medium : RESPOND_WITHIN_DAYS.other; };

  var weeks = [0, 0, 0, 0], prevSafety = 0, safety = [], older = [], requests = {}, changes = [], parts = {}, prevParts = {}, total = 0, earlier = {};
  var playbook = { exercises: {}, recognition: {}, improvements: [] };
  var countChoice = function (counts, choices, value) { if (choices.indexOf(value) >= 0) counts[value] = (counts[value] || 0) + 1; };
  var placeKey = function (r) { return (raw(r, 'part') || '') + '|' + raw(r, 'where').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); };
  for (var i = 1; i < values.length; i++) {
    var r = values[i], rowNo = i + (opts.firstRow || 2) - 1, t = new Date(r[idx.time]);
    if (isNaN(t.getTime()) || t.getTime() > t0) continue;
    var age = Math.floor((t0 - t.getTime()) / (7 * DAY_MS));
    if (age < 4) weeks[age]++;
    var part = raw(r, 'part') || 'Unspecified';
    if (age === 1) { prevParts[part] = (prevParts[part] || 0) + 1; if (isSafety(r)) prevSafety++; }
    if (age >= 1 && age < 4 && isSafety(r) && raw(r, 'where')) earlier[placeKey(r)] = (earlier[placeKey(r)] || 0) + 1;
    if (t.getTime() < since) {
      if (isSafety(r) && statusIdx >= 0 && !isClosed(r) && t0 - t.getTime() < 90 * DAY_MS) older.push({ late: Math.floor((t0 - t.getTime()) / DAY_MS) - target(raw(r, 'severity')), age: Math.floor((t0 - t.getTime()) / DAY_MS), when: t.toISOString().slice(0, 10), part: part, sev: raw(r, 'severity') || 'severity not given', row: rowNo, link: link(rowNo) });
      continue;
    }
    total++;
    var when = t.toISOString().slice(0, 10);
    var p = parts[part] || (parts[part] = { n: 0, useful: [], ease: [] }); p.n++;
    var u = parseFloat(raw(r, 'useful')), e = parseFloat(raw(r, 'ease'));
    if (u >= 1 && u <= 5) p.useful.push(u);
    if (e >= 1 && e <= 5) p.ease.push(e);
    if (part === PLAYBOOK) {
      countChoice(playbook.exercises, EXERCISES, raw(r, 'exercise'));
      countChoice(playbook.recognition, RECOGNITION, raw(r, 'recognition'));
      // Keep new free text in the response sheet; even unlabelled names can evade pattern redaction.
      if (raw(r, 'improvement')) playbook.improvements.push(rowNo);
    }
    if (isSafety(r) && !isClosed(r)) {
      var signal = signals(r);
      var sev = raw(r, 'severity') || 'severity not given', what = [];
      if (signal.err) what.push('error or unsafe content');
      if (signal.ai) what.push('wrong or unsafe AI answer');
      if (signal.pii) what.push('patient-identifier paste check did not work');
      var next = signal.pii ? 'try the patient-identifier paste check on that page yourself and fix it before anything else'
        : signal.err ? 'check the page against a source you trust, then fix it or record why not'
        : 'run the same prompt again; if the fault repeats, tighten the prompt or add a warning to it';
      var w = raw(r, 'where'), pm = w.match(/(?:https?:\/\/(?:www\.)?orthosg\.org)?(\/[a-z0-9][a-z0-9\/._#-]*)/i);
      var whereTxt = clip(get(r, 'where', rowNo)), sayTxt = clip(get(r, 'shouldSay', rowNo)), srcTxt = clip(get(r, 'source', rowNo));
      safety.push({ by: new Date(t.getTime() + target(sev) * DAY_MS).toISOString().slice(0, 10), redacted: !!cleaned[rowNo], key: placeKey(r), page: pm && !/\s/.test(pm[1]) ? 'https://www.orthosg.org' + pm[1] : '', next: next, rank: rank(sev), t: t.getTime(), sev: sev, when: when, part: part, what: what.join('; '), where: whereTxt,
        shouldSay: sayTxt, source: srcTxt, row: rowNo, link: link(rowNo) });
    }
    var m = clip(get(r, 'missing', rowNo));
    if (m) {
      var key = part + '|' + m.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\b(the|a|an|on|of|for|please|more|add|some)\b/g, ' ').replace(/\s+/g, ' ').trim();
      if (!requests[key]) requests[key] = { text: m, part: part, n: 0, rows: [] };
      requests[key].n++; requests[key].rows.push(rowNo);
    }
    var c = clip(get(r, 'change', rowNo));
    if (c) changes.push({ when: when, part: part, text: c, row: rowNo });
  }
  safety.sort(function (a, b) { return a.rank - b.rank || b.t - a.t; });
  safety.forEach(function (s) { s.recurring = s.where ? earlier[s.key] || 0 : 0; });
  older.sort(function (a, b) { return b.late - a.late; });
  var olderMore = Math.max(0, older.length - 5); older = older.slice(0, 5);
  var reqList = Object.keys(requests).map(function (k) { return requests[k]; }).sort(function (a, b) { return b.n - a.n; });
  var partList = Object.keys(parts).sort(function (a, b) { return parts[b].n - parts[a].n; }).map(function (name) {
    var q = parts[name], avg = function (xs) { return xs.length ? Math.round(xs.reduce(function (s, x) { return s + x; }, 0) / xs.length * 10) / 10 : null; };
    return { name: name, n: q.n, prev: prevParts[name] || 0, useful: q.useful.length >= 3 ? avg(q.useful) : null, nu: q.useful.length, ease: q.ease.length >= 3 ? avg(q.ease) : null, ne: q.ease.length };
  });
  var cleanRows = Object.keys(cleaned).map(Number).sort(function (a, b) { return a - b; });
  var otherClean = cleanRows.filter(function (n) { return !safety.some(function (s) { return s.row === n; }); });
  var changedParts = partList.filter(function (q) { return q.n !== q.prev || q.useful != null || q.ease != null; })
    .sort(function (a, b) { return Math.abs(b.n - b.prev) - Math.abs(a.n - a.prev); }).slice(0, 3);
  var sameParts = partList.filter(function (q) { return changedParts.indexOf(q) < 0; }).map(function (q) { return q.name; });
  var high = safety.filter(function (s) { return s.rank <= 1; }).length;
  var delta = function (a, b) { var d = a - b; return d === 0 ? 'same as last week' : (d > 0 ? '+' : '') + d + ' on last week'; };

  var countLine = function (counts, choices) { return choices.filter(function (c) { return counts[c]; }).map(function (c) { return c + ': ' + counts[c]; }).join(' · ') || 'none'; };
  var playbookSeen = parts[PLAYBOOK] && (idx.exercise >= 0 || idx.recognition >= 0 || idx.improvement >= 0);
  var playbookTitle = 'AI Playbook: self-reported feedback only (not a validated learning outcome)';
  var playbookExercise = 'Exercise tried: ' + countLine(playbook.exercises, EXERCISES);
  var playbookRecognition = 'Perceived help recognising when to challenge or verify AI advice: ' + countLine(playbook.recognition, RECOGNITION);

  // ---- plain text ----
  var L = ['OrthoSG feedback, week to ' + new Date(t0).toISOString().slice(0, 10), ''];
  L.push('NEEDS ACTION: ' + (safety.length ? safety.length + ' error or safety report' + (safety.length === 1 ? '' : 's') + (high ? ' (' + high + ' high or critical)' : '') : 'nothing new'));
  if (otherClean.length) L.push('Possible identifiers were removed from other answers too. Clear them from the sheet: row ' + otherClean.join(', '));
  if (opts.held) L.push(opts.held + ' urgent alert' + (opts.held === 1 ? ' was' : 's were') + ' held back this week by the limit of ' + ALERTS_PER_DAY + ' a day; those reports are listed below.');
  L.push('');
  safety.forEach(function (s, j) {
    L.push((j + 1) + '. [' + s.sev + '] ' + s.part + (s.where ? ' · ' + s.where : '') + ' (' + s.when + ', row ' + s.row + ', respond by ' + s.by + ')');
    L.push('   Reported: ' + s.what);
    if (s.recurring) L.push('   Recurring: the same place was reported ' + s.recurring + ' more time' + (s.recurring === 1 ? '' : 's') + ' in the 3 weeks before.');
    if (s.redacted) L.push('   Possible identifiers removed here. Clear them from row ' + s.row + ' of the sheet.');
    if (s.shouldSay) L.push('   Reporter wrote: ' + s.shouldSay);
    if (s.source) L.push('   Source given (unverified): ' + s.source);
    if (s.page) L.push('   Page: ' + s.page);
    L.push('   Next: ' + s.next + (statusIdx >= 0 ? ', then mark the row in "' + STATUS_COLUMN + '"' : '') + '.');
  });
  if (older.length) {
    L.push('', 'STILL OPEN FROM EARLIER WEEKS');
    older.forEach(function (s) { L.push('- [' + s.sev + '] ' + s.part + ', open ' + s.age + ' days' + (s.late > 0 ? ', ' + s.late + ' past target' : '') + ' (row ' + s.row + ')'); });
    if (olderMore) L.push('- and ' + olderMore + ' more: filter the sheet for rows with no "' + STATUS_COLUMN + '"');
  }
  L.push('', 'THIS WEEK IN NUMBERS',
    '- Responses: ' + total + ' (' + delta(total, weeks[1]) + ')',
    '- Error and safety reports: ' + safety.length + ' (' + delta(safety.length, prevSafety) + ')',
    '- Last 4 weeks, oldest first: ' + weeks.slice().reverse().join(' · '));
  changedParts.forEach(function (q) {
    L.push('- ' + q.name + ': ' + q.n + ' (' + delta(q.n, q.prev) + ')' + (q.useful != null ? ', useful ' + q.useful + '/5 (' + q.nu + ' ratings)' : '') + (q.ease != null ? ', easy to use ' + q.ease + '/5 (' + q.ne + ' ratings)' : ''));
  });
  if (sameParts.length) L.push('- Other parts: ' + sameParts.join(', '));
  if (playbookSeen) {
    L.push('', playbookTitle, '- ' + playbookExercise, '- ' + playbookRecognition,
      '- Improvements submitted: ' + playbook.improvements.length + (playbook.improvements.length ? ' (review in sheet: row ' + playbook.improvements.join(', ') + ')' : ''));
  }
  L.push('', 'TOPIC REQUESTS' + (reqList.length ? ', most asked first' : ''));
  if (!reqList.length) L.push('- none');
  reqList.forEach(function (q) { L.push('- ' + (q.n > 1 ? q.n + ' × ' : '') + q.part + ': ' + q.text + ' (row ' + q.rows.join(', ') + ')'); });
  if (reqList.some(function (q) { return q.n > 1; })) L.push('Next: topics asked for more than once are worth adding to the roadmap.');
  L.push('', 'SUGGESTED CHANGES');
  if (!changes.length) L.push('- none');
  changes.forEach(function (c) { L.push('- ' + c.part + ': ' + c.text + ' (row ' + c.row + ')'); });
  L.push('', (opts.lastRun ? 'Previous digest: ' + opts.lastRun + '. ' : '') + 'As submitted and unverified. Identifier-like text removed; the sheet is unchanged.');

  // ---- HTML (same content, for phones and screen readers) ----
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var a = function (href, text) { return href ? '<a href="' + esc(href) + '" style="color:#06615c">' + esc(text) + '</a>' : esc(text); };
  var H = ['<div style="font:16px/1.5 Arial,sans-serif;color:#101820;max-width:640px">',
    '<h1 style="font-size:20px;margin:0 0 8px">OrthoSG feedback, week to ' + esc(new Date(t0).toISOString().slice(0, 10)) + '</h1>',
    '<h2 style="font-size:17px;margin:16px 0 6px;color:' + (safety.length ? '#9b2c1c' : '#06615c') + '">Needs action: ' + esc(safety.length ? safety.length + ' error or safety report' + (safety.length === 1 ? '' : 's') + (high ? ' (' + high + ' high or critical)' : '') : 'nothing new') + '</h2>'];
  if (opts.held) H.push('<p>' + opts.held + ' urgent alert' + (opts.held === 1 ? ' was' : 's were') + ' held back this week by the daily limit; those reports are listed below.</p>');
  if (otherClean.length) H.push('<p style="background:#fbeede;padding:8px;border-radius:6px">Possible identifiers were removed from other answers too. Clear them from the sheet: row ' + esc(otherClean.join(', ')) + '.</p>');
  if (safety.length) {
    H.push('<ol style="padding-left:20px">');
    safety.forEach(function (s) {
      H.push('<li style="margin-bottom:10px"><strong>[' + esc(s.sev) + '] ' + esc(s.part) + (s.where ? ' · ' + esc(s.where) : '') + '</strong> (' + esc(s.when) + ', ' + a(s.link, 'open row ' + s.row) + ', respond by ' + esc(s.by) + ')<br>Reported: ' + esc(s.what) +
        (s.redacted ? '<br><span style="background:#fbeede">Possible identifiers removed here. Clear them from row ' + s.row + ' of the sheet.</span>' : '') +
        (s.recurring ? '<br><strong>Recurring:</strong> the same place was reported ' + s.recurring + ' more time' + (s.recurring === 1 ? '' : 's') + ' in the 3 weeks before.' : '') +
        (s.shouldSay ? '<br>Reporter wrote: ' + esc(s.shouldSay) : '') + (s.source ? '<br>Source given (unverified): ' + esc(s.source) : '') + (s.page ? '<br>' + a(s.page, 'Open the page') : '') + '<br><em>Next: ' + esc(s.next) + '.</em></li>');
    });
    H.push('</ol>');
  }
  if (older.length) {
    H.push('<h2 style="font-size:17px;margin:16px 0 6px">Still open from earlier weeks</h2><ul>');
    older.forEach(function (s) { H.push('<li>[' + esc(s.sev) + '] ' + esc(s.part) + ', open ' + s.age + ' days' + (s.late > 0 ? ', <strong>' + s.late + ' past target</strong>' : '') + ' (' + a(s.link, 'open row ' + s.row) + ')</li>'); });
    if (olderMore) H.push('<li>and ' + olderMore + ' more</li>');
    H.push('</ul>');
  }
  H.push('<h2 style="font-size:17px;margin:16px 0 6px">This week in numbers</h2>',
    '<p>' + total + ' responses (' + esc(delta(total, weeks[1])) + '), ' + safety.length + ' error or safety reports (' + esc(delta(safety.length, prevSafety)) + '). Last 4 weeks, oldest first: ' + esc(weeks.slice().reverse().join(' · ')) + '.</p>');
  if (changedParts.length) {
    H.push('<table style="border-collapse:collapse;width:100%;font-size:15px"><caption style="text-align:left;color:#4c5966">Responses and average ratings by part of the site</caption><thead><tr>' +
      ['Part', 'This week', 'Change', 'Useful', 'Easy'].map(function (x) { return '<th scope="col" style="text-align:left;border-bottom:1px solid #d9dfe0;padding:4px">' + x + '</th>'; }).join('') + '</tr></thead><tbody>');
    changedParts.forEach(function (q) {
      H.push('<tr><th scope="row" style="text-align:left;padding:4px;font-weight:400">' + esc(q.name) + '</th><td style="padding:4px">' + q.n + '</td><td style="padding:4px">' + esc(delta(q.n, q.prev).replace(' on last week', '')) +
        '</td><td style="padding:4px">' + (q.useful != null ? q.useful + '/5 (' + q.nu + ')' : '–') + '</td><td style="padding:4px">' + (q.ease != null ? q.ease + '/5 (' + q.ne + ')' : '–') + '</td></tr>');
    });
    H.push('</tbody></table>');
  }
  if (sameParts.length) H.push('<p>Other parts: ' + esc(sameParts.join(', ')) + '.</p>');
  if (playbookSeen) {
    H.push('<h2 style="font-size:17px;margin:16px 0 6px">' + esc(playbookTitle) + '</h2><ul><li>' + esc(playbookExercise) + '</li><li>' + esc(playbookRecognition) + '</li><li>Improvements submitted: ' + playbook.improvements.length +
      (playbook.improvements.length ? ' (review in sheet: ' + playbook.improvements.map(function (n) { return a(link(n), 'row ' + n); }).join(', ') + ')' : '') + '</li></ul>');
  }
  H.push('<h2 style="font-size:17px;margin:16px 0 6px">Topic requests' + (reqList.length ? ', most asked first' : '') + '</h2><ul>' + (reqList.length ? reqList.map(function (q) {
    return '<li>' + (q.n > 1 ? '<strong>' + q.n + ' ×</strong> ' : '') + esc(q.part) + ': ' + esc(q.text) + ' (' + q.rows.map(function (n) { return a(link(n), 'row ' + n); }).join(', ') + ')</li>';
  }).join('') : '<li>none</li>') + '</ul>');
  H.push('<h2 style="font-size:17px;margin:16px 0 6px">Suggested changes</h2><ul>' + (changes.length ? changes.map(function (c) { return '<li>' + esc(c.part) + ': ' + esc(c.text) + ' (' + a(link(c.row), 'row ' + c.row) + ')</li>'; }).join('') : '<li>none</li>') + '</ul>');
  H.push('<p style="color:#4c5966;font-size:14px">' + (opts.lastRun ? 'Previous digest: ' + esc(opts.lastRun) + '. ' : '') + 'As submitted and unverified. Identifier-like text removed; the sheet is unchanged. Averages need 3 ratings (count in brackets).</p></div>');

  var subject = 'OrthoSG: ' + (safety.length ? safety.length + ' to triage' + (high ? ' (' + high + ' high)' : '') : 'none to triage') + ' · ' + total + ' responses' + (older.length + olderMore ? ' · ' + (older.length + olderMore) + ' open' : '');
  return { total: total, safety: safety.length, high: high, open: older.length + olderMore, redactedRows: cleanRows, requests: reqList.length, subject: subject, body: L.join('\n'), html: H.join('') };
}

/** Pure: should this one response raise an immediate alert? Returns the alert or null. The alert carries only the
 *  severity, what kind of report it is, where it is and a link to the row; the reporter's own text stays in the sheet. */
function buildAlert(head, row, rowNo, opts) {
  opts = opts || {};
  var col = function (k) { var i = columnIndex(head, k); return i < 0 ? '' : String(row[i] == null ? '' : row[i]).trim(); };
  var sev = col('severity'), signal = safetySignals(col), ai = signal.ai, pii = signal.pii, err = signal.err;
  if (!(err || ai || pii)) return null;
  if (!(severityRank(sev) <= 1 || ai || pii)) return null;
  var what = [err ? 'error or unsafe content' : '', ai ? 'wrong or unsafe AI answer' : '', pii ? 'patient-identifier paste check did not work' : ''].filter(String).join('; ');
  var where = redact(col('where')).text.replace(/\s+/g, ' ').slice(0, 80);
  var href = opts.url ? opts.url + '#gid=' + (opts.gid || 0) + '&range=A' + rowNo : '';
  return { subject: 'OrthoSG urgent: ' + (sev || 'safety report') + ' · ' + (col('part') || 'part not given'),
    body: 'A new response needs action before the weekly digest.\n\nSeverity: ' + (sev || 'not given') + '\nReported: ' + what + '\nPart: ' + (col('part') || 'not given') +
      (where ? '\nWhere: ' + where : '') + '\nRow ' + rowNo + (href ? ': ' + href : '') + '\n\nThe reporter\'s own words are in the sheet, not in this email. As submitted and unverified.' };
}

/** Run weekly by the trigger. Sends nothing when there were no responses and nothing is still open. */
function sendWeeklyDigest() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) throw new Error('Sheet "' + SHEET_NAME + '" not found');
  var props = PropertiesService.getScriptProperties(), held = 0, now = new Date();
  for (var i = 0; i < 7; i++) held += +(props.getProperty('held-' + Utilities.formatDate(new Date(now.getTime() - i * DAY_MS), Session.getScriptTimeZone(), 'yyyy-MM-dd')) || 0);
  var d = buildDigest(sh.getDataRange().getValues(), now, { url: ss.getUrl(), gid: sh.getSheetId(), held: held, lastRun: props.getProperty('last-digest') || '' });
  if (!d.total && !d.open) return;
  MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), subject: d.subject, body: d.body + '\n\nSheet: ' + ss.getUrl(), htmlBody: d.html });
  props.setProperty('last-digest', Utilities.formatDate(now, Session.getScriptTimeZone(), 'yyyy-MM-dd'));
}

/** Run by hand to see this week's digest now, even in an empty week. */
function sendTestDigest() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) throw new Error('Sheet "' + SHEET_NAME + '" not found');
  var d = buildDigest(sh.getDataRange().getValues(), new Date(), { url: ss.getUrl(), gid: sh.getSheetId() });
  MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), subject: 'TEST ' + d.subject, body: d.body + '\n\nSheet: ' + ss.getUrl(), htmlBody: d.html });
}

/** Run by the form-submit trigger: emails at once for high or critical reports, at most ALERTS_PER_DAY a day. */
function alertOnSubmit(e) {
  var sh = e && e.range ? e.range.getSheet() : null;
  if (!sh || sh.getName() !== SHEET_NAME) return;
  var rowNo = e.range.getRow(), head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0], row = sh.getRange(rowNo, 1, 1, sh.getLastColumn()).getValues()[0];
  var ss = sh.getParent(), alert = buildAlert(head, row, rowNo, { url: ss.getUrl(), gid: sh.getSheetId() });
  if (!alert) return;
  var props = PropertiesService.getScriptProperties(), today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var count = props.getProperty('alerts-' + today) || '0';
  if (+count >= ALERTS_PER_DAY) { props.setProperty('held-' + today, String(+(props.getProperty('held-' + today) || 0) + 1)); return; }
  props.setProperty('alerts-' + today, String(+count + 1));
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), alert.subject, alert.body);
}

/** Pure: which of the columns the digest reads are missing from the header row. */
function missingColumns(head) { var out = []; for (var k in COL) if (columnIndex(head || [], k) < 0) out.push(COL[k]); return out; }

/** Run once by hand: checks the sheet, creates the Monday 08:00 digest (script time zone) and the alert on new
 *  responses, then sends a TEST digest so you can see it works. */
function installTriggers() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  if (!sh) throw new Error('No sheet named "' + SHEET_NAME + '". Rename the responses tab or change SHEET_NAME at the top of the script.');
  var missing = missingColumns(sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0]);
  if (missing.length) throw new Error('These form questions are missing or renamed: ' + missing.join(' | '));
  ScriptApp.getProjectTriggers().forEach(function (t) { if (['sendWeeklyDigest', 'alertOnSubmit'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sendWeeklyDigest').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(8).create();
  ScriptApp.newTrigger('alertOnSubmit').forSpreadsheet(SpreadsheetApp.getActiveSpreadsheet()).onFormSubmit().create();
  sendTestDigest();
}
/** Kept for anyone following the first draft's instructions. */
function installWeeklyTrigger() { installTriggers(); }

if (typeof module === 'object' && module.exports) module.exports = { buildDigest: buildDigest, buildAlert: buildAlert, redact: redact, missingColumns: missingColumns, COL: COL, STATUS_COLUMN: STATUS_COLUMN };
