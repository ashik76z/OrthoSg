# Archive

Sections taken off the site. Nothing here is deployed (`_archive` is in `.vercelignore`), linked, searched, cached offline or listed in the
sitemap; `tools/site/archived.test.mjs` checks that. The repository is public, so the files can still be read on GitHub.

| Section | Was at | Taken offline | Last live commit |
|---|---|---|---|
| Atlas | `/atlas` and its seven pages, and `/lesson/ddh`, `/lesson/perthes`, `/lesson/physis`, `/lesson/scfe` | 29 Dec 2026 | `5c7710c` |
| SCFE pinning simulator | `/lab/scfe-pinning/` | 29 Dec 2026 | `5c7710c` |

- `atlas/site`: the pages as they were. `atlas/lessons`: the four generated lessons and tutor views that opened on an Atlas page.
- `atlas/tools`, `scfe-pinning/pinning.test.mjs`: builders and tests. They keep their old relative paths, so they run only after a restore.
- `atlas/img`: card pictures. `*/approvals.json`: the clinical approval records, word for word.
- Two things moved to the live drill that still needs them, `lab/draw-the-line/`: `three/` and `model.js` (from `atlas/anatomy/`).

To bring a section back, revert the commit that archived it, then rebuild with the scripts in the main README. Its approval counts only if the
content still matches the recorded hash.
