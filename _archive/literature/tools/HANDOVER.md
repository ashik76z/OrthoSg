# Literature digest: deputy handover

For whoever covers the digest when the owner is away. Target: no new recurring spend, at most 60 owner minutes a month.
Everything here uses free GitHub Actions on this public repository and the free PubMed and Crossref APIs.

## What runs, and what it can do on its own
| Job | When | What it may do alone |
|---|---|---|
| Monthly draft (Claude scheduled task, `RUNBOOK.md`) | 3rd of the month | Open a `literature/YYYY-MM` pull request. Never merges. |
| `literature-verify.yml` | Every literature pull request | Check only. |
| `literature-autopublish.yml` (citation release) | Daily 10:23 SGT | After 72 hours of silence, release **citations only**. Never a summary. |
| `literature-publish.yml` (sign-off) | Owner adds `clinically-reviewed` | Record the owner's approval of the exact wording. The owner merges. |

A summary, PICO, design, level of evidence or limitation is public only while `content/site/approvals.json` holds an
approved record (`lit-YYYY-MM-PMID`) whose hash matches the wording. A deputy cannot approve: only the owner's own act
(the label, or a written reply recorded as evidence) can.

## Exceptions (read the daily job summary; nothing else needs watching)
- **Issue not arrived**: the arrival step prints `EXCEPTION` from the 6th (SGT). Run the monthly task by hand, or leave it: the site keeps the last issue and shows dated archive wording after 45 days.
- **Verification failed**: nothing was released; the last good issue stays live. Fix the data on the branch (never the tools), or close the pull request.
- **Retraction, correction or expression of concern** (job warning, `notices` on the article): the summary is withheld automatically. Tell the owner; a corrected summary needs a fresh approval.
- **Contradictory abstract** (`flags` on the draft): left for the owner to judge when reading.

## Withdraw a published summary (minutes)
```
node tools/literature/release.mjs withdraw 2027-01 41234567 --reason "Withdrawn for re-review."
node tools/literature/build.mjs && node tools/site/build.mjs && node tools/pwa/build.mjs
```
Commit on a branch and merge. The page keeps the citation and a dated withdrawal note.

## Roll back a bad release
Revert the release commit on `main` (`git revert <sha>`), then rebuild and check as above. Builds are deterministic,
so a revert restores the last good pages byte for byte; `sw.js` changes version, so offline copies roll over too.

## Approve a summary after its citations were released
The draft wording stays in the pull request's history. Restore it on a new branch (`git checkout <sha> -- content/literature/YYYY-MM.json`),
open a pull request, and the owner reads it and adds `clinically-reviewed`.

## Renewals and recovery
- No paid service, key or domain is used by these jobs. `NCBI_API_KEY` is optional; without it PubMed is slower, not broken.
- Pinned action versions (`actions/checkout`, `actions/setup-node`) need an update roughly yearly when GitHub retires a Node runtime: bump the pinned SHA in all four workflows together.
- Pause everything: set `publish_mode` in `content/literature/config.json` to anything other than `citations_after_hold_window`.

## Owner minutes (budget at most 60 a month)
| Type | Typical | Notes |
|---|---|---|
| Routine | 20 to 30 | Read one pull request's review sheet and add the label, or ignore it (citations release alone). |
| Setup | 0 | Already in place. |
| Incidents | 0 to 15 | Withdrawal or correction. |
Keep a dated line per month in the pull request. If routine time goes over budget, move the digest to every two months first
(change the scheduled task's day-of-month rule), before cutting anything else.
