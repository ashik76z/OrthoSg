# Weekly viva cards

One JSON file per card, named `wNN-O-slug.json` (week 1 to 13, order within the week). `/viva` shows one card a week, changing at Monday 08:00 Singapore time; when a week has several cards, they take turns in later 13-week rounds. The page is listed in navigation, sitemap and search.

Draft cards and guides stay out of the generated browser bank entirely. Never push unreviewed teaching content to a public repository. To approve a card, after reading its exact wording:

1. Run `node tools/viva/build.mjs --hash content/viva/<file>.json` and copy the hash it prints.
2. In the card, set `approval` to `{"status": "approved", "statement": "Approved for publication by Ashik, D Mmm YYYY", "content_hash": "<hash>"}`.
3. Run `node tools/viva/build.mjs` and commit both files.

Any later change to the wording breaks the hash, and the check fails until the card is approved again or set back to `"draft"` with a null statement and hash.

Cards hold no answers, names, institutions, rooms, dates or session times; the build rejects names, institutions, rooms, dates and times. Cases are fictional.

## References

Every reference was opened and checked against the prompt it supports. Optional fields per reference:

- `for`: the prompts it supports (`q1` to `q5`, `distinction`). The page shows "Evidence: [n]" under each prompt.
- `kind`: `landmark`, `systematic_review`, `guideline`, `review`, `topic_page` or `primary_study` (a cohort, case series or trial that is not a landmark; shown as "Clinical study").
- `support`: one sentence, in our words, on what the source shows. Shown in the references drawer.
- `strength`: `strong`, or `partial` when the source supports only part of the prompt.

A PubMed URL must match its PMID. Never add a DOI or PMID from memory.

## Self-marking

Prompts open one at a time. The learner answers aloud and says how sure they are (guessing, fairly sure, certain); that opens the evidence for that prompt and shows the next one. The exam angle and the common unsafe answer wait until all six are answered. How sure they were is used for one line in the review ("You were certain about question 2 but marked it 5") and is never stored.

Learners mark each answer on the closed 4 to 8 viva scale. The lowest mark sets when to try the card again (4: 2 days, 5: 4, 6: 7, 7: 14, 8: 28). Marks stay in memory unless the learner ticks "Keep my reviews on this device"; then only card slug, date (Singapore), marks and due date are kept in localStorage. Unticking deletes the reviews of every card. Nothing leaves the browser.

## Marking guides (pilot)

`content/viva/guides/<card file>.json` can hold, per prompt, what a 6 covers (`pass`), what lifts it to a 7 or 8 (`higher`), what is not yet sourced (`unsourced`), and the exact source URLs it rests on, which must be references mapped to the same prompt (legacy PMID lists remain supported). Only Perthes disease has one so far, written only from the abstracts of its cited sources. A guide has its own `approval` block and hash (`node tools/viva/build.mjs --hash content/viva/guides/<file>.json`); a card with a guide shows as approved only when both are approved.
