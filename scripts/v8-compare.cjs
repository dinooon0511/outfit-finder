'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const E=require('../engine.js'),C=require('../capsule-engine.js'),{createVisual,patchEngine,sidecar,explicitShoe}=require('./visual-passport-v8.cjs');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),id=s=>crypto.createHash('sha256').update(s).digest('hex').slice(0,20),clothing=new Set(['bottom','layer','top','outer']);
const manifest=read('prepared/manifest.json'),byId=new Map(manifest.map(r=>[r.id,r])),rows=[],shards=[],photoMap=new Map();
for(const d of fs.readdirSync('all-shards')){
 const dir=path.join('all-shards',d),p=path.join(dir,'predictions.jsonl');if(!fs.existsSync(p))continue;
 for(const r of fs.readFileSync(p,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)){
  assert(byId.has(r.id)&&byId.get(r.id).url===r.url&&byId.get(r.id).image===r.image);rows.push(r);
  const f=path.join(dir,'photos',r.id+'.jpg');if(fs.existsSync(f))photoMap.set(r.id,f);
 }
 if(fs.existsSync(path.join(dir,'summary.json')))shards.push(read(path.join(dir,'summary.json')));
}
assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
const out='v8-output';fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'predictions.jsonl'),rows.map(JSON.stringify).join('\n')+'\n');
const records=rows.filter(r=>r.status==='processed'&&!explicitShoe(r)).map(r=>({name:r.name,url:r.url,image:r.image,category:r.category,...r.v75,sha256:r.sha256}));fs.writeFileSync(path.join(out,'passport-sidecar.json'),JSON.stringify(sidecar(rows)));const visual=createVisual(records,true),off=createVisual(records,false);
const engineSrc=fs.readFileSync('engine.js','utf8'),exp=patchEngine(engineSrc,visual),disabled=patchEngine(engineSrc,off);
const ids=new Set(manifest.map(r=>r.id)),raw=[],seen=new Set();
for(const file of [...read('catalogs/stockmann.ru.json').parts,'kanzler-style.ru.json'])for(const p of read('catalogs/'+file).products||[]){if(typeof p.url==='string'&&ids.has(id(p.url))&&!seen.has(p.url)){seen.add(p.url);if(p.available!==false&&!E.excludedAudience(p)&&E.classify(p)&&!(explicitShoe(p)&&E.classify(p).category!=='shoe'))raw.push(p)}}
const shoes=read('prepared/shoes.json'),stock=raw.filter(p=>E.productStore(p)==='stockmann.ru'),kanzler=raw.filter(p=>E.productStore(p)==='kanzler-style.ru'),scenarios=[];
function summary(looks,budget,prefs){
 const items=looks.flatMap(o=>o.items||[]),stats=visual.rank.stats(items),values=looks.map(o=>visual.review(o.items,prefs)),foundations=new Set(looks.map(o=>o.items.filter(p=>['bottom','top','layer'].includes(p.category)).map(p=>p.url).sort().join('|')));
 return {n:looks.length,complete:looks.filter(o=>o.complete).length,visualCoverage:stats.coverage,predictedRatings:stats.mean,strictRisk:stats.risk,cohesion:values.length?values.reduce((n,x)=>n+x.points,0)/values.length:null,cohesionEvidence:values.reduce((n,x)=>n+x.evidence,0),distinct:foundations.size,uniqueItems:new Set(items.map(p=>p.url)).size,overBudget:looks.filter(o=>o.total>budget).length,duplicateCategories:looks.filter(o=>new Set(o.items.map(p=>p.category)).size!==o.items.length).length,looks:looks.map(o=>({total:o.total,complete:o.complete,items:o.items.map(p=>({id:id(p.url),category:p.category,url:p.url,image:p.image,name:p.name}))}))};
}
const cases=[['stock','summer',45000,'minimal',true],['stock','mid',80000,'casual',true],['stock','winter',120000,'minimal',true],['kanzler','mid',50000,'smart',false],['mix','summer',45000,'minimal',true],['mix','mid',80000,'casual',true],['mix','winter',120000,'minimal',true]];
const now=()=>Number(process.hrtime.bigint())/1e6;
for(const [pool,season,budget,direction,withShoes] of cases){
 const input=pool==='kanzler'?kanzler:pool==='stock'?[...stock,...shoes]:[...raw,...shoes],prefs={includeShoes:withShoes,direction},args=['auto',budget,season,[],[],0,prefs];
 let t=now();const a=E.generate(input,...args),baseMs=now()-t;t=now();const b=exp.generate(input,...args),visualMs=now()-t;
 if(scenarios.length===0)assert.deepEqual(disabled.generate(input,...args),a);
 const A=summary(a,budget,prefs),B=summary(b,budget,prefs);assert.equal(A.overBudget+B.overBudget+A.duplicateCategories+B.duplicateCategories,0);
 const r={kind:'outfits',pool,season,direction,budget,withShoes,oneSearchPerVariant:true,baselineMs:Math.round(baseMs),visualMs:Math.round(visualMs),baseline:A,visual:B};scenarios.push(r);console.log('V8_CASE',JSON.stringify({...r,baseline:{...A,looks:undefined},visual:{...B,looks:undefined}}));
}
for(const [pool,season,budget,count] of [['stock','summer',80000,8],['kanzler','mid',100000,10],['mix','mid',140000,10],['mix','winter',190000,12]]){
 const input=pool==='kanzler'?kanzler:pool==='stock'?[...stock,...shoes]:[...raw,...shoes],opts={season,budget,count,limit:5,seed:751,maxMs:4000,preferences:{includeShoes:pool!=='kanzler',direction:'minimal'}};
 let t=now();const a=C.generateCapsules(input,opts),searchMs=now()-t;t=now();const pick=visual.capsule(a,a.capsules,opts),b=pick.chosen,rerankMs=now()-t;
 const q=c=>({status:c?.status,items:c?.items?.length||0,total:c?.total||0,combinations:c?.lookCount||0,distinct:c?.distinctBaseCount||0,reach:c?.reach||0,minUsage:c?.minUsage||0,quality:c?.quality||0,clothing:visual.rank.stats(c?.items||[]),review:summary(c?.looks||[],budget,opts.preferences),capsuleItems:(c?.items||[]).map(p=>({id:id(p.url),category:p.category,name:p.name,url:p.url,image:p.image}))});
 const A=q(a),B=q(b);assert(A.total<=budget&&B.total<=budget&&A.review.duplicateCategories===0&&B.review.duplicateCategories===0);
 const r={kind:'capsule',pool,season,count,budget,searchMs:Math.round(searchMs),rerankMs:Math.round(rerankMs*100)/100,oneSearch:true,decision:pick.reason,baseline:A,visual:B};scenarios.push(r);console.log('V8_CAPSULE',JSON.stringify({pool,season,decision:pick.reason,base:A.items,visual:B.items,combinations:[A.combinations,B.combinations],rerankMs:r.rerankMs}));
}
const coverage={};for(const store of ['stockmann.ru','kanzler-style.ru']){
 const planned=manifest.filter(r=>r.store===store),rr=rows.filter(r=>r.store===store),ok=rr.filter(r=>r.status==='processed'),n=planned.filter(r=>clothing.has(r.category)).length;
 coverage[store]={planned:planned.length,clothingPlanned:n,attempted:rr.length,processed:ok.length,photoOnly:rr.filter(r=>r.status==='photo_only').length,uniquePhotos:new Set(ok.map(r=>r.sha256)).size,classifiedWidth:ok.filter(r=>r.v75.width!=='unknown').length,legShape:ok.filter(r=>r.category==='bottom'&&r.v75.shape!=='unknown').length,bottoms:ok.filter(r=>r.category==='bottom').length,statuses:rr.reduce((m,r)=>(m[r.status]=(m[r.status]||0)+1,m),{})};
}
const report={scope:'shadow replay on frozen V7.5 cohort; experimental ratings; explicit passport only; known misclassified footwear excluded from both clothing pools; no independent release validation',planned:manifest.length,rows:rows.length,coverage,heavyCalls:shards.reduce((n,s)=>n+s.heavy_calls,0),shards,paidApiCalls:0,productionWrite:false,releaseAllowed:false,scenarios};
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
console.log('V8_SUMMARY',JSON.stringify({...report,scenarios:scenarios.map(s=>({kind:s.kind,pool:s.pool,season:s.season,decision:s.decision,complete:[s.baseline.complete??s.baseline.items,s.visual.complete??s.visual.items],predictedRatings:[s.baseline.predictedRatings??s.baseline.clothing?.mean,s.visual.predictedRatings??s.visual.clothing?.mean],ms:[s.baselineMs??s.searchMs,s.visualMs??s.rerankMs]}))}));
 // Blind paired review of generated sets, with original analysis thumbnails when available.
