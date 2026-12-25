# Atlas 3D

## SCFE model

Self-hosted, tree-shaken build of three.js. No CDN, no runtime dependency.

| Source | Output | three.js |
|---|---|---|
| `scfe3d.src.js` | `/atlas/scfe/scfe3d.js` | 0.187.0 (MIT, see `/atlas/scfe/THREE-LICENSE.txt`) |

Rebuild (from the repository root, in a scratch directory with three and esbuild installed):

```sh
npm i --prefix /tmp/threepkg three@0.187.0 esbuild
NODE_PATH=/tmp/threepkg/node_modules /tmp/threepkg/node_modules/.bin/esbuild tools/atlas3d/scfe3d.src.js \
  --bundle --format=esm --minify --target=es2020 --legal-comments=none --outfile=atlas/scfe/scfe3d.js
```

The geometry is schematic (primitive shapes), not an anatomical model. Clinical review is required before publishing changes.

## 3D elbow (/atlas/elbow-ossification)

`elbow.build.mjs` divides the real right humerus, radius and ulna (BodyParts3D, credit as below) along growth plates and adds six ossification
centres. The outer bone shapes are real; the growth plates and the centres are illustrations placed by hand, and the page says so.
`atlas/elbow-ossification/elbow3d.js` is the source and is loaded as written. Ages come from the page script, not the model.
Without WebGL the page shows the earlier flat drawing, driven by the same slider.

```sh
node tools/atlas3d/elbow.build.mjs <bodyparts3d folder> <three package folder>
node --test tools/atlas3d/elbow.test.mjs
```

## 3D anatomy (/atlas/anatomy)

Nothing is bundled. `atlas/anatomy/anatomy3d.js` is the source and is loaded as written; an import map points it at three.js 0.187.0,
copied unchanged into `atlas/anatomy/three/` (`build/three.module.js`, `build/three.core.js`, `examples/jsm/controls/OrbitControls.js`, MIT licence beside them).

The shapes come from BodyParts3D 4.0, © The Database Center for Life Science licensed under CC Attribution 4.0 International
(https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html). The credit line on the page is a licence condition: keep it.
`anatomy.build.mjs` picks the parts of each region, simplifies them and writes `atlas/anatomy/models/`. It needs the downloaded
dataset and three.js outside the repository; see the header of the file. Routine site work never needs it.

```sh
node tools/atlas3d/anatomy.build.mjs <bodyparts3d folder> <three package folder>
node --test tools/atlas3d/anatomy.test.mjs
```

It is one adult male. It has no growth plates, menisci, cruciate ligaments, nerves, deep femoral artery, medial circumflex femoral artery or T12/L1 disc.
Changing a part name or a model changes the revision, so the page goes back to clinical review.

## Lab figures (/lab/draw-the-line and /lab/scfe-pinning)

`lab.build.mjs` poses the BodyParts3D bones in one standard view for each drill, measures the reference landmarks from the same bones and
writes `lab/draw-the-line/landmarks.js`, `lab/draw-the-line/bones/bones.{bin,json}` and `lab/scfe-pinning/bones.{bin,json}`. It also writes
the bone and simulated-film pictures as PNG into the folder given last; save each as WebP under the same name in `lab/draw-the-line/bones/`.
Growth plates, ossification centres, fractures and displacements are placed by hand: the donor is an adult. `sdf.mjs` cuts the shapes and
`raster.mjs` draws the pictures. `lab/scfe-pinning/film.js` works out the pinning views in the browser and has no part in the scoring.

```sh
node tools/atlas3d/lab.build.mjs <bodyparts3d folder> <three package folder> <picture folder>
node --test tools/lab/drills.test.mjs tools/lab/pinning.test.mjs && node tools/lab/films.test.mjs
```
