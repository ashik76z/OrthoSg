// OrthoSG faculty access. Never serve a tutor sheet without a verified, currently allowlisted session.
import { readFileSync } from "node:fs";
import { randomBytes, createHash, createHmac, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify, createRemoteJWKSet } from "jose";

const ORIGIN = "https://www.orthosg.org";
const CALLBACK = ORIGIN + "/faculty/callback";
const GOOGLE_AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN = "https://oauth2.googleapis.com/token";
const GOOGLE_KEYS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"), {timeoutDuration:5000});
const STATE = "__Host-osg-faculty-state", SESSION = "__Host-osg-faculty-session";
const SESSION_SECONDS = 4 * 60 * 60, STATE_SECONDS = 10 * 60;
const BANNER = "Educational simulation tool only. Not for clinical diagnosis or patient care. Do not enter identifiable patient data.";
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const random = () => randomBytes(32).toString("base64url");
const digest = value => createHash("sha256").update(value).digest("base64url");
const equal = (a,b) => typeof a === "string" && typeof b === "string" && Buffer.byteLength(a) === Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a),Buffer.from(b));
const cookie = (name,value,maxAge) => `${name}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
const cookies = header => {
  const result=Object.create(null);
  for(const v of String(header??"").split(";")){const i=v.indexOf("=");if(i<0)continue;const k=v.slice(0,i).trim();if(k in result)result[k]="";else result[k]=v.slice(i+1).trim();}
  return result;
};

export function configuration(env=process.env) {
  const clientId=env.FACULTY_GOOGLE_CLIENT_ID, clientSecret=env.FACULTY_GOOGLE_CLIENT_SECRET, raw=env.FACULTY_SESSION_SECRET;
  const emails=String(env.FACULTY_EMAIL_ALLOWLIST??"").split(/[\s,]+/).map(e=>e.trim().toLowerCase()).filter(e=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
  if(!clientId?.endsWith(".apps.googleusercontent.com")||!clientSecret||!raw||!/^[A-Za-z0-9_-]{43,}$/.test(raw)||Buffer.from(raw,"base64url").length<32||!emails.length)return null;
  return {clientId,clientSecret,key:Buffer.from(raw,"base64url"),emails:new Set(emails)};
}
const member = (config,email) => createHmac("sha256",config.key).update("member:"+email).digest("base64url");
const hasMember = (config,value) => [...config.emails].some(email=>equal(member(config,email),value));
export function approvedIdentity(claims,config,nonce) {
  if(!claims||!equal(claims.nonce,nonce)||typeof claims.sub!=="string"||!claims.sub||claims.email_verified!==true||typeof claims.email!=="string"||(claims.azp&&claims.azp!==config.clientId))return null;
  const email=claims.email.trim().toLowerCase(),domain=email.split("@")[1];
  // Google is authoritative for Gmail or a hosted Workspace identity, not arbitrary third-party sign-in addresses.
  if(!config.emails.has(email)||!(domain==="gmail.com"||domain==="googlemail.com"||(typeof claims.hd==="string"&&claims.hd.toLowerCase()===domain)))return null;
  return member(config,email);
}
async function sign(config,kind,claims,seconds) {
  return new SignJWT({...claims,purpose:kind}).setProtectedHeader({alg:"HS256"}).setIssuer(ORIGIN).setAudience("orthosg-faculty:"+kind).setIssuedAt().setExpirationTime(Math.floor(Date.now()/1000)+seconds).sign(config.key);
}
async function verify(config,kind,token) {
  if(typeof token!=="string"||token.length>4096)return null;
  try{
    const {payload}=await jwtVerify(token,config.key,{algorithms:["HS256"],issuer:ORIGIN,audience:"orthosg-faculty:"+kind,requiredClaims:["exp","iat","purpose"],maxTokenAge:kind==="state"?"10m":"4h"});
    return payload.purpose===kind?payload:null;
  }catch{return null;}
}
export async function verifyGoogleToken(token,clientId,keys=GOOGLE_KEYS) {
  const {payload}=await jwtVerify(token,keys,{algorithms:["RS256"],issuer:["https://accounts.google.com","accounts.google.com"],audience:clientId,requiredClaims:["exp","iat","sub","nonce"],maxTokenAge:"10m"});
  return payload;
}
async function exchangeCode(code,verifier,config) {
  const response=await fetch(GOOGLE_TOKEN,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({code,code_verifier:verifier,client_id:config.clientId,client_secret:config.clientSecret,redirect_uri:CALLBACK,grant_type:"authorization_code"}),signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw new Error("Token exchange refused");
  const {id_token}=await response.json();
  if(typeof id_token!=="string")throw new Error("Missing identity token");
  return id_token;
}
function loadCards() {
  // Generated approval-gated public bank; no duplicate or private clinical data.
  const text=readFileSync(new URL("../viva/cards.js",import.meta.url),"utf8");
  return JSON.parse(text.split("window.VIVA = ")[1].trim().replace(/;$/,"")).cards.filter(c=>c.approved===true);
}
const urlFor = card => "/faculty"+(card?"?card="+encodeURIComponent(card):"");
const header = `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>Faculty · OrthoSG</title><link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/tokens.css"><link rel="stylesheet" href="/faculty-ui.css"><script src="/faculty-ui.js" defer></script></head><body><header><p class="f-banner">${BANNER}</p><div class="f-bar"><a class="f-brand" href="/">ortho<span>SG</span></a><span>Faculty</span></div></header><main id="main" class="f-main">`;
const footer = `</main><footer>© 2027 OrthoSG. Edited by Ashik. Independent; not affiliated with or endorsed by any institution.</footer></body></html>`;
const page = body => header+body+footer;
const login = (card="", message="") => page(`<section class="f-card f-login"><p class="f-kicker">Restricted teaching area</p><h1>Faculty sign-in</h1><p>Access is limited to Google accounts explicitly approved by the editor. Learner practice remains free and does not require sign-in.</p>${message?`<p role="alert">${esc(message)}</p>`:""}<p><a class="f-btn" href="/faculty/login${card?"?card="+encodeURIComponent(card):""}">Sign in with Google</a></p><p class="f-muted">Sign-in requests only identity and email. Do not use patient or confidential institutional records. No account data, tokens or learning progress are stored in a database.</p><a href="/viva">Back to public viva practice</a></section>`);
const unavailable = () => page('<section class="f-card f-login"><p class="f-kicker">Restricted teaching area</p><h1>Faculty access unavailable</h1><p>Sign-in is not configured. No faculty materials are available.</p><a href="/viva">Back to public viva practice</a></section>');
const ref = r => `<li><a href="${esc(r.url)}" rel="noopener noreferrer">${esc(r.label)}</a>${r.strength==="partial"?' <span class="f-muted">· Partial support</span>':""}<p class="f-muted">${esc(r.support||"Citation only: open the source.")}</p></li>`;

