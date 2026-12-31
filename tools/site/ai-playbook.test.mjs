import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const read = p => readFileSync(p,"utf8");
const src = read("ai-playbook/playbook.js"), page = read("ai-playbook/index.html");
const cases = vm.runInNewContext(src.split("const $=")[0]+"\ncases", {});
test("four fictional challenges, with a justified choice and alternative prevalence",()=>{
  assert.deepEqual(Array.from(cases,c=>c.id),["fracture","evidence","privacy","transfer"]);
  for(const c of cases){assert.ok(c.options[c.correct]);assert.ok(c.judgements[c.judge]);assert.ok(c.why && c.source && c.key);}
  for(const [c,positive] of [[cases[0],200],[cases[3],100]]){
    const tp=Math.round(.93*positive),fn=positive-tp,tn=Math.round(.91*(1000-positive)),fp=1000-positive-tn;
    assert.deepEqual(Array.from(c.matrix),[tp,fn,fp,tn]);
    assert.equal(tp+fn+fp+tn,1000);
  }
  assert.equal(Math.round(14/742*1000)/10,1.9);
  assert.equal(Math.round(93/174*1000)/10,53.4);
});
test("references and provenance: approved educational content only",()=>{
  for(const id of ["40839831","42010936","42932681","37615780","40240349","40998694","40640776","10.1186/s12909-026-09320-6"])assert.ok(page.includes(id),id);
  assert.doesNotMatch(page,/AIFE|private design prototype/i);
  assert.match(page,/Formative guidance; not validated assessment/);
  assert.match(page,/https:\/\/www.orthosg.org\/ai-playbook\//);
  assert.equal((page.match(/src="\/_vercel\/insights\/script.js"/g)||[]).length,1);
  assert.doesNotMatch(src,/localStorage|sessionStorage|fetch\(|XMLHttpRequest|sendBeacon|WebSocket/);
  assert.doesNotMatch(page,/<(?:input|textarea|form)\b/);
});
test("discoverable without changing the main navigation",()=>{
  assert.match(read("finals/index.html"),/<a href="\/ai-playbook\/">AI Playbook for Medical Students/);
  assert.match(read("research/index.html"),/<a href="\/ai-playbook\/">AI Playbook for Medical Students/);
  assert.match(read("index.html"),/<a href="\/ai-playbook\/">AI Playbook for Medical Students/);
  assert.match(read("sitemap.xml"),/<loc>https:\/\/www.orthosg.org\/ai-playbook\/<\/loc>/);
  assert.doesNotMatch(page.match(/<nav class="osg-nav"[\s\S]*?<\/nav>/)[0],/ai-playbook/);
});
test("only existing anonymous page count; URL is forced to canonical route",()=>{
  const inline=page.match(/<script>(document.documentElement.classList.add\("js"\)[\s\S]*?)<\/script>/)[1];
  const env={window:{},document:{documentElement:{classList:{add(){}}}}};
  vm.runInNewContext(inline,env);
  const [kind,clean]=env.window.vaq[0];
  assert.equal(kind,"beforeSend");
  assert.equal(clean({type:"pageview",url:"https://www.orthosg.org/ai-playbook/?example=fiction#test"}).url,"https://www.orthosg.org/ai-playbook/");
});

test("shared feedback registry prefills the playbook, not Other; other pages keep the default",()=>{
  const feedback = JSON.parse(read("content/site/registry.json")).feedback;
  const expected = "https://docs.google.com/forms/d/e/1FAIpQLSdBoiOICW4fpFNRPBa69lc1IStnqvDjI6YIrPBWcvlIbfgulQ/viewform?usp=pp_url&entry.1439680833=AI+Playbook+for+Medical+Students";
  assert.equal(feedback.pageForms["ai-playbook/index.html"], expected);
  const link = html => html.match(/<a class="osg-fix" href="([^"]+)"/)?.[1].replace(/&amp;/g,"&");
  assert.equal(link(page), expected);
  assert.equal(new URL(link(page)).searchParams.get("entry.1439680833"), "AI Playbook for Medical Students");
  for (const file of ["index.html","finals/index.html","research/index.html"]) assert.equal(link(read(file)),feedback.form,file);
  assert.equal(new URL(feedback.form).searchParams.get("entry.1439680833"),"Other");
});
