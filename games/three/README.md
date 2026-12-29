# Three.js for the games

`three-games.js` holds only the parts of Three.js r187 (npm `three` 0.187.0, MIT licence, see `LICENSE.txt`) that the games use.
Both games share it. It is not edited by hand, and the site needs no build step: the finished file is committed.

To make it again, in an empty folder outside this repository:

    npm install three@0.187.0 esbuild@0.28.2
    cp <repository>/tools/arcade/three-entry.js .
    npx esbuild three-entry.js --bundle --minify --format=esm --target=es2022 --legal-comments=inline --outfile=three-games.js

`tools/arcade/bundle.json` records the versions and the file's SHA-256, and `tools/arcade/arcade.test.mjs` checks them.
