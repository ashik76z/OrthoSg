# OrthoSG public website

This repository contains the sole canonical OrthoSG public website at <https://www.orthosg.org/>.

It is a static HTML, CSS and JavaScript site with no build step, package dependencies, tracking or internal data collection. The homepage links to the Atlas, FRCS/Viva, Finals, evidence digest, research, tools and Practice Lab.

## Files

```text
index.html       Homepage: the opening film and question, the compact editorial homepage, learning journeys, expandable literature highlights
about.html       compact owner and independence statement, review labels, expandable details
home.css         Shared base (tokens, header, footer, search, film) and homepage styles; loaded by index and about
home-motion.css/.js  Homepage motion only (off with reduced motion)
about.css/.js    About page styles and behaviour
site.js          Shared behaviour: compact menu, local search (Ctrl+K, Cmd+K or /), film controls, sharing
site-data.js     GENERATED runtime data for the Daily Round, journeys, previews and search. Do not edit
content/site/registry.json     Single source of truth: resources, visitor pathways, topic journeys, Daily Round viva topics, feedback form
content/about/changelog.json   Change log: only the three most recent changes, shown on the homepage and About; older ones stay in Git history; each entry has a type
tools/site/build.mjs           Builds site-data.js and the generated blocks of index.html and about.html; --check in CI
tools/site/atlas-pages.mjs     Atlas page breadcrumb, review line, contents and previous/next, from each page's own headings and approval line
atlas/atlas-index.js, atlas/atlas-page.js  Atlas region filter, opt-in "opened" marks (this device only), current-section highlight
img/home-dark-*.webp|.jpg      Homepage opening plate (derived from the earlier homepage cover artwork)
404.html, styles.css           Branded not-found page
favicon.svg, og.png, og-home.jpg, sitemap.xml, robots.txt
```

## Shared data: one registry, no duplicate lists

`node tools/site/build.mjs` reads `content/site/registry.json` plus the files that already own each list, so nothing is typed twice:

| List | Owned by |
|---|---|
| Atlas pages (title, description, approval) | `atlas/index.html` order and each `atlas/<slug>/index.html` |
| Games | the `GAMES` list in `games/index.html` |
| Finals formats and topics | `finals/index.html` |
| Papers | published issues in `content/literature/*.json` |
| Change log | `content/about/changelog.json` |

Counts in summaries ("Six so far", "Eleven prompts", "Ten short games") are written by the build from these files. The build fails if a link or anchor points nowhere, a topic has fewer than two destinations, a Finals topic is not on /finals, or anything links /fellowship.

### Add a resource, a topic journey or a viva topic

1. Resource: add an entry to `resources` in the registry (with a 640 × 400 preview in `img/`). It appears in the homepage index, About chapter 04, the footer and search.
2. Topic journey: add an entry to `topics` naming existing Atlas slugs, a Finals topic, game slugs and a regular expression for paper titles. Papers join automatically as new digest issues are published.
3. Daily Round viva topic: add a topic exactly as written on /finals to `daily.viva_topics`.
4. Run `node tools/site/build.mjs` and commit the regenerated `index.html`, `about.html` and `site-data.js`.

New Atlas pages and games need no registry change: link the page from `atlas/index.html` (a card with a `data-region` and a 640 × 400 `img/atlas-<slug>.webp`) or add it to the Practice Lab list, then rebuild. An Atlas page needs `<h1><span class="h1-t">` + its title, the `site:crumbs`, `site:trust`, `site:toc` and `site:pn` markers, and `/atlas/atlas-page.js`. The literature workflows run the site build after each issue.

## Editorial maintenance
- Review dates: every approved item in `content/site/approvals.json` has a `review_by` date, and viva cards take theirs from `viva_review` by rotation week. After that day the page says its review is overdue. No check fails and nothing is taken down.
- Visit counts: every page loads the host's counter. Lab, Viva, Tools and Games pages load `/visits.js` first, which removes anything after `?` or `#`.
- The literature digest is paused (`publish_mode` in `content/literature/config.json`), so its pages are labelled as an archive.
- Keep Home and About compact; no new carousel, animation library or content feed. Preserve the existing clinical approval statements and sources.
- The Practice Lab features three high-value drills. Seven discontinued discovery entries have archive:true; preserve their existing direct routes and noindex while evaluating consolidation. Never reuse game scores as professional grades.
- The FRCS index consumes the existing generated card bank; planned topics are labelled and not included in rotation until their questions, references and approval hashes have been reviewed. No private teaching schedules or affiliation references in public pages.
- Run all existing checks and review browser/mobile interactions before deployment. No new dependency, analytics, paid API or backend.

## Search and AI discovery

- `entity` in `content/site/registry.json` holds the one sentence that describes OrthoSG and its editor. The build writes it into the text, search description, sharing card and structured data of Home and About.
- Structured data, canonicals and `sitemap.xml` are generated. Atlas dates come from the approval register only.
- `robots.txt` is open to search and AI crawlers. Unlisted pages (`/fellowship`, `/slides`) are kept out of results by their own `noindex, nofollow` tag and the `X-Robots-Tag` header in `vercel.json`, not by robots.txt.
- Do not create a top-level `public/` folder: Vercel would then publish only that folder.
- `node --test tools/site/discovery.test.mjs` checks all of this.

## Fellowship privacy boundary

The fellowship page is unlisted and accessible by direct URL only. Keep the fellowship resource invisible in the registry, omit links from all public pages and site search, exclude it from the sitemap, preserve the noindex meta tag, and never cache it offline. This is not authentication; the page and public repository must contain no confidential data. The fellowship CI check protects this boundary against accidental relisting.

## Local preview

Serve this directory with any static HTTP server. Opening files directly is insufficient for route and missing-asset checks.

## Hosting and redirects

Vercel is the current host. Do not add redirect-stub HTML files to this repository.

## Release boundary

Do not push or deploy without explicit authorisation. Before release, verify responsive layout, internal navigation, prompt copying, protected external destinations, browser-console errors and missing assets. Deleted files remain recoverable from Git history.
