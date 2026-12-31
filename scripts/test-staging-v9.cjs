'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const out='staging-v9',src='rc3';fs.mkdirSync(out,{recursive:true});
for(const f of ['engine-v9.js','visual-runtime-v9.js'])fs.copyFileSync(path.join(src,f),path.join(out,f));
for(const f of ['auto-brands.js','capsule-engine.js'])fs.copyFileSync(f,path.join(out,f));
for(const f of ['visual-staging-v9.js','catalog-worker-v9.js','capsule-worker-v9.js'])fs.copyFileSync(path.join('scripts/staging-v9',f),path.join(out,f));
function worker(file){
 let messages=[];const ctx=vm.createContext({URL,TextEncoder,crypto:crypto.webcrypto,console,performance,setTimeout,clearTimeout,postMessage:x=>messages.push(x)});
 ctx.self=ctx;ctx.importScripts=(...files)=>{for(const f of files)vm.runInContext(fs.readFileSync(path.join(out,f),'utf8'),ctx,{filename:f})};
 ctx.importScripts(file);
 return {ctx,async run(data){messages=[];await ctx.onmessage({data});const terminal=messages.find(x=>Object.hasOwn(x,'result')||x.error);assert(terminal&&!terminal.error,JSON.stringify(terminal));return terminal.result}};
}
(async()=>{
 const w=worker('catalog-worker-v9.js'),cw=worker('capsule-worker-v9.js'),now=Date.now(),digest=s=>crypto.createHash('sha256').update(s).digest('hex');
 const raw=JSON.parse(fs.readFileSync(src+'/report.json','utf8')),records=JSON.parse(fs.readFileSync(src+'/matched-records.json','utf8')),productMap=new Map();
 for(const x of raw.results)for(const mode of ['baseline','visual'])for(const p of (x.kind==='outfits'?x[mode].looks.flatMap(l=>l.items):x[mode].items))if(p.price>0)productMap.set(p.url,{...p,available:true,currency:'RUB'});
 const rows=[...productMap.values()].filter(p=>/stockmann\.ru|kanzler-style\.ru/.test(p.url)||p.category==='shoe'),matched=new Set(rows.map(p=>p.url));
 const sidecar={schema:1,model:w.ctx.PCLOVisualStaging.MODEL,sourceCommit:w.ctx.PCLOVisualStaging.SNAPSHOT,releaseAllowed:false,rows:{}};
 for(const r of records.filter(r=>matched.has(r.url)))sidecar.rows[digest(r.url).slice(0,20)]=[digest(r.image).slice(0,32),r.sha256,r.category,r.scores.map(Math.round),Math.round(r.risk*1000),Math.floor(now/1000)];
 const config={mode:'research',sidecars:[sidecar]},rt=w.ctx.PCLOVisualStaging;
 assert((await rt.runtime(rows,config,now)).active);
 assert(!(await rt.runtime(rows,{...config,mode:'pilot'},now)).active);
 assert(!(await rt.runtime(rows,undefined,now)).active);
 assert(!(await rt.runtime(rows,{mode:'research',sidecars:[{...sidecar,model:'other'}]},now)).active);
 assert(!(await rt.runtime(rows,config,now+8*864e5)).active);
 assert(!(await rt.runtime(rows,{...config,sidecars:[sidecar,sidecar]},now)).active);
 assert(!(await rt.runtime(rows.map(p=>({...p,image:p.image+'?changed'})),config,now)).active);
 const report=[];
 for(const [season,budget] of [['summer',60000],['mid',100000],['winter',150000]]){
  const payload={task:'generate',rows,args:['auto',budget,season,[],[],0,{includeShoes:true,direction:'minimal'},undefined]};
  const a=await w.run(payload),off=await w.run({...payload,visual:{...config,mode:'pilot'}}),b=await w.run({...payload,visual:config}),again=await w.run(payload);
  assert.equal(JSON.stringify(a),JSON.stringify(off));assert.equal(JSON.stringify(a),JSON.stringify(again));
  assert(b.filter(x=>x.complete).length>=a.filter(x=>x.complete).length);
  assert(b.every(x=>x.total<=budget&&new Set(x.items.map(p=>p.category)).size===x.items.length));
  report.push({season,baseline:a.filter(x=>x.complete).length,visual:b.filter(x=>x.complete).length});
 }
 const opts={season:'summer',budget:120000,count:8,limit:5,seed:901,maxMs:2200,preferences:{includeShoes:false,direction:'minimal'}};
 const a=await cw.run({rows,opts}),b=await cw.run({rows,opts,visual:config});assert(b.total<=opts.budget);if(a.complete&&b.complete)assert(b.lookCount>=a.lookCount);
 fs.writeFileSync(out+'/staging-test.json',JSON.stringify({scope:'Node VM worker protocol, reduced actual result fixture; not mobile browser or full application; sidecar timestamps synthetic for test',rows:rows.length,records:Object.keys(sidecar.rows).length,report,capsules:[a.complete,b.complete],productionWrite:false},null,2));
 console.log('V9_STAGING_PASS',JSON.stringify({rows:rows.length,records:Object.keys(sidecar.rows).length,report,capsules:[a.complete,b.complete]}));
})().catch(e=>{console.error(e);process.exitCode=1});
