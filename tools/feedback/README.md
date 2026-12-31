# Feedback digest and urgent alerts (draft)

`digest.gs` is a Google Apps Script for the **OrthoSG feedback responses** sheet. This repository copy is a draft; live installation is not verified.

What it sends, only to the Google address of whoever installs it:

- **Every Monday at 08:00** (the script's time zone): the last 7 days. It opens with what needs action: error and safety reports, critical and high first, each with what was reported, a suggested next step and a link straight to its row. Reports about a place already reported in the 3 weeks before are marked as recurring. Then the week's numbers against the week before, a 4-week tally, responses and average ratings by part of the site (shown once a part has 3 ratings), topic requests grouped with a count (most asked first) and suggested changes. The AI Playbook branch reports exercise choices and perceived help as self-reported feedback only (not validated learning outcomes), plus row links for submitted improvements; the new free-text answer stays in the sheet. Nothing is sent in a week with no responses and nothing still open.
- **Straight away**, when a new response reports critical or high severity (including the live form choice “Could mislead clinical understanding”), an unsafe AI answer or a failed patient-identifier paste check: a short alert with the severity, the kind of report, where it is and a link to the row. The reporter's own words stay in the sheet. At most 10 alerts a day; the next digest says if any were held back.

Privacy: anything in the free-text answers that looks like an identifier (NRIC or FIN, record or case numbers, names after a title such as Mr, Mrs or Dr or after words like patient or child, phone number, email, full date, a run of 7 or more digits) is replaced before it is emailed, and the digest lists those rows so you can clear them from the sheet. The script never edits the sheet.

Each error or safety report shows a "respond by" date from draft targets set at the top of the script (critical 1 day, high 3, medium 7, low 14; change them to suit). Each digest also says when the previous one went out, so a stopped schedule is easy to spot.

Optional: add a column headed **Triage status** to the sheet. Rows marked done, fixed, closed, resolved or no action drop out of the digest; error and safety reports from earlier weeks that are not marked appear under "Still open from earlier weeks" for up to 90 days (the 5 oldest are listed, with a count of the rest).

For an owner-approved first installation only (not required for this repository integration; do not reinstall existing triggers):

1. Open the sheet, then **Extensions > Apps Script**.
2. Replace the editor's contents with `digest.gs` and save.
3. Check **Project Settings > Time zone** is your own (for example Singapore), so Monday 08:00 is yours.
4. Choose `installTriggers` in the function menu and press **Run**. Google asks you to allow reading the sheet and sending email as you; the script needs both. It first checks the sheet has every question it reads (and names any that are missing or renamed), then sets up both triggers and emails you a TEST digest so you can see it works.
5. Any time: run `sendTestDigest` to get this week's digest now.

To stop it, open **Triggers** (clock icon) in the Apps Script editor and delete both triggers.

The script resolves columns by the full Google Form question titles, not position. On 31 Dec 2026 the live response sheet retained A–AC and appended AD “Which exercise did you try?”, AE “Did the exercise help you recognise when to challenge or verify AI advice?”, and AF “What is the single most useful improvement?”. Blank historical answers are supported. The live identifier-check title is “Did the Identifier check work as expected?”; the earlier title remains accepted. The form’s clinical error/unsafe AI/bug question also feeds existing triage; minor inaccuracy and typo/formatting retain low priority. The updated script does not change the sheet, form or triggers. `tools/feedback/digest.test.mjs` checks the digest against those names, and checks the redaction, grouping, trends and alerts.

The identifier check works by pattern, so it can miss a name with no title or an unusual number format. It reduces what leaves the sheet; it does not replace clearing the sheet.
