# Archive

Sections taken off the site. Nothing here is deployed (`_archive` is in `.vercelignore`), linked, searched, cached offline or listed in the
sitemap; `tools/site/archived.test.mjs` checks that. The repository is public, so the files can still be read on GitHub.

| Section | Was at | Taken offline | Last live commit |
|---|---|---|---|
| Atlas | `/atlas` and its seven pages, and `/lesson/ddh`, `/lesson/perthes`, `/lesson/physis`, `/lesson/scfe` | 29 Dec 2026 | `5c7710c` |
| SCFE pinning simulator | `/lab/scfe-pinning/` | 29 Dec 2026 | `5c7710c` |
| Literature digest | `/literature` and `/literature/2026-12` | 29 Dec 2026 | `583361c` |
| Practice games | `/games` and its ten games | 29 Dec 2026 | `583361c` |
| Elbow radiograph on Home | the opening of `/` | 29 Dec 2026 | `040bcda` |

- `home`: the radiograph that opened Home, with its credit, licence and the markup that showed it.
- `atlas/site`: the pages as they were. `atlas/lessons`: the four generated lessons and tutor views that opened on an Atlas page.
- `atlas/tools`, `scfe-pinning/pinning.test.mjs`: builders and tests. They keep their old relative paths, so they run only after a restore.
- `literature/site`, `content`, `tools`: the pages, their data, and the builder with its runbook. `literature/workflows`: the sign-off and checking jobs, inactive here.
  The daily job that published by itself was deleted, not archived.
- `games/site`: the old index, the ten games and their films and 3D library. `/games` itself is now a placeholder page.
- `*/img`: card pictures. `*/approvals.json`: the clinical approval records, word for word.
- Two things moved to the live drill that still needs them, `lab/draw-the-line/`: `three/` and `model.js` (from `atlas/anatomy/`).

To bring a section back, revert the commit that archived it, then rebuild with the scripts in the main README. Its approval counts only if the
content still matches the recorded hash.
