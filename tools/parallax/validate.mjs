// Validate one or more PARALLAX case records:  node tools/parallax/validate.mjs path/to/case.json [...]
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { recordHash } from "./build.mjs";
const require = createRequire(import.meta.url);
const T = require("../../parallax/js/teach.js");
let bad = 0;
for (const f of process.argv.slice(2)) {
  const rec = JSON.parse(readFileSync(f, "utf8")), errs = T.validate(rec);
  if (errs.length) { bad++; console.log(`INVALID ${f}\n  - ${errs.join("\n  - ")}`); continue; }
  const out = rec.variants.map((v) => { const r = T.resolve(rec, v.id); return `${v.id}: answer ${T.truth(r)}; start view ${rec.start.view}° ${T.decides(rec, rec.start.view) ? "can" : "cannot"} decide it; most telling next view ${T.rankViews(r).best ?? "none (A and B match at every view)"}${T.rankViews(r).best == null ? "" : "°"}`; });
  console.log(`valid ${f} (${rec.id} r${rec.revision}, ${rec.review.state}${T.PUBLISHABLE.includes(rec.review.state) ? ", publishable" : ", not published"})\n  hash of this revision: ${recordHash(rec)}\n  ${out.join("\n  ")}`);
}
process.exit(bad ? 1 : 0);
