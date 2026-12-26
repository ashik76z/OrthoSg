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
 assert.match(rd("index.html"),/Edited by Ashik\./);
 // owner's instruction of 26 Dec 2026: credit "Ashik" only, no title and no affiliation, on every deployed page except the direct-only fellowship page
 const deployed=(d=".")=>readdirSync(d,{withFileTypes:true}).flatMap(e=>{const p=d==="."?e.name:`${d}/${e.name}`;if(e.isDirectory())return /^(\.git|\.github|node_modules|tools|content|reports|fonts|img|fellowship)$/.test(p)?[]:deployed(p);return /\.(html|js|json|xml|webmanifest|txt)$/.test(e.name)?[p]:[]});
 for(const f of deployed()) if(!/three|vendor|scfe3d/.test(f)) assert.doesNotMatch(rd(f),/A\/Prof|Assoc(iate)? Prof|Mohd Ashik|Zainuddin|Head of Orthopaedic|Head, Orthopaedic|Clinical Educator|\bKKH\b|SingHealth|Duke-NUS|\bNUS\b|MSK ACP|KK Women/,f);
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
test("Shorter reading: Atlas references, optional pyramid and one research selector",()=>{
 for(const slug of ["ddh","elbow-ossification","gartland","perthes","salter-harris","scfe"]){
  const h=rd("atlas/"+slug+"/index.html");
  assert.match(h,/<details class="atlas-reading"><summary><h2 id="refs">References<\/h2><\/summary>[\s\S]*?<ol class="refs">/);
 }
 const lit=rd("literature/2026-12/index.html");
 // the pyramid shows levels of evidence, so it appears only for approved summaries, and then only on request
 assert.equal(lit.includes('class="w pyramid-disclosure"'),/class="paper" id="p-/.test(lit));
 assert.match(lit,/<details class="method-disclosure">/);
 assert.doesNotMatch(lit,/requestAnimationFrame\(tick\)/);
 assert.doesNotMatch(rd("research/index.html"),/On behalf of the Paediatric Orthopaedics research team/);
 assert.match(rd("research/js/app.js"),/<select id="hub-type" name="hubtype" aria-describedby="hub-type-description">/);
});

test("Topic pathways are generated from approved registry entries and exact opt-in review links",()=>{
 const data=JSON.parse(rd("site-data.js").split("window.OSG = ")[1].trim().replace(/;$/,""));
 const bank=JSON.parse(rd("viva/cards.js").split("window.VIVA = ")[1].trim().replace(/;$/,""));
 const approved=new Set(bank.cards.filter(c=>c.approved).map(c=>c.slug));
 const html=rd("atlas/index.html");
 assert.equal(data.topics.length,15);
 assert.equal(new Set(data.topics.map(t=>t.id)).size,data.topics.length);
 for(const t of data.topics){
  assert.equal(t.href,"/atlas#pathway-"+t.id);
  assert.ok(html.includes('id="pathway-'+t.id+'"'));
  assert.ok(t.steps.length>=2);
  const v=t.steps.find(s=>s.kind==="Reviewed FRCS viva");
  if(v){const slug=new URL(v.href,"https://orthosg.org").searchParams.get("card");assert.ok(approved.has(slug));assert.ok(t.steps.some(s=>s.href==="/lab/weak-spots/?w="+encodeURIComponent("viva:"+slug)));}
  assert.ok(t.steps.every(s=>!s.href.includes("fellowship")));
 }
 assert.equal((html.match(/<li data-region=/g)||[]).length,7);
 assert.ok(rd("search.js").includes("t.title, t.href,"));
 assert.match(rd("index.html"),/href="\/atlas#pathways"/);
});
test("With an approved summary, the evidence pyramid is optional: inside a closed disclosure",async()=>{
 const {renderPage}=await import("../literature/lib.mjs");
 const {litRevision,publicIssue}=await import("../literature/quarantine.mjs");
 const a={id:"x",pmid:"41000001",doi:"10.1000/x1",title:"A synthetic trial.",authors_short:"Test A et al.",journal_abbrev:"J Test",published_date:"2027-01-02",
  subspecialty_tags:["Trauma"],study_design:"RCT",level_of_evidence:"I",loe_source:"assigned",sample_size:"40 children",pico:{population:"p",intervention:"i",comparator:"c",outcome:"o"},
  monday_clinic_takeaway:"In this synthetic trial the authors report a synthetic finding for testing only.",key_limitations:["Synthetic"],flags:[],home_title:"Synthetic",home_meta:"RCT, 40 children",home_finding:"A synthetic finding written for the test fixture only, not real."};
 const cites=[1,2].map(i=>({id:"c"+i,pmid:"4100000"+(i+1),doi:"10.1000/c"+i,title:"Citation "+i+".",authors_short:"Cite B et al.",journal_abbrev:"J Test",published_date:"2027-01"}));
 const issue={issue_month:"2027-01",status:"published",review_type:"clinician",reviewed_by:"r",reviewed_at:"2027-01-06T02:00:00Z",generated_at:"2027-01-03T02:00:00Z",audit_metadata:{window_from:"2026-12-10",window_to:"2027-01-02",candidates_fetched:20,dropped_count:0},articles:[a,...cites]};
 const reg={approver:"Ashik",items:[{id:"lit-2027-01-41000001",kind:"literature",status:"approved",approver:"Ashik",approved_on:"2027-01-06",hash:litRevision(a)}]};
 const h=renderPage([issue],publicIssue(issue,reg),{canonical:"https://www.orthosg.org/literature/2027-01"});
 assert.match(h,/<details class="w pyramid-disclosure"><summary>/);
 assert.ok(!/pyramid-disclosure" open/.test(h));
});
