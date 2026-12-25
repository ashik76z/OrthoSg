import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
const rd=f=>readFileSync(f,"utf8");
const active=["ortho-connections","fracture-or-physis","gait-detective"];
const legacy=["cast-patrol","c-arm-sniper","night-float","cobb-angle-sniper","axis-hunter","ponseti-sculptor","pavlik-fitter"];
const legacyPattern=new RegExp("/games/("+legacy.join("|")+")\\.html");
test("Public discovery surfaces contain only the three featured drills",()=>{
 const data=JSON.parse(rd("site-data.js").split("window.OSG = ")[1].trim().replace(/;$/,""));
 assert.deepEqual(data.games.map(g=>g.slug).sort(),active.slice().sort());
 for(const f of ["index.html","about.html","games/index.html","sitemap.xml","site-data.js","finals/domains.js",...readdirSync("atlas").filter(s=>s!=="index.html"&&!s.includes(".")).map(s=>join("atlas",s,"index.html"))])assert.doesNotMatch(rd(f),legacyPattern,f);
 for(const s of legacy) {const h=rd("games/"+s+".html");assert.match(h,/<meta name="robots" content="noindex">/);assert.match(h,/Legacy learning simulation/)}
});
test("No game promotes a score to a professional grade",()=>{
 for(const f of readdirSync("games").filter(f=>f.endsWith(".html")))assert.doesNotMatch(rd("games/"+f),/const R=\["Medical student","House officer"/);
});
test("Independent identity and privacy boundary",()=>{
 assert.match(rd("index.html"),/Maintained by Ashik/);
 assert.match(rd("about.html"),/not affiliated with, sponsored by or endorsed by any/);
 assert.doesNotMatch(rd("index.html")+rd("about.html"),/href="\/fellowship/);
 assert.match(rd("fellowship/index.html"),/<meta name="robots" content="noindex">/);
});
test("Reviewed viva bank includes the six approved additions; drafts stay excluded",()=>{
 const d=JSON.parse(rd("viva/cards.js").split("window.VIVA = ")[1].trim().replace(/;$/,""));
 assert.ok(d.cards.length>=32);assert.ok(d.cards.every(c=>c.approved));
 for(const slug of ["paediatric-tibial-shaft-fractures","fractures-around-growing-knee","paediatric-bone-tumours","congenital-hand-differences","cerebral-palsy-orthoses-rehabilitation","physiological-variants-flexible-flatfoot"]){
   const card=d.cards.find(c=>c.slug===slug);assert.ok(card?.approved&&card.guide?.approved,slug);
 }
 const h=rd("viva/index.html");assert.match(h,/id="v-search"/);assert.doesNotMatch(h,/Not yet clinician-reviewed/);
});
test("Shorter reading: Atlas references, optional pyramid and one research selector",()=>{
 for(const slug of ["ddh","elbow-ossification","gartland","perthes","salter-harris","scfe"]){
  const h=rd("atlas/"+slug+"/index.html");
  assert.match(h,/<details class="atlas-reading"><summary><h2 id="refs">References<\/h2><\/summary>[\s\S]*?<ol class="refs">/);
 }
 const lit=rd("literature/index.html");
 assert.match(lit,/<details class="w pyramid-disclosure">/);
 assert.match(lit,/<details class="method-disclosure">/);
 assert.doesNotMatch(lit,/requestAnimationFrame\(tick\)/);
 assert.doesNotMatch(rd("research/index.html"),/On behalf of the Paediatric Orthopaedics research team/);
 assert.match(rd("research/js/app.js"),/<select id="hub-type" name="hubtype" aria-describedby="hub-type-description">/);
});
