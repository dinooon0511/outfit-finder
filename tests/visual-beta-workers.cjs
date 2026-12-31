'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
if(fs.existsSync('visual-v9-mass/manifest.json')&&JSON.parse(fs.readFileSync('visual-v9-mass/manifest.json','utf8')).beta){require('./visual-mass-workers.cjs');return;}
const E=require('../engine.js'),C=require('../capsule-engine.js'),read=f=>JSON.parse(fs.readFileSync(f,'utf8')),d=read('visual-beta-records.json');
const root=process.cwd(),all=[],ids=new Set(d.records.map(r=>r.url)),seen=new Set();
for(const store of ['stockmann.ru','kanzler-style.ru']){
 const m=read('catalogs/'+store+'.json');
 for(const f of m.parts||[store+'.json'])for(const p of read('catalogs/'+f).products||[]){
  if(!seen.has(p.url)&&(ids.has(p.url)||E.classify(p)?.category==='shoe'&&all.filter(x=>x.category==='shoe').length<40)){all.push(p);seen.add(p.url)}
 }
}
assert(all.length>=300);
function worker(file,broken=false){
 let msgs=[];const context=vm.createContext({URL,AbortController,console,performance,setTimeout,clearTimeout,fetch:async()=>broken?{ok:false}:{ok:true,json:async()=>d},postMessage:x=>msgs.push(x)});
 context.self=context;context.importScripts=(...names)=>{for(const n of names)vm.runInContext(fs.readFileSync(path.join(root,n),'utf8'),context,{filename:n})};context.importScripts(file);
 return {async run(payload){msgs=[];await context.onmessage({data:payload});const t=msgs.find(x=>Object.hasOwn(x,'result')||x.error);assert(t&&!t.error,JSON.stringify(t));return JSON.parse(JSON.stringify(t))}};
}
(async()=>{
 const w=worker('visual-beta-catalog-worker.js'),off=worker('visual-beta-catalog-worker.js',true),cw=worker('visual-beta-capsule-worker.js');
 const scenarios=[];
 for(const [season,budget] of [['summer',60000],['mid',100000],['winter',150000]]){
  const args=['auto',budget,season,[],[],0,{includeShoes:false,direction:'minimal'},undefined],base=E.generate(all,...args),a=await w.run({rows:all,args}),b=await off.run({rows:all,args});
  assert.equal(JSON.stringify(base),JSON.stringify(b.result));assert(a.visualBeta.matched>=300);assert(a.result.filter(x=>x.complete).length>=base.filter(x=>x.complete).length);assert(a.result.every(x=>x.total<=budget&&new Set(x.items.map(p=>p.category)).size===x.items.length));
  scenarios.push({season,baseline:base.filter(x=>x.complete).length,visual:a.result.filter(x=>x.complete).length,meta:a.visualBeta});
 }
 const opts={season:'mid',budget:140000,count:10,limit:5,seed:901,maxMs:4000,preferences:{includeShoes:false,direction:'minimal'}},base=C.generateCapsules(all,opts),b=await cw.run({rows:all,opts});
 assert(b.result.total<=opts.budget);assert(!base.complete||b.result.complete&&b.result.lookCount>=base.lookCount);
 console.log('V9_BETA_WORKERS_OK',JSON.stringify({rows:all.length,scenarios,capsule:[base.complete,b.result.complete]}));
})().catch(e=>{console.error(e);process.exitCode=1});