const folder=path.join(out,'review');fs.mkdirSync(folder,{recursive:true});const map=[],cards=[];const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
for(const [i,s] of scenarios.entries()){
 const order=parseInt(id('review'+i)[0],16)%2?['visual','baseline']:['baseline','visual'];map.push({case:i+1,order,pool:s.pool,season:s.season,kind:s.kind});
 let columns=order.map((k,j)=>{
  const groups=s.kind==='outfits'?s[k].looks:[{items:s[k].capsuleItems}];
  return '<section><h3>'+['A','B'][j]+'</h3>'+groups.map((g,n)=>'<div class="look"><small>'+String(n+1)+'</small>'+g.items.map(p=>{const f=photoMap.get(p.id);if(f){const target=p.id+'.jpg';fs.copyFileSync(f,path.join(folder,target));return '<figure><img src="'+target+'"><figcaption>'+esc(p.category)+'</figcaption></figure>'}return '<figure><div>Фото не сохранено</div><figcaption>'+esc(p.category)+'</figcaption></figure>'}).join('')+'</div>').join('')+'</section>';
 });
 cards.push('<article><h2>Сценарий '+(i+1)+' · '+esc(s.season)+'</h2><main>'+columns.join('')+'</main></article>');
}
fs.writeFileSync(path.join(out,'blind-key.json'),JSON.stringify(map));fs.writeFileSync(path.join(folder,'index.html'),'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{font:16px system-ui;margin:16px}main{display:grid;grid-template-columns:1fr 1fr;gap:12px}.look{display:flex;flex-wrap:wrap;border:1px solid #ddd;margin:8px 0;padding:4px}figure{width:95px;margin:3px}img{width:95px;height:130px;object-fit:contain}figcaption{font-size:11px}article{margin-bottom:20px}</style><h1>Слепое сравнение образов P:CLO V8</h1><p>Оценивать цельность, пропорции, совместимость и повторяемость; отсутствие фото отмечать отдельно. Не открывать ключ до окончания оценки.</p>'+cards.join(''));
const ready=rows.length===manifest.length&&Object.values(coverage).every(v=>v.processed>=Math.ceil(v.clothingPlanned*.9))&&shards.length===5&&shards.every(s=>s.heavy_errors===0);
if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,'## V8 coverage\n'+Object.entries(coverage).map(([k,v])=>'- '+k+': '+v.processed+'/'+v.clothingPlanned+' scored clothing; '+v.photoOnly+' photo only\n').join('')+'\nCoverage gate: **'+(ready?'PASS':'NOT MET')+'**. No independent ratings yet; no production changes.\n');
if(!ready)process.exitCode=1;
console.log('V8_RELEASE_GATE',JSON.stringify({releaseAllowed:false,reason:'heldout width/shape/length/collar gates not met; no second reviewer; no mobile benchmark',width:{forced:32,n:48,accepted:0},shape:{correct:16,accepted:21,n:24},length:{correct:31,accepted:41,n:47},collar:{forced:17,n:23,accepted:0}}));
