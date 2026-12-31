import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash,randomBytes} from "node:crypto";
import {SignJWT,jwtVerify,generateKeyPair} from "jose";
import {configuration,approvedIdentity,verifyGoogleToken,handle,renderTutor} from "../../api/faculty.mjs";

const ORIGIN="https://www.orthosg.org", EMAIL="synthetic-faculty@gmail.com", OTHER="synthetic-not-approved@gmail.com";
const env={FACULTY_GOOGLE_CLIENT_ID:"synthetic.apps.googleusercontent.com",FACULTY_GOOGLE_CLIENT_SECRET:"synthetic-client-secret",FACULTY_SESSION_SECRET:randomBytes(32).toString("base64url"),FACULTY_EMAIL_ALLOWLIST:EMAIL};
const config=configuration(env), STATE="__Host-osg-faculty-state", SESSION="__Host-osg-faculty-session";
const data=JSON.parse(readFileSync("viva/cards.js","utf8").split("window.VIVA = ")[1].trim().replace(/;$/,"")).cards;
const rq=(url,header="",method="GET",origin=ORIGIN)=>({url,method,headers:{cookie:header,origin,host:"www.orthosg.org"}});
const cookieHeader=(r,name)=>r.headers["Set-Cookie"].find(c=>c.startsWith(name+"=")).split(";")[0];
const tokenValue=header=>header.slice(header.indexOf("=")+1);
const load=()=>data;
const fresh=async (card=data[0].slug)=>{
  const start=await handle(rq("/faculty/login?card="+encodeURIComponent(card)),config);
  const from=new URL(start.headers.Location),cookie=cookieHeader(start,STATE);
  return {start,from,cookie,state:from.searchParams.get("state"),nonce:from.searchParams.get("nonce")};
};
const identity=(nonce,overrides={})=>({sub:"synthetic-subject",email:EMAIL,email_verified:true,nonce,...overrides});
const callback=async (f,overrides={},conf=config,state=f.state,code="synthetic-code")=>handle(rq("/faculty/callback?"+new URLSearchParams({code,state}),f.cookie),conf,{exchangeCode:async()=> "synthetic-token",verifyGoogleToken:async()=>identity(f.nonce,overrides),loadCards:load});
const authenticated=async()=>{
  const f=await fresh(),r=await callback(f);
  assert.equal(r.status,303);return {f,r,session:cookieHeader(r,SESSION)};
};

test("missing or invalid settings fail closed before loading any card",async()=>{
  for(const e of [{}, {...env,FACULTY_EMAIL_ALLOWLIST:""}, {...env,FACULTY_SESSION_SECRET:"weak"}, {...env,FACULTY_GOOGLE_CLIENT_ID:"wrong"}]){
    assert.equal(configuration(e),null);
    const r=await handle(rq("/faculty"),configuration(e),{loadCards:()=>assert.fail("unauthenticated data access")});
    assert.equal(r.status,503);assert.match(r.body,/Faculty access unavailable/);assert.doesNotMatch(r.body,/Fictional case|Three prompts/);
  }
});
test("no cookie, query spoof, direct API, fake cookie and old public mode cannot serve faculty content",async()=>{
  for(const url of ["/faculty","/faculty?card=paediatric-elbow-fractures&role=faculty&authenticated=true","/api/faculty?action=view&card=paediatric-elbow-fractures","/faculty?view=tutor"]){
    const r=await handle(rq(url,SESSION+"=forged"),config,{loadCards:()=>assert.fail("unauthorised data access")});
    assert.equal(r.status,401);assert.doesNotMatch(r.body,/Fictional case|Three prompts|Copy learner link/);
    assert.match(r.headers["Cache-Control"],/no-store/);assert.equal(r.headers["X-Robots-Tag"],"noindex, nofollow");
  }
});
test("preview and alternate hosts cannot serve faculty material even with a valid session",async()=>{
  const {session}=await authenticated();
  const r=await handle({...rq("/faculty",session),headers:{host:"old-deployment.vercel.app",cookie:session}},config,{loadCards:()=>assert.fail("alternate host")});
  assert.equal(r.status,404);assert.doesNotMatch(r.body,/Fictional case|Three prompts/);
});
test("OAuth launch uses fixed callback, least scope, random state, PKCE and secure ten-minute browser cookie",async()=>{
  const a=await fresh(),b=await fresh();
  assert.equal(a.start.status,303); assert.notEqual(a.state,b.state);assert.notEqual(a.nonce,b.nonce);
  assert.equal(a.from.origin,"https://accounts.google.com");
  assert.equal(a.from.searchParams.get("redirect_uri"),ORIGIN+"/faculty/callback");
  assert.equal(a.from.searchParams.get("scope"),"openid email");
  assert.equal(a.from.searchParams.get("code_challenge_method"),"S256");
  const encrypted=await jwtVerify(tokenValue(a.cookie),config.key,{algorithms:["HS256"]});
  assert.equal(a.from.searchParams.get("code_challenge"),createHash("sha256").update(encrypted.payload.verifier).digest("base64url"));
  assert.match(a.start.headers["Set-Cookie"][0],/Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=600/);
  assert.doesNotMatch(a.start.headers.Location,/synthetic-client-secret|synthetic-faculty/);
});

