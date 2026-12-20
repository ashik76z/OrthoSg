# Weekly feedback digest (draft)

`digest.gs` is a Google Apps Script for the **OrthoSG feedback responses** sheet. Once a week it emails the person who installs it a short digest of the last 7 days: error and safety reports first (high severity at the top), then topic requests and suggested changes. It sends only to the installer's own Google address and never edits the sheet. It is not installed anywhere yet.

To install it (about 5 minutes, done by the sheet's owner):

1. Open the sheet, then **Extensions > Apps Script**.
2. Replace the editor's contents with `digest.gs` and save.
3. Choose `installWeeklyTrigger` in the function menu and press **Run**. Google asks you to allow reading the sheet and sending email as you; the script needs both.
4. Optional: run `sendWeeklyDigest` once to see a digest now (it sends nothing if there were no responses this week).

To stop it, open **Triggers** (clock icon) in the Apps Script editor and delete the trigger.

The column names must match the form's questions exactly. `tools/feedback/digest.test.mjs` checks the digest logic against those names.
