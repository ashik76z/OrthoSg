# PARALLAX (private preview)

A browser simulator for reasoning about three dimensions from two-dimensional views. It opens on two synthetic,
schematic elbow-like models seen from the front and asks: *Which lower segment moved towards you?*

Status: unlisted private preview at `/parallax/`. Not linked, not indexed, not cached offline, and listed in
`.vercelignore`, so even a merge to `main` does not publish it. Credit: Ashik.

## Files

```text
parallax/index.html            Lesson, Change one thing, Practice, Cases (one page, four views)
parallax/examiner/index.html   Faculty viva: three prompts, hidden notes, print sheet, learner link
parallax/parallax.css          Darkroom workspace on the shared tokens
parallax/js/engine.js          The one 3D model, transforms, projection, surface view, collisions, measuring
parallax/js/teach.js           Case format, answer keys, verdicts, explanations, validation (all from the engine)
parallax/js/cases.js           GENERATED from content/parallax/cases/*.json by tools/parallax/build.mjs
parallax/js/practice.js        Practice session: in-memory learning map, spaced repeats
parallax/js/stage.js           Draws models and overlays; touch, mouse and keyboard measuring
parallax/js/app.js, examiner.js  The pages
content/parallax/cases/        Case records (parallax-case/1), the single source
tools/parallax/                Build, validator, tests, small DOM for journey tests, evidence renders,
                               standalone build, review queue (private), authoring example, study pack
```

Classic scripts in a fixed order, no modules, no dependencies: the same files run from `file://`.

## The engine

**Axes (right-handed, model units "u", not calibrated):** x is the learner's right in the front view, y is up along
the upper segment, z is towards the learner in the front view (depth). **Origin and pivot:** the centre of the gap
between the segments; bend and turn pivot there.

**Camera:** orthographic, orbiting the y axis by θ. Screen right R = (cos θ, 0, sin θ), up U = (0, 1, 0), towards
the eye F = (−sin θ, 0, cos θ). A point lands at screen x = x cos θ + z sin θ, screen y = y. θ > 0 takes the camera
round to the model's −x side; at +90° depth reads as screen right. A pure depth offset d moves every projected point
by d sin θ (tested at 0°, ±30°, ±90° for d = 0, ±0.6, ±0.9).

**Lower segment transform, in this order:** world = T(lateral, shortening, depth) · Rx(bend) · Ry(turn) · local.
Turn is about the lower segment's own long axis; bend is about the x axis through the pivot (positive swings the far
end towards the learner); then translation (lateral along x, shortening along +y, depth along +z). The upper segment,
its soft-tissue sleeve and the reference bead never move.

**Projection:** each pixel is a ray along F. Every part is a capsule (convex), so entry and exit are found
analytically; parts of one rigid body merge as a union; the line integral
I = Σ bodies [ρ_shell · |outer| + (ρ_core − ρ_shell) · |core|] maps to brightness 1 − exp(−1.5 I) on the darkroom
ground (#081923, never black). Bodies never intersect, so sliding one along the ray leaves every integral and every
8-bit pixel unchanged: the front pair matches exactly. **Surface view:** the same rays, nearest outer hit, Lambert
shading with the light fixed to the camera. **Landmarks** are model points projected by the same formula.

**Ranges:** viewpoint −90° to 90°; depth and lateral ±0.9 u; bend ±25°; turn ±90°; shortening 0 to 0.6 u. Moves that
would make the segments touch, or push any part out of the image at any view, stop at the last clear value and say so.

**Limitations:** schematic capsules, not anatomy, not paediatric, no growth, ossification or healing; no beam
divergence, magnification, scatter, blur or noise; one bend plane (sagittal); orthographic views about one axis only;
uncalibrated units. "Images identical" is judged on rendered pixels at 110 × 182, so sub-pixel differences close to
0° can still register. Answers are computed in the page, so a determined learner could read them in the browser's
developer tools; nothing is hidden server-side because there is no server.

## Case format (`parallax-case/1`)

One record drives the lesson, resident challenge, practice, examiner view and learner link: model and version,
start view and mode, question and choices (always including "I can't tell from this view"), pairs (repeat variants,
including reversed and removed), next views, "what would change your judgement", a measuring task, explanation
templates filled from geometry, branch text per verdict, student, resident and three examiner prompts, discussion
notes, evidence, rights, review state. Answers are never stored: `teach.truth` derives them from the transforms.
See `AUTHORING.md` for a worked example.

**Review states:** `draft` and `clinical-review-needed` are never written to `cases.js`. `geometry-checked` is for
schematic, non-clinical records. `approved` needs `approved_hash` = SHA-256 of the exact record without its review
block (`node tools/parallax/validate.mjs <file>` prints it); any later edit withdraws the record.

## Run, check and roll back

```text
python3 -m http.server 8765        then open http://127.0.0.1:8765/parallax/
node tools/parallax/standalone.mjs /tmp/parallax-offline   then open parallax/index.html from that folder
node tools/parallax/build.mjs --check
node --test tools/parallax/*.test.mjs
bash ci.sh                         every site-checks step plus the release gate
```

Before merge: delete the branch; nothing live changes. After a merge: nothing is served (`.vercelignore`). To
undo the code, `git revert` the PARALLAX commits; the only shared-file edits are listed under Integration.

## Integration map (what changed outside parallax/)

| File | Change | Why |
|---|---|---|
| `.vercelignore` | adds `parallax` | never deployed until the owner removes this line |
| `vercel.json` | `X-Robots-Tag: noindex, nofollow` for `/parallax(.*)` | unlisted if ever deployed |
| `tools/pwa/build.mjs`, `sw.js` | `/parallax` in NEVER | never cached offline on the live site |
| `tools/site/build.mjs` | skips `parallax/` in the shared-shell pass | own header, works from `file://`, own checks |
| `tools/site/rebuild.test.mjs`, `discovery.test.mjs` | treat `parallax/` as unlisted, like the fellowship page; expect its noindex header | same rules as other unlisted pages |
| `tools/pwa/pwa.test.mjs` | asserts `/parallax` is never precached | stricter |
| `.github/workflows/site-checks.yml` | runs the PARALLAX build check and tests; parses its scripts | CI |

**To expose it later (owner's decision):** remove `parallax` from `.vercelignore`; keep the noindex header while
unlisted. Listing it publicly would also need a registry entry, sitemap, search, shared shell and the release gate.

## Maintenance (target: zero spend, under 60 minutes a month)

Routine: none required; the tool has no server, data, accounts or third-party services. Optional monthly
(about 15 minutes): run `node --test tools/parallax/*.test.mjs`, open the preview once on a phone, read the review
queue. **Setup** (one-off): the owner's real-browser walk. **Incidents:** if anything looks wrong, add `parallax`
back to `.vercelignore` (if removed) and redeploy; nothing else depends on it.