export function renderTutor(cards,slug,logoutToken="") {
  const card=slug?cards.find(c=>c.slug===slug):cards[0];
  const chooser=`<form action="/faculty" method="get" class="f-chooser"><label for="topic">Reviewed topic</label><select id="topic" name="card">${cards.map(c=>`<option value="${esc(c.slug)}"${card?.slug===c.slug?" selected":""}>${esc(c.title)}</option>`).join("")}</select><button class="f-btn f-outline" type="submit">Open topic</button></form>`;
  const logout=`<form method="post" action="/faculty/logout"><input type="hidden" name="csrf" value="${esc(logoutToken)}"><button class="f-btn f-outline" type="submit">Sign out</button></form>`;
  if(!card)return page(`<section class="f-card"><h1>Choose a reviewed topic</h1>${chooser}${logout}</section>`);
  const learner=ORIGIN+"/viva?card="+encodeURIComponent(card.slug);
  const lesson=card.slug==="paediatric-elbow-fractures"?"/lesson/supracondylar/":card.slug==="scoliosis"?"/lesson/scoliosis/":null;
  const lessonLink=lesson?` <a href="${lesson}">Open connected visual lesson</a>`:"";
  const prompts=card.questions.slice(0,3).map((q,i)=>{
    const target=q.id||"q"+(i+1),guide=card.guide?.approved?card.guide.prompts[target]:null,refs=card.references.filter(r=>(r.for||[]).includes(target));
    return `<li><p>${esc(q.prompt)}</p><details><summary>${guide?"Review approved guide and sources":"Review sources (no approved answer guide)"}</summary>${guide?`<p><b>Pass:</b> ${esc(guide.pass)}</p>${guide.higher?`<p><b>Higher:</b> ${esc(guide.higher)}</p>`:""}${guide.unsourced?`<p class="f-muted">${esc(guide.unsourced)}</p>`:""}`:""}${refs.length?"<ul>"+refs.map(ref).join("")+"</ul>":'<p class="f-muted">No source mapped to this prompt. Review the card reading list.</p>'}</details></li>`;
  }).join("");
  return page(`<div class="f-toolbar">${chooser}${logout}</div><article class="f-card"><p class="f-kicker">Faculty only · suggested ten minutes</p><h1>${esc(card.title)}</h1><div class="f-actions"><button class="f-btn" type="button" data-copy="${esc(learner)}">Copy learner link</button><button class="f-btn f-outline" type="button" data-print>Print tutor sheet</button></div><p class="f-share"><a href="${esc(learner)}">Open learner view (no tutor answers)</a>${lessonLink}</p><p class="f-muted" role="status" data-copy-status></p><p class="f-muted">2 min · independent case / 6 min · three prompts / 2 min · source and debrief.</p><div class="f-case"><b>Fictional case</b><p>${esc(card.stem)}</p></div><h2>Three prompts</h2><p class="f-muted">Let learners answer independently before reviewing the evidence. Card approved for publication by Ashik, ${esc(card.approved_on)}. ${card.guide?.approved?"Approved marking guidance where available.":"Source-based discussion; no approved marking guide."}</p><ol class="f-questions">${prompts}</ol><details><summary>Debrief: exam angle and safety trap</summary><p>${esc(card.exam_angle)}</p><p>${esc(card.safety_trap)}</p></details><p class="f-muted">Teaching aid only. Discuss evidence and uncertainty with a supervisor; practice does not establish clinical competence or predict an exam result. Keep any printed copy within approved faculty.</p></article>`);
}
const SECURITY_HEADERS = {
  "Cache-Control":"private, no-store, max-age=0","CDN-Cache-Control":"no-store","Vercel-CDN-Cache-Control":"no-store",
  "X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY",
  "Content-Security-Policy":"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
};
const result = (status,body="",extra={}) => ({status,body,headers:{...SECURITY_HEADERS,"Content-Type":"text/html; charset=utf-8",...extra}});
const redirect = (location,setCookie=[]) => result(303,"",{Location:location,"Set-Cookie":setCookie});
const cleanState=cookie(STATE,"",0),cleanSession=cookie(SESSION,"",0);
const validSlug = s => typeof s==="string"&&/^[a-z0-9-]{1,100}$/.test(s)?s:"";