test("real signed-token verification rejects wrong issuer, audience, expiry, nonce omission and forged signatures",async()=>{
  const {privateKey,publicKey}=await generateKeyPair("RS256"),other=await generateKeyPair("RS256");
  const issue=async({issuer="https://accounts.google.com",audience=config.clientId,expiry="5m",nonce="synthetic-nonce",key=privateKey}={})=>{
    const claims=identity(nonce);if(nonce===null)delete claims.nonce;
    return new SignJWT(claims).setProtectedHeader({alg:"RS256"}).setIssuer(issuer).setAudience(audience).setIssuedAt().setExpirationTime(expiry).sign(key);
  };
  assert.equal((await verifyGoogleToken(await issue(),config.clientId,publicKey)).email,EMAIL);
  for(const opts of [{issuer:"https://example.invalid"},{audience:"other.apps.googleusercontent.com"},{expiry:1},{nonce:null},{key:other.privateKey}]){
    const jwt=await issue(opts);await assert.rejects(()=>verifyGoogleToken(jwt,config.clientId,publicKey));
  }
});
test("callback rejects state mismatch, unverified or unauthorised email, nonce mismatch and non-authoritative domains",async()=>{
  const f=await fresh();
  for(const override of [{email:OTHER},{email_verified:false},{nonce:"wrong"},{sub:""},{azp:"other.apps.googleusercontent.com"}]){
    const r=await callback(f,override);assert.equal(r.status,403);assert.doesNotMatch(r.body,/Fictional case|Three prompts|synthetic-faculty/);
  }
  assert.equal((await callback(f,{},config,"wrong")).status,403);
  assert.equal((await handle(rq("/faculty/callback?code=fake&state="+f.state),config,{exchangeCode:()=>assert.fail("must reject first")})).status,403);
  const nonHosted=configuration({...env,FACULTY_EMAIL_ALLOWLIST:"synthetic@example.com"});
  assert.equal(approvedIdentity(identity(f.nonce,{email:"synthetic@example.com"}),nonHosted,f.nonce),null);
  assert.ok(approvedIdentity(identity(f.nonce,{email:"synthetic@example.com",hd:"example.com"}),nonHosted,f.nonce));
});
test("provider outage and failed token exchange return generic denial, never secrets or faculty materials",async()=>{
  const f=await fresh();
  const r=await handle(rq("/faculty/callback?"+new URLSearchParams({code:"fake",state:f.state}),f.cookie),config,{exchangeCode:async()=>{throw new Error("SECRET-MUST-NOT-LEAK")}});
  assert.equal(r.status,403);assert.doesNotMatch(r.body,/SECRET-MUST-NOT-LEAK|Fictional case/);
});
test("approved login issues a four-hour opaque session, redirects only internally; removal and expiry revoke access",async()=>{
  const {r,session}=await authenticated();
  assert.equal(r.headers.Location,"/faculty?card="+data[0].slug);
  assert.match(r.headers["Set-Cookie"].find(x=>x.startsWith(SESSION)),/Secure; HttpOnly; SameSite=Lax; Max-Age=14400/);
  const {payload}=await jwtVerify(tokenValue(session),config.key,{algorithms:["HS256"]});
  assert.ok(payload.member);assert.equal(payload.exp-payload.iat,14400);assert.doesNotMatch(JSON.stringify(payload),/synthetic-faculty|@|synthetic-subject/);
  const ok=await handle(rq("/faculty?card="+data[0].slug,session),config,{loadCards:load});
  assert.equal(ok.status,200);assert.match(ok.body,/Copy learner link/);assert.match(ok.headers["Cache-Control"],/no-store/);
  assert.equal((await handle(rq("/faculty",session),configuration({...env,FACULTY_EMAIL_ALLOWLIST:OTHER}),{loadCards:()=>assert.fail("removed member")})).status,401);
  const expired=await new SignJWT({member:payload.member,purpose:"session"}).setProtectedHeader({alg:"HS256"}).setIssuer(ORIGIN).setAudience("orthosg-faculty:session").setIssuedAt(1).setExpirationTime(2).sign(config.key);
  assert.equal((await handle(rq("/faculty",SESSION+"="+expired),config,{loadCards:()=>assert.fail("expired member")})).status,401);
  const tampered=session.split(".");tampered[1]=tampered[1].slice(0,-1)+(tampered[1].endsWith("A")?"B":"A");
  assert.equal((await handle(rq("/faculty",tampered.join(".")),config,{loadCards:()=>assert.fail("tampered")})).status,401);
});
test("state cookie cannot serve as session; duplicate cookies fail closed; sign-out requires same-origin POST",async()=>{
  const f=await fresh();
  assert.equal((await handle(rq("/faculty",SESSION+"="+tokenValue(f.cookie)),config,{loadCards:()=>assert.fail("wrong purpose")})).status,401);
  const {session}=await authenticated();
  assert.equal((await handle(rq("/faculty",session+"; "+session),config,{loadCards:()=>assert.fail("ambiguous cookie")})).status,401);
  assert.equal((await handle(rq("/faculty/logout",session),config)).status,403);
  const signedView=await handle(rq("/faculty",session),config,{loadCards:load});
  const csrf=signedView.body.match(/name="csrf" value="([^"]+)"/)[1];
  assert.equal((await handle({...rq("/faculty/logout",session,"POST","https://evil.invalid"),body:{csrf}},config)).status,403);
  assert.equal((await handle(rq("/faculty/logout",session,"POST"),config)).status,403);
  assert.equal((await handle({...rq("/faculty/logout",session,"POST"),body:{csrf:"bad"}},config)).status,403);
  const out=await handle({...rq("/faculty/logout",session,"POST","null"),body:"csrf="+csrf},config);
  assert.equal(out.status,303);assert.equal(out.headers.Location,"/faculty");assert.ok(out.headers["Set-Cookie"].every(v=>v.includes("Max-Age=0")));
});
test("all 32 approved cards render verbatim, three prompts, folded source notes, no unapproved guide or faculty link in learner URL",()=>{
  const decode=s=>s.replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#39;/g,"'");
  let n=0;for(const card of data.filter(c=>c.approved)){
    const h=renderTutor(data.filter(c=>c.approved),card.slug);
    assert.ok(decode(h).includes(card.stem),card.slug);
    for(const q of card.questions.slice(0,3))assert.ok(decode(h).includes(q.prompt),card.slug);
    assert.equal((h.match(/<details>/g)||[]).length,4,card.slug);
    assert.doesNotMatch(h,/<details[^>]*\bopen\b/);
    assert.equal((h.match(/<b>Pass:<\/b>/g)||[]).length,card.questions.slice(0,3).filter((q,i)=>card.guide?.approved&&card.guide.prompts[q.id||"q"+(i+1)]).length,card.slug);
    assert.ok(h.includes(`data-copy="${ORIGIN}/viva?card=${card.slug}"`));
    assert.doesNotMatch(h,/_vercel|view=tutor|<script[^>]*>(?!<\/script>)/);n++;
  }assert.equal(n,data.length);assert.ok(n>=32);
});
test("public learner route and old tutors are protected against accidental re-listing; private paths bypass offline cache",()=>{
  const read=p=>readFileSync(p,"utf8");
  assert.doesNotMatch(read("index.html")+read("viva/index.html")+read("viva/viva.js"),/view=tutor|Teach a ten-minute viva|Copy learner link/);
  assert.doesNotMatch(read("sitemap.xml")+read("site-data.js"),/\/faculty|\/tutor\//);
  for(const id of ["supracondylar","scoliosis"])assert.match(read(`lesson/${id}/tutor/index.html`),/Faculty sign-in/);
  const v=JSON.parse(read("vercel.json"));assert.ok(v.rewrites.some(r=>r.source==="/faculty"&&r.destination==="/api/faculty"));
  assert.ok(v.rewrites.some(r=>r.source==="/faculty/callback"));
  const sw=read("sw.js");assert.match(sw,/const NEVER = .*"\/faculty".*"\/api\/faculty"/);
});
