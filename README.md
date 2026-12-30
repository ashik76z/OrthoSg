# OrthoSG public website

This repository contains the sole canonical OrthoSG public website at <https://www.orthosg.org/>.

It is a static HTML, CSS and JavaScript site with no build step, package dependencies, tracking or internal data collection. The homepage links to FRCS/Viva, Finals, research, tools and the line drills.

## Files

```text
index.html       Homepage: a launchpad. Three cards (Viva & Finals, Research, 3D games) and a generated list of every other section
about.html       compact owner and independence statement, review labels, expandable details
home.css         Shared base (tokens, header, footer, search, film) and homepage styles; loaded by index and about
home-motion.css/.js  Homepage motion only (off with reduced motion)
about.css/.js    About page styles and behaviour
site.js          Shared behaviour: compact menu, local search (Ctrl+K, Cmd+K or /), film controls, sharing
site-data.js     GENERATED runtime data for the Daily Round, journeys, previews and search. Do not edit
content/site/registry.json     Single source of truth: resources, visitor pathways, topic journeys, Daily Round viva topics, feedback form
content/about/changelog.json   Change log: only the three most recent changes, shown on the homepage and About; older ones stay in Git history; each entry has a type
tools/site/build.mjs           Builds site-data.js and the generated blocks of index.html and about.html; --check in CI
_archive/                      Sections taken offline (Atlas, SCFE pinning simulator, literature digest, practice games). Never deployed or linked; see _archive/README.md
img/home-hero-bone*              Homepage band artwork (the owner’s Canva design)
404.html, styles.css           Branded not-found page
favicon.svg, og.png, og-home.jpg, sitemap.xml, robots.txt
```

## Shared data: one registry, no duplicate lists

`node tools/site/build.mjs` reads `content/site/registry.json` plus the files that already own each list, so nothing is typed twice:

| List | Owned by |
|---|---|
| Finals formats and topics | `finals/index.html` |
| Change log | `content/about/changelog.json` |

Counts in summaries ("Eleven prompts") are written by the build from these files. The build fails if a link or anchor points nowhere, a topic has fewer than two destinations, a Finals topic is not on /finals, or anything links /fellowship.

### Add a resource, a topic journey or a viva topic

1. Resource: add an entry to `resources` in the registry (with a 640 × 400 preview in `img/`). It appears in the list on Home (with its `short` line), the footer and search.
2. Topic journey: add an entry to `topics` naming a reviewed viva card, a lab drill or a Finals topic (at least two destinations). An optional `source` names the one paper its lesson ends on, as a citation only.
3. Daily Round viva topic: add a topic exactly as written on /finals to `daily.viva_topics`.
4. Run `node tools/site/build.mjs` and commit the regenerated `index.html`, `about.html` and `site-data.js`.

`/games` lists the arcade games (see below). It is in site search and the sitemap (registry `play`), and Home's Games card links to it. It is deliberately not in the menu, the footer or Home's list of sections, which hold teaching pages. The individual game pages are noindex. Nothing publishes by itself: every change reaches the site through a reviewed pull request.

## Arcade games

Just for fun: no teaching, no clinical words, no assessment. Rat Sharpshooting and Comet Reef draw and sound everything in code. Cortex Grove is an isolated static strategy game with original embedded AI-generated fantasy sprites and synthesised sound effects. Gentle effects are the default; intense fantasy splatter is opt-in. The game stores no scores or personal data; the shared site visit counter is unchanged. All three games start muted and remember only an explicit sound choice on this device (games/kit/prefs.js).

- `games/cortex-grove/index.html`: 2.5D lane-defence game, fixed-step engine and original embedded sprite atlas; no dependencies or external requests.
- `games/<game>/rules.js`: the whole game as plain calculation, in fixed steps of 1/60 s. `scene.js`: models and light. `controls.js`: mouse, touch, keys. `main.js`: score bar, words, sounds.
- `games/kit/`: what games share. `run.js` (start, loop, pause, end), `stage.js` (renderer, lowers its resolution on slow devices), `build.js`, `sound.js`, `best.js` (the only file that stores anything, after a tick), `selfcheck.js`.
- `games/three/`: a small build of Three.js r187. Its README says how it is made; `tools/arcade/bundle.json` records its fingerprint.
- `#check` on a game's address offers a one-minute self-check of frame rate and errors (shown by default on previews). `#layout` runs a game without drawing, to test the page in a browser that has no 3D graphics.
- `node --test tools/arcade/*.test.mjs` plays the rules and presses the page's buttons. How a game looks, sounds and feels still needs a person.

## Study-size essay

`/research/study-size/` is an interactive essay on how study size decides whether a real difference gets seen. The data are simulated and nothing in it is clinical. It is linked from Research, Home's list, site search and the sitemap (`essay` in `content/site/registry.json`), and not from the menu or footer.

- `model.js` does the statistics, `scene.js` draws, `app.js` handles the controls, `data.js` holds the simulated throws. No library, no storage, no requests.
- After changing any of them, run `node tools/research/study-size.build.mjs` to redraw the still figures and table, then `node --test tools/research/study-size.test.mjs`.

## Editorial maintenance
- Keep Home and About compact; no new carousel, animation library or content feed. Preserve the existing clinical approval statements and sources.
- Never reuse game scores as professional grades.
- The FRCS index consumes the existing generated card bank; planned topics are labelled and not included in rotation until their questions, references and approval hashes have been reviewed. No private teaching schedules or affiliation references in public pages.
- Run all existing checks and review browser/mobile interactions before deployment. No new dependency, analytics, paid API or backend.

## Search and AI discovery

- `entity` in `content/site/registry.json` holds the one sentence that describes OrthoSG and its editor. The build writes it into the text, search description, sharing card and structured data of Home and About.
- Structured data, canonicals and `sitemap.xml` are generated.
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
