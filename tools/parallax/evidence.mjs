// Render evidence images straight from the engine:  node tools/parallax/evidence.mjs <out-dir>
// Each PNG is a strip of real engine renders (the same pixels the page draws), for the QA record.
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { png, strip } from "./png.mjs";
const require = createRequire(import.meta.url);
const E = require("../../parallax/js/engine.js");
const out = process.argv[2] || "evidence"; mkdirSync(out, { recursive: true });
const save = (name, images) => { const s = strip(images); writeFileSync(join(out, name), png(s.w, s.h, s.rgba)); console.log(name); };
const P = (p, t) => E.renderProjection(p, t), S = (p, t) => E.renderSurface(p, t);
save("01-opening-front-pair-A-B.png", [P({}, 0), P({ depth: 0.6 }, 0)]);
save("02-opening-pair-at-30.png", [P({}, 30), P({ depth: 0.6 }, 30)]);
save("03-opening-pair-at-90.png", [P({}, 90), P({ depth: 0.6 }, 90)]);
save("04-reversed-and-removed-at-90.png", [P({}, 90), P({ depth: -0.6 }, 90), P({}, 90), P({}, 90)]);
save("05-one-thing-each-front.png", ["depth", "lateral", "bend", "turn", "shorten"].map((k) => P({ [k]: { depth: 0.6, lateral: 0.6, bend: 20, turn: 70, shorten: 0.35 }[k] }, 0)));
save("06-one-thing-each-side.png", ["depth", "lateral", "bend", "turn", "shorten"].map((k) => P({ [k]: { depth: 0.6, lateral: 0.6, bend: 20, turn: 70, shorten: 0.35 }[k] }, 90)));
save("07-surface-front-45-side.png", [S({ bend: 20 }, 0), S({ bend: 20 }, 45), S({ bend: 20 }, 90)]);
save("08-ambiguous-bend-towards-away-0-and-90.png", [P({ bend: -20 }, 0), P({ bend: 20 }, 0), P({ bend: -20 }, 90), P({ bend: 20 }, 90)]);
save("09-extremes-every-view.png", [-90, -45, 0, 45, 90].map((t) => P({ depth: 0.9, bend: 19, turn: 90 }, t)));
