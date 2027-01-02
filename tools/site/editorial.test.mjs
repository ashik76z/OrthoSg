import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
const rd=f=>readFileSync(f,"utf8");
test("Search data and the topic list carry no archived games or papers",()=>{
 const data=JSON.parse(rd("site-data.js").split("window.OSG = ")[1].trim().replace(/;$/,""));
 assert.equal(data.games,undefined);assert.equal(data.papers,undefined);
 assert.doesNotMatch(JSON.stringify(data),/Practice Lab|Literature digest|Ortho Connections|Fracture or Physis|Gait Detective/);
 assert.doesNotMatch(rd("finals/domains.js"),/"links":\[\{/);
});
test("Independent identity and privacy boundary",()=>{
 assert.match(rd("index.html"),/Edited by Ashik\./);
 // owner's instruction of 26 Dec 2026: credit "Ashik" only, no title and no affiliation, on every deployed page except the direct-only fellowship page
 const deployed=(d=".")=>readdirSync(d,{withFileTypes:true}).flatMap(e=>{const p=d==="."?e.name:`${d}/${e.name}`;if(e.isDirectory())return /^(\.git|\.github|node_modules|tools|content|reports|fonts|img|fellowship|_archive)$/.test(p)?[]:deployed(p);return /\.(html|js|json|xml|webmanifest|txt)$/.test(e.name)?[p]:[]});
 for(const f of deployed()) if(!/three|vendor|scfe3d/.test(f)) {
  let h=rd(f);
  // One explicit public curriculum-source label on Finals, not an affiliation.
  // Mask only that exact label within its one collapsed guide; all other content
  // including the guide's remaining text stays subject to the original regex.
  if(f==="finals/index.html"){
   const guides=h.match(/<details id="school-guide" class="school-guide">[\s\S]*?<\/details>/g);
   assert.equal(guides?.length,1,"one explicit public curriculum guide");
   const label="<strong>Duke-NUS Medical School</strong>";
   assert.equal(guides[0].split(label).length,2,"exact public source label");
   h=h.replace(guides[0],guides[0].replace(label,"<strong>Public curriculum source</strong>"));
  }
  assert.doesNotMatch(h,/A\/Prof|Assoc(iate)? Prof|Mohd Ashik|Zainuddin|Head of Orthopaedic|Head, Orthopaedic|Clinical Educator|\bKKH\b|SingHealth|Duke-NUS|\bNUS\b|MSK ACP|KK Women/,f);
 }
 assert.match(rd("about.html"),/not affiliated with, sponsored by or endorsed by any/);
 assert.doesNotMatch(rd("index.html")+rd("about.html"),/href="\/fellowship/);
 assert.match(rd("fellowship/index.html"),/<meta name="robots" content="noindex, nofollow">/);
});
test("Reviewed viva bank includes the six approved additions; drafts stay excluded",()=>{
 const d=JSON.parse(rd("viva/cards.js").split("window.VIVA = ")[1].trim().replace(/;$/,""));
 assert.ok(d.cards.length>=32);assert.ok(d.cards.every(c=>c.approved));
 for(const slug of ["paediatric-tibial-shaft-fractures","fractures-around-growing-knee","paediatric-bone-tumours","congenital-hand-differences","cerebral-palsy-orthoses-rehabilitation","physiological-variants-flexible-flatfoot"]){
   const card=d.cards.find(c=>c.slug===slug);assert.ok(card?.approved&&card.guide?.approved,slug);
 }
 const h=rd("viva/index.html");assert.match(h,/id="v-search"/);assert.doesNotMatch(h,/Not yet clinician-reviewed/);
});
test("Shorter reading: one research selector",()=>{
 assert.doesNotMatch(rd("research/index.html"),/On behalf of the Paediatric Orthopaedics research team/);
 assert.match(rd("research/js/app.js"),/<select id="hub-type" name="hubtype" aria-describedby="hub-type-description">/);
});

test("Topic links are generated from approved registry entries and exact opt-in review links",()=>{
 const data=JSON.parse(rd("site-data.js").split("window.OSG = ")[1].trim().replace(/;$/,""));
 const bank=JSON.parse(rd("viva/cards.js").split("window.VIVA = ")[1].trim().replace(/;$/,""));
 const approved=new Set(bank.cards.filter(c=>c.approved).map(c=>c.slug));
 assert.equal(data.topics.length,14);
 assert.equal(new Set(data.topics.map(t=>t.id)).size,data.topics.length);
 for(const t of data.topics){
  assert.equal(t.href,undefined,"topics have no page of their own");
  assert.ok(t.steps.length>=2);
  const v=t.steps.find(s=>s.kind==="Reviewed FRCS viva");
  if(v){const slug=new URL(v.href,"https://orthosg.org").searchParams.get("card");assert.ok(approved.has(slug));assert.ok(t.steps.some(s=>s.href==="/lab/weak-spots/?w="+encodeURIComponent("viva:"+slug)));}
  assert.ok(t.steps.every(s=>!s.href.includes("fellowship")));
 }
});


test("Editorial positioning is compact, open-access and guards against misinterpreting exercises",()=>{
 const about=rd("about.html"), home=rd("index.html"), viva=rd("viva/index.html");
 const block=about.slice(about.indexOf('<p class="ed-lede" id="ch2">'),about.indexOf('<h2 id="ch6">'));
 const words=block.replace(/<!--[\s\S]*?-->/g,"").replace(/<[^>]+>/g," ").trim().split(/\s+/).length;
 assert.ok(words>=120&&words<=160,`About positioning: ${words} words`);
 for(const s of [/final-year Singapore medical students/,/FRCSEd\(Orth\) candidates/,/clinician-educators/,/clinical teaching and examination experience/i,/institutional clinical workflows/,/store patient records/,/If we solve the problem of unstructured revision/,/generic AI chat because/])assert.match(block,s);
 assert.match(home,/Start with a question, not an account/);
 assert.match(home,/adapted adult bone models for measurement practice, not diagnosis; paediatric anatomy is approximate/);
 assert.match(viva,/Recognising an unsafe answer matters more than completing another question/);
});
