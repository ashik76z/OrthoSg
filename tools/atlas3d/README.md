# Atlas 3D bundles

Self-hosted, tree-shaken builds of three.js for Atlas pages. No CDN, no runtime dependency.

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
