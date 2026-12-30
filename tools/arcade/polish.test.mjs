import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const rd=p=>readFileSync(p,'utf8');
const banner='Educational simulation tool only. Not for clinical diagnosis or patient care. Do not enter identifiable patient data.';
const paths=(d='.')=>readdirSync(d).flatMap(n=>{if(/^\.|^(tools|content|_archive|img|fonts|reports|node_modules|fellowship|parallax)$/.test(n))return [];const p=d+'/'+n;return statSync(p).isDirectory()?paths(p):p.endsWith('.html')?[p]:[]});
test('one exact banner and identical shared live nav; no fellowship links',()=>{
 const pages=paths(), nav=JSON.stringify(JSON.parse(rd('content/site/registry.json')).nav.map(x=>x.href));
 for(const p of pages){const h=rd(p),n=h.match(/<nav class="osg-nav"[^>]*>[\s\S]*?<\/nav>/)[0];assert.equal((h.match(/<p class="osg-banner">/g)||[]).length,1,p);if(!p.endsWith("research/index.html"))assert.equal(h.split(banner).length,2,p);else assert.match(h, /id="guardDialog"[^>]*hidden/);assert.equal(JSON.stringify([...n.matchAll(/href="([^"]+)"/g)].map(x=>x[1])),nav,p);assert.doesNotMatch(n,/fellowship|literature|\/atlas\b/)}
 for(const p of ['games/rat-sharpshooting/index.html','games/comet-reef/index.html'])assert.match(rd(p),/href="\/games\/cortex-grove\/" data-first>Play Cortex Grove instead/);
});
test('sound preference starts muted, only explicit choice writes, resets when cleared, handles blocked storage',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const context={window:{localStorage:storage}};runInNewContext(rd('games/kit/prefs.js'),context);
 const p=context.OSGArcadePrefs;assert.equal(p.readMute(),true);assert.equal(data.size,0);p.writeMute(false);assert.equal(p.readMute(),false);p.writeMute(true);assert.equal(p.readMute(),true);assert.equal(data.size,1);data.clear();assert.equal(p.readMute(),true);
 const denied={window:{get localStorage(){throw Error('blocked')}}};runInNewContext(rd('games/kit/prefs.js'),denied);assert.equal(denied.OSGArcadePrefs.readMute(),true);assert.doesNotThrow(()=>denied.OSGArcadePrefs.writeMute(false));
 for(const g of ['rat-sharpshooting','comet-reef','cortex-grove']){const h=rd('games/'+g+'/index.html');assert.match(h,/\/games\/kit\/prefs\.js/);assert.match(h,/Back to practice/)}
});
test('home uses the exact approved local radiograph, with source and licence, and no game or fellow promotion',()=>{
 assert.deepEqual(readFileSync('img/home-elbow-xray-kilborn.jpg'),readFileSync('_archive/home/home-elbow-xray-kilborn.jpg'));
 const h=rd('index.html');assert.match(h,/Kilborn et al\. \(2015\), fig\. 4a/);assert.match(h,/CC BY-SA 4\.0/);assert.match(h,/Reference film; practice uses a simulation/);assert.doesNotMatch(h,/cortex-grove|fellowship/);
});
