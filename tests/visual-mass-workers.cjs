'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path'),E=require('../engine.js'),C=require('../capsule-engine.js');
// Production routing is independent of beta preference, login and local storage.
for(const owner of ['', 'test-account']){
 const ctx=vm.createContext({window:{PC:{visualBetaOwner:()=>owner}},location:{href:'https://pclo.pages.dev/?visual=stable'},URL,history:{state:null,replaceState(){}}});
 vm.runInContext(fs.readFileSync('visual-beta.js','utf8'),ctx);
 assert.equal(ctx.window.PCLOVisualBeta.enabled(),true);
 assert.equal(ctx.window.PCLOVisualBeta.control(owner),null);
 ctx.window.PCLOVisualBeta.note({reason:'worker_fallback'});
}
const root=process.cwd(),read=f=>JSON.parse(fs.readFileSync(f,'utf8')),manifest=read('visual-v9-mass/manifest.json'),byStore={};
for(const store of Object.keys(read('catalog-counts.json').counts)){
 const m=read('catalogs/'+store+'.json');
 byStore[store]=(m.parts||[store+'.json']).flatMap(f=>read('catalogs/'+f).products||[]);
}
assert.equal(manifest.total,17252);assert.equal(Object.keys(manifest.stores).length,28);
function worker(file,{broken=false,alter=null}={}){
 let msgs=[],requests=[];const ctx=vm.createContext({URL,AbortController,console,performance,setTimeout,clearTimeout,fetch:async(url)=>{
  requests.push(url);if(broken)return {ok:false};
  const d=read(url.replace(/^\.\//,''));return {ok:true,json:async()=>alter?alter(url,d):d};
 },postMessage:x=>msgs.push(x)});
 ctx.self=ctx;ctx.importScripts=(...names)=>{for(const n of names)vm.runInContext(fs.readFileSync(path.join(root,n),'utf8'),ctx,{filename:n})};ctx.importScripts(file);
 return {ctx,requests,async run(payload){msgs=[];const t=performance.now();await ctx.onmessage({data:payload});const term=msgs.find(x=>Object.hasOwn(x,'result')||x.error);assert(term&&!term.error,JSON.stringify(term));return {...JSON.parse(JSON.stringify(term)),ms:performance.now()-t}}};
}
function valid(a,b,budget){
 assert(b.filter(x=>x.complete).length>=a.filter(x=>x.complete).length);
 assert(b.every(x=>x.total<=budget&&new Set(x.items.map(p=>p.category)).size===x.items.length));
 const unique=x=>new Set(x.flatMap(l=>l.items.map(p=>p.url))).size;
 assert(unique(b)>=unique(a));
 const bases=x=>new Set(x.map(o=>o.items.filter(p=>['bottom','top','layer'].includes(p.category)).map(p=>p.url).sort().join('|'))).size;assert(bases(b)>=bases(a)); 
}
(async()=>{
 // Loader-only exact coverage and failure tests over the actual full inventory.
 let count=0;const loads=[];
 for(const store of Object.keys(byStore)){
  const w=worker('visual-beta-catalog-worker.js'),start=performance.now(),x=await w.ctx.PCLOVisualBetaData.runtime(byStore[store]);
  const expected=manifest.stores[store]?.count||0;assert.equal(x.meta.matched,expected,store);
  assert(w.requests.every(u=>u.endsWith('/manifest.json')||u.endsWith('/'+store+'.json')),store+' fetched unrelated store');
  count+=x.meta.matched;loads.push({store,matched:x.meta.matched,ms:Math.round(performance.now()-start)});
 }
 assert.equal(count,17252);
 const raw=byStore['kanzler-style.ru'],w=worker('visual-beta-catalog-worker.js');
 assert.equal((await w.ctx.PCLOVisualBetaData.runtime(raw.map(p=>({...p,image:p.image+'?changed'})))).meta.matched,0);
 assert.equal((await w.ctx.PCLOVisualBetaData.runtime(raw.map(p=>({...p,personal:true})))).meta.matched,0);
 const match=raw.find(p=>E.classify(p)&&manifest.stores['kanzler-style.ru']&&p.image&&p.available!==false&&E.classify(p).category!=='shoe');
 const r=await w.ctx.PCLOVisualBetaData.runtime([match]);assert.equal(r.meta.matched,1);const c=E.classify(match);assert(r.rt.rank.get(c));assert.equal(r.rt.rank.get({...c,category:c.category==='bottom'?'top':'bottom'}),null);assert.equal(r.rt.rank.get({...c,personal:true}),null);
 const old=worker('visual-beta-catalog-worker.js',{alter:(u,d)=>{if(d.records)d.records.forEach(r=>r[6]-=8*86400);return d}});
 assert.equal((await old.ctx.PCLOVisualBetaData.runtime(raw)).meta.matched,0);
 const partial=worker('visual-beta-catalog-worker.js',{alter:(u,d)=>u.endsWith('/kanzler-style.ru.json')?{...d,model:'other'}:d});
 const mixed=await partial.ctx.PCLOVisualBetaData.runtime([...raw,...byStore['www.gate31.ru']]);assert.equal(mixed.meta.matched,20);
 // Full shop catalogs, not just the previously scored sample.
 const report=[];
 for(const [stores,season,budget] of [
  [['stockmann.ru'],'winter',90000],[['stockmann.ru'],'mid',65000],[['kanzler-style.ru'],'mid',50000],[['www.sela.ru','befree.ru'],'summer',30000],[['stockmann.ru','kanzler-style.ru'],'mid',80000]
 ]){
  const rows=stores.flatMap(s=>byStore[s]),args=['auto',budget,season,[],[],0,{includeShoes:false,direction:'minimal'},undefined];
  const t=performance.now(),a=E.generate(rows,...args),baseMs=performance.now()-t,b=await worker('visual-beta-catalog-worker.js').run({rows,args});
  console.log('V91_CASE',JSON.stringify({stores,season,before:a.map(o=>o.items.map(p=>p.url)),after:b.result.map(o=>o.items.map(p=>p.url)),meta:b.visualBeta}));valid(a,b.result,budget);assert.equal(b.visualBeta.matched,stores.reduce((n,s)=>n+manifest.stores[s].count,0));
  const assess=ls=>({meanQuality:ls.reduce((n,o)=>n+o.editorialQuality,0)/Math.max(1,ls.length),distinctItems:new Set(ls.flatMap(o=>o.items.map(p=>p.url))).size,bottoms:new Set(ls.flatMap(o=>o.items.filter(p=>p.category==='bottom').map(p=>p.url))).size,outers:new Set(ls.flatMap(o=>o.items.filter(p=>p.category==='outer').map(p=>p.url))).size,items:ls.map(o=>({price:o.total,items:o.items.map(p=>({name:p.name,category:p.category,url:p.url,image:p.image})),rules:o.rules.filter(r=>r.startsWith('V91-'))}))});
  report.push({stores,season,baseline:a.filter(x=>x.complete).length,visual:b.result.filter(x=>x.complete).length,baseMs:Math.round(baseMs),visualMs:Math.round(b.ms),...b.visualBeta,before:assess(a),after:assess(b.result)});
 }
 const args=['auto',50000,'mid',[],[],0,{includeShoes:false,direction:'minimal'},undefined],base=E.generate(raw,...args),fallback=await worker('visual-beta-catalog-worker.js',{broken:true}).run({rows:raw,args});assert.deepEqual(fallback.result,JSON.parse(JSON.stringify(base)));
 const opts={season:'mid',budget:140000,count:10,limit:5,seed:901,maxMs:4000,preferences:{includeShoes:false,direction:'minimal'}},rows=[...byStore['stockmann.ru'],...raw],a=C.generateCapsules(rows,opts),b=await worker('visual-beta-capsule-worker.js').run({rows,opts});
 assert(b.result.total<=opts.budget);assert(!a.complete||b.result.complete&&b.result.lookCount>=a.lookCount);
 const result={total:count,loads,report,capsule:{complete:[a.complete,b.result.complete],combinations:[a.lookCount,b.result.lookCount],visualMs:Math.round(b.ms),meta:b.visualBeta},scope:'Node VM worker, actual full catalog and local mocked HTTP; not physical phone'};
 fs.writeFileSync('v9-mass-integration-report.json',JSON.stringify(result,null,2));console.log('V9_MASS_INTEGRATION_OK',JSON.stringify(result));
})().catch(e=>{console.error(e);process.exitCode=1});