const logoutProof=(config,sessionToken)=>createHmac("sha256",config.key).update("logout:"+sessionToken).digest("base64url");
const csrfField=body=>{
  if(Buffer.isBuffer(body))body=body.toString("utf8");
  if(typeof body==="string"&&body.length<=1024){const values=new URLSearchParams(body).getAll("csrf");return values.length===1?values[0]:null;}
  return body&&typeof body.csrf==="string"?body.csrf:null;
};
export async function handle({method="GET",url="/faculty",headers={},body},config=configuration(),deps={}) {
  // URL origin is fixed; never derive OAuth redirect or share target from the incoming Host.
  const u=new URL(url,ORIGIN),q=u.searchParams;
  const route=u.pathname.replace(/\/$/,"");
  const action=route.endsWith("/login")?"login":route.endsWith("/callback")?"callback":route.endsWith("/logout")?"logout":q.get("action")||"view";
  if(headers.host!=="www.orthosg.org")return result(404,page('<section class="f-card f-login"><h1>Faculty access</h1><p>Use the official OrthoSG address.</p><a href="https://www.orthosg.org/faculty">Open OrthoSG faculty sign-in</a></section>'));
  if(!config)return result(503,unavailable());
  if(!["view","login","callback","logout"].includes(action))return result(404,login("","This faculty page could not be found."));
  const c=cookies(headers.cookie);
  if(action==="logout"){
    // No-referrer can produce Origin:null on a same-site form POST. Bind logout to the signed session instead.
    const session=await verify(config,"session",c[SESSION]);
    if(method!=="POST"||!session||(headers.origin&&headers.origin!=="null"&&headers.origin!==ORIGIN)||!equal(csrfField(body),logoutProof(config,c[SESSION])))return result(403,login("","Sign-out request refused."));
    return redirect("/faculty",[cleanSession,cleanState]);
  }
  if(method!=="GET")return result(405,login("","Method not allowed."),{Allow:"GET"});
  const slug=validSlug(q.get("card"));
  if(action==="login"){
    const state=random(),nonce=random(),verifier=random();
    const signed=await sign(config,"state",{state,nonce,verifier,card:slug},STATE_SECONDS);
    const target=new URL(GOOGLE_AUTH);
    target.search=new URLSearchParams({client_id:config.clientId,redirect_uri:CALLBACK,response_type:"code",scope:"openid email",state,nonce,code_challenge:digest(verifier),code_challenge_method:"S256",prompt:"select_account",access_type:"online"}).toString();
    return redirect(target.href,[cookie(STATE,signed,STATE_SECONDS)]);
  }
  if(action==="callback"){
    const state=await verify(config,"state",c[STATE]);
    const denied=()=>result(403,login("","Sign-in was not authorised. Use an approved Google account."),{"Set-Cookie":[cleanState,cleanSession]});
    if(!state||q.getAll("state").length!==1||q.getAll("code").length!==1||!equal(state.state,q.get("state"))||!q.get("code")||q.get("error"))return denied();
    try{
      const token=await (deps.exchangeCode||exchangeCode)(q.get("code"),state.verifier,config);
      const claims=await (deps.verifyGoogleToken||verifyGoogleToken)(token,config.clientId);
      const id=approvedIdentity(claims,config,state.nonce);
      if(!id)return denied();
      const session=await sign(config,"session",{member:id},SESSION_SECONDS);
      return redirect(urlFor(validSlug(state.card)),[cleanState,cookie(SESSION,session,SESSION_SECONDS)]);
    }catch{return denied();}
  }
  const session=await verify(config,"session",c[SESSION]);
  if(!session||!hasMember(config,session.member))return result(401,login(slug),{"Set-Cookie":[cleanSession]});
  // All faculty content is loaded/rendered only after this server-side authorization check.
  try{return result(200,renderTutor((deps.loadCards||loadCards)(),slug,logoutProof(config,c[SESSION])));}catch{return result(503,unavailable());}
}
export default async function faculty(req,res) {
  try{
    const r=await handle({method:req.method,url:req.url,headers:req.headers,body:req.body});
    for(const [k,v] of Object.entries(r.headers))if(!Array.isArray(v)||v.length)res.setHeader(k,v);
    res.statusCode=r.status;res.end(r.body);
  }catch{
    for(const [k,v] of Object.entries(SECURITY_HEADERS))res.setHeader(k,v);
    res.setHeader("Content-Type","text/html; charset=utf-8");res.statusCode=503;res.end(unavailable());
  }
}
