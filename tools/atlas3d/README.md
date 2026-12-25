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
