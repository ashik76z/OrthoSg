# 3D shapes for the lab

`lab/draw-the-line/view3d.js` and `model.js` are the source and are loaded as written; an import map points them at three.js 0.187.0,
copied unchanged into `lab/draw-the-line/three/` (`build/three.module.js`, `build/three.core.js`, `examples/jsm/controls/OrbitControls.js`,
MIT licence beside them). `pack.mjs` writes the shapes and `model.js` reads them.

The shapes come from BodyParts3D 4.0, © The Database Center for Life Science licensed under CC Attribution 4.0 International
(https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html). The credit line on the page is a licence condition: keep it.
The builders for the Atlas models are in `_archive/atlas/tools/`.

## Lab figures (/lab/draw-the-line)

`lab.build.mjs` poses the BodyParts3D bones in one standard view for each drill, measures the reference landmarks from the same bones and
writes `lab/draw-the-line/landmarks.js`, `lab/draw-the-line/bones/bones.{bin,json}` and the archived simulator's `_archive/scfe-pinning/site/bones.{bin,json}`. It also writes
the bone and simulated-film pictures as PNG into the folder given last; save each as WebP under the same name in `lab/draw-the-line/bones/`.
Growth plates, ossification centres, fractures and displacements are placed by hand: the donor is an adult. `sdf.mjs` cuts the shapes and
`raster.mjs` draws the pictures. The elbow centres are read from the archived elbow model
(`_archive/atlas/site/elbow-ossification/model/`).

```sh
node tools/atlas3d/lab.build.mjs <bodyparts3d folder> <three package folder> <picture folder>
node --test tools/lab/drills.test.mjs && node tools/lab/films.test.mjs
```
