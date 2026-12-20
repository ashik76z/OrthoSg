# Weekly viva cards

One JSON file per card, named `wNN-O-slug.json` (week 1 to 13, order within the week). `/viva` shows one card a week, changing at Monday 00:00 Singapore time; when a week has several cards, they take turns in later 13-week rounds. The page is unlisted: noindex, and not in the navigation, sitemap or search.

Every card stays marked "Draft, awaiting clinical review" until it is approved. To approve a card, after reading its exact wording:

1. Run `node tools/viva/build.mjs --hash content/viva/<file>.json` and copy the hash it prints.
2. In the card, set `approval` to `{"status": "approved", "statement": "Approved for publication by A/Prof Mohd Ashik, D Mmm YYYY", "content_hash": "<hash>"}`.
3. Run `node tools/viva/build.mjs` and commit both files.

Any later change to the wording breaks the hash, and the check fails until the card is approved again or set back to `"draft"` with a null statement and hash.

Cards hold no answers, names, institutions, rooms, dates or session times; the build rejects them. Cases are fictional. References are listed only when they were given in the source and checked; otherwise the list stays empty.
