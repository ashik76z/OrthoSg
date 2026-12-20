/**
 * OrthoSG weekly feedback digest (Google Apps Script). DRAFT: not installed anywhere yet.
 * Reads the form responses sheet it is bound to and emails the person who installs it, once a week,
 * the last 7 days' error and safety reports first, then requests for missing topics and suggested changes.
 * It sends to the installer's own address only and changes nothing in the sheet.
 * Install: see tools/feedback/README.md.
 */
var SHEET_NAME = 'Form responses 1';
var COL = {
  time: 'Timestamp', part: 'Which part of OrthoSG is this about?', aiWrong: 'Did the AI give a wrong or unsafe answer?',
  piiCheck: 'Did the patient-identifier paste check work as expected?', missing: 'What was missing?',
  isError: 'Are you reporting an error or unsafe content?', severity: 'Severity', where: 'Where is it? (page or section)',
  shouldSay: 'What should it say?', source: 'Source (if known)', change: 'One thing we should change'
};

/** Pure: turns sheet values into a digest. Exported for the node test. */
function buildDigest(values, now) {
  var head = values[0] || [], idx = {};
  for (var k in COL) idx[k] = head.indexOf(COL[k]);
  var get = function (r, k) { return idx[k] < 0 ? '' : String(r[idx[k]] == null ? '' : r[idx[k]]).trim(); };
  var since = now.getTime() - 7 * 24 * 3600 * 1000;
  var yes = function (s) { return /^yes\b/i.test(s); };
  var clip = function (s) { s = s.replace(/\s+/g, ' '); return s.length > 300 ? s.slice(0, 297) + '...' : s; };
  var safety = [], requests = [], changes = [], total = 0;
  for (var i = 1; i < values.length; i++) {
    var r = values[i], t = new Date(r[idx.time]);
    if (isNaN(t.getTime()) || t.getTime() < since) continue;
    total++;
    var when = t.toISOString().slice(0, 10), part = get(r, 'part') || 'unspecified';
    if (yes(get(r, 'isError')) || yes(get(r, 'aiWrong')) || /^no\b/i.test(get(r, 'piiCheck'))) {
      safety.push({ rank: /high|critical|unsafe/i.test(get(r, 'severity')) ? 0 : 1, line: '[' + (get(r, 'severity') || 'severity not given') + '] ' + when + ' · ' + part +
        (get(r, 'where') ? ' · ' + clip(get(r, 'where')) : '') + (get(r, 'shouldSay') ? '\n    Should say: ' + clip(get(r, 'shouldSay')) : '') +
        (get(r, 'source') ? '\n    Source given: ' + clip(get(r, 'source')) : '') + (/^no\b/i.test(get(r, 'piiCheck')) ? '\n    Patient-identifier paste check did not work as expected' : '') });
    }
    if (get(r, 'missing')) requests.push(when + ' · ' + part + ': ' + clip(get(r, 'missing')));
    if (get(r, 'change')) changes.push(when + ' · ' + part + ': ' + clip(get(r, 'change')));
  }
  safety.sort(function (a, b) { return a.rank - b.rank; });
  var L = ['OrthoSG feedback, last 7 days: ' + total + ' responses, ' + safety.length + ' error or safety reports.', '',
    'ERROR AND SAFETY REPORTS (triage first)'].concat(safety.length ? safety.map(function (s) { return '- ' + s.line; }) : ['- none'],
    ['', 'TOPIC REQUESTS'], requests.length ? requests.map(function (s) { return '- ' + s; }) : ['- none'],
    ['', 'SUGGESTED CHANGES'], changes.length ? changes.map(function (s) { return '- ' + s; }) : ['- none'],
    ['', 'Responses are as submitted and unverified. Open the sheet for the full rows.']);
  return { total: total, safety: safety.length, subject: 'OrthoSG feedback digest: ' + safety.length + ' to triage, ' + total + ' responses', body: L.join('\n') };
}

/** Run weekly by the trigger. Sends nothing when there were no responses. */
function sendWeeklyDigest() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) throw new Error('Sheet "' + SHEET_NAME + '" not found');
  var d = buildDigest(sh.getDataRange().getValues(), new Date());
  if (!d.total) return;
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), d.subject, d.body + '\n\nSheet: ' + ss.getUrl());
}

/** Run once by hand to create the Monday 08:00 trigger (the script's time zone). */
function installWeeklyTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'sendWeeklyDigest') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sendWeeklyDigest').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(8).create();
}

if (typeof module === 'object' && module.exports) module.exports = { buildDigest: buildDigest, COL: COL };
