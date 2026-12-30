import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext, Script } from 'node:vm';
import { gzipSync } from 'node:zlib';

const html = readFileSync('games/cortex-grove/index.html','utf8');
const source = id => html.match(new RegExp('<script id="'+id+'">([\\s\\S]*?)</script>'))[1];
const ctx = {}; runInNewContext(source('engine'),ctx); const G = ctx.Grove;
test('Cortex Grove is reached only through the arcade, with gentle effects by default',()=>{
  assert.match(html,/<meta name="robots" content="noindex">/);
  assert.match(html,/id="intense" aria-pressed="false">FX: gentle/);
  assert.match(source('ui'),/muted=\(globalThis\.OSGArcadePrefs\?\.readMute\(\) \?\? true\),intense=false/);
  assert.match(source('ui'),/if\(!ended&&intense\)/);
  assert.match(html,/Optional intense effects include stylised fantasy creature splatter/);
  assert.match(html,/Just for fun\. Nothing here is teaching or assessment/);
  assert.match(html,/data:image\/webp;base64,/);
  assert.ok(gzipSync(html).length < 275*1024);
  assert.match(readFileSync('games/index.html','utf8'),/href="\/games\/cortex-grove\//);
  for (const p of ['index.html','site-data.js','sitemap.xml','sw.js']) assert.doesNotMatch(readFileSync(p,'utf8'),/cortex-grove/);
  assert.doesNotMatch(source('ui'),/fetch\(|XMLHttpRequest|WebSocket|localStorage|sessionStorage/);
  new Script(source('ui'));
});
test('placement, affordability, recycling and linked allies',()=>{
  const s=G.newGame(0);
  assert.equal(G.place(s,0,0,'spike'),true);
  assert.equal(G.place(s,0,0,'moss'),false);
  assert.equal(G.place(s,0,1,'tessa'),true);
  assert.equal(G.linked(s,s.units[0]),true);
  assert.equal(G.recycle(s,0,1),true);
  assert.equal(s.energy,150-45-28+14);
  assert.equal(G.linked(s,s.units[0]),false);
  assert.equal(G.place(s,5,0,'spike'),false);
});
test('all five lane rotations reach a finite ending; idle loses, strategy wins',()=>{
  for (let seed=0;seed<5;seed++) for(const smart of [false,true]){
    const s=G.newGame(seed);
    if(smart){
      for (const r of G.threatLanes(s)) G.place(s,r,0,'spike');
      G.place(s,seed,1,'moss');
    }
    G.startWave(s);
    for(let tick=0;tick<7000&&!['won','lost'].includes(s.phase);tick++){
      if(smart&&tick%10===0){
        for(const r of G.threatLanes(s)) if(!s.units[r*6])G.place(s,r,0,'spike');
        for(let r=0;r<5;r++) if(!s.units[r*6])G.place(s,r,0,'spike');
        for(let r=0;r<5;r++) if(!s.units[r*6+1])G.place(s,r,1,'spike');
        for(let r=0;r<5;r++) if(!s.units[r*6+2])G.place(s,r,2,'tessa');
      }
      G.update(s); s.events.length=0;
      assert.ok(s.energy>=0&&s.energy<=300 && s.hearts>=0);
    }
    assert.equal(s.phase,smart?'won':'lost',`seed ${seed}`);
    if(smart)assert.equal(s.stats.cleared,10);
  }
});
