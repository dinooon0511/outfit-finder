'use strict';
// Research A/B. Original engine blobs are checked before execution, never written.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {createRank,chooseCapsule}=require('./visual-rank-v74.cjs');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8'),json=p=>JSON.parse(read(p));
const digest=x=>crypto.createHash('sha256').update(x).digest('hex').slice(0,20);
const blob=x=>crypto.createHash('sha1').update('blob '+Buffer.byteLength(x)+'\0').update(x).digest('hex');
const es=read('engine.js'),cs=read('capsule-engine.js');
assert.equal(blob(es),'779584196310542b391ed87ff0c3079c62b5dda1');assert.equal(blob(cs),'b50c12cc1409ebf378e9749291a7dd68eb22c5b2');
const fixture=new Map(read('scripts/v74-brand-fixture.txt').trim().split('\n').map(l=>{const [id,img,s,r,g]=l.split('|');return [id,{id,img,scores:s.split(',').map(Number),risk:Number(r),label:g.split(',').map(Number)}]}));assert.equal(fixture.size,60);
const E=require(path.join(root,'engine.js')),C=require(path.join(root,'capsule-engine.js'));
const files=[...json('catalogs/stockmann.ru.json').parts,'kanzler-style.ru.json'];const records=[],raw=[],known=new Map(),seen=new Set(),shoes=[],kanzler=[];
const shoePool=new Map();const matched={stockmann:0,kanzler:0},mismatch=[];
for(const file of files)for(const p of json('catalogs/'+file).products||[]){
 if(typeof p.url!=='string'||seen.has(p.url)||p.available===false)continue;seen.add(p.url);
 const id=digest(p.url),r=fixture.get(id);const classified=E.classify(p);if(!classified||E.excludedAudience(p))continue;
 if(file.startsWith('kanzler'))kanzler.push(p);
 if(r){if(typeof p.image!=='string'||digest(p.image)!==r.img){mismatch.push(id);continue;}records.push({url:p.url,image:p.image,category:classified.category,scores:r.scores,risk:r.risk});known.set(p.url,r);raw.push(p);matched[file.startsWith('stockmann')?'stockmann':'kanzler']++;}
 if(classified.category==='shoe'&&file.startsWith('stockmann')&&classified.price<=25000){
  const k=classified.subtype+'|'+classified.color_family+'|'+Number(E.facts26(classified).warm);
  const old=shoePool.get(k);if(!old||p.price<old.price)shoePool.set(k,p);
 }
}
shoes.push(...shoePool.values());const rank=createRank(records,true),off=createRank(records,false);
function engine(mode,ranker){const m={exports:{}};const code=es.replace('return n\n}\nfunction evaluate(items','return n+visualBonus(p,prefs)\n}\nfunction evaluate(items');assert.notEqual(code,es);new Function('module','exports','visualBonus',code)(m,m.exports,(p,prefs)=>ranker.bonus(p,prefs,mode));const n={exports:{}};new Function('module','exports','require',cs)(n,n.exports,()=>m.exports);return {E:m.exports,C:n.exports}}
const exp=engine('outfit',rank),disabled=engine('outfit',off);
function quality(looks,budget){const items=looks.flatMap(x=>x.items||[]);const q=items.filter(p=>known.has(p.url)).map(p=>known.get(p.url).label);return {n:looks.length,complete:looks.filter(x=>x.complete).length,items:items.length,scored:q.length,mean:q.length?[0,1,2].map(j=>+(q.reduce((n,x)=>n+x[j],0)/q.length).toFixed(2)):null,low:q.filter(x=>x[0]<=50).length,overBudget:looks.filter(x=>x.total>budget).length,duplicateCategories:looks.filter(x=>new Set(x.items.map(p=>p.category)).size!==x.items.length).length,looks:looks.map(x=>({total:x.total,items:x.items.map(p=>({id:digest(p.url),name:p.name,category:p.category,store:E.productStore(p),url:p.url,image:p.image}))}))}}
const stock=raw.filter(p=>E.productStore(p)==='stockmann.ru'),mix=raw.slice(),res=[];let offParity=true;
for(const [pool,season,budget,direction,withShoes,full] of [
 ['stock','summer',45000,'minimal',true,false],['stock','mid',80000,'casual',true,false],['stock','winter',120000,'minimal',true,false],['mix','summer',45000,'minimal',true,false],['mix','mid',80000,'smart',true,false],['mix','winter',120000,'minimal',true,false],['kanzler','mid',90000,'smart',false,true]
]){
 const input=pool==='kanzler'?kanzler:[...(pool==='stock'?stock:mix),...(withShoes?shoes:[])];const prefs={includeShoes:withShoes,direction};const args=['auto',budget,season,[],[],0,prefs];const a=E.generate(input,...args),b=exp.E.generate(input,...args);const o=disabled.E.generate(input,...args);
 offParity&&=JSON.stringify(a)===JSON.stringify(o);const result={kind:'outfits',pool,season,budget,withShoes,fullCatalog:full,baseline:quality(a,budget),visual:quality(b,budget)};res.push(result);console.log('V74_CASE',JSON.stringify({kind:result.kind,pool,season,baseline:{n:result.baseline.complete,mean:result.baseline.mean,scored:result.baseline.scored},visual:{n:result.visual.complete,mean:result.visual.mean,scored:result.visual.scored}}));
}
function capsuleQuality(c,budget){const q=quality(c?.items?.length?[c]:[],budget);delete q.duplicateCategories;return {...q,status:c?.status??'none',count:c?.items?.length||0,combinations:c?.lookCount??0,distinct:c?.distinctBaseCount??0,reach:c?.reach??0,minUsage:c?.minUsage??0,quality:c?.quality??0,validLooks:c?.looks?.every(l=>l.complete&&new Set(l.items.map(p=>p.category)).size===l.items.length)}}
for(const [pool,season,budget,count] of [['stock','summer',80000,8],['mix','mid',140000,10],['mix','winter',190000,12]]){
 const input=[...(pool==='stock'?stock:mix),...shoes],opts={season,budget,count,limit:5,seed:741,maxMs:2200,preferences:{includeShoes:true,direction:'minimal'}};
 const a=C.generateCapsules(input,opts),pick=chooseCapsule(a,a.capsules,rank,opts),b=pick.chosen;
 const result={kind:'capsule',pool,season,budget,count,shortlist:a.capsules?.length??0,decision:pick.reason,baseline:capsuleQuality(a,budget),visual:capsuleQuality(b,budget)};res.push(result);console.log('V74_CASE',JSON.stringify({kind:result.kind,pool,season,decision:pick.reason,baseline:{n:result.baseline.count,mean:result.baseline.mean,distinct:result.baseline.distinct},visual:{n:result.visual.count,mean:result.visual.mean,distinct:result.visual.distinct}}));
}
assert(offParity,'feature flag parity');
for(const r of res){for(const k of ['baseline','visual']){assert.equal(r[k].overBudget,0);if(r.kind==='outfits')assert.equal(r[k].duplicateCategories,0);else if(r[k].count)assert(r[k].validLooks)}}
const result={scope:'research; single AI visual reviewer; brand-excluded diagnostic ratings; only matched image URLs; footwear unscored; no evaluation of whole-look aesthetic yet',fixture:60,matched,unmatched:60-raw.length,imageMismatch:mismatch.length,neutralShoes:shoes.length,kanzlerCatalog:kanzler.length,offParity,paidAPICalls:0,productionWrite:false,results:res};
fs.mkdirSync('v74-output',{recursive:true});fs.writeFileSync('v74-output/report.json',JSON.stringify(result,null,2));console.log('V74_SUMMARY',JSON.stringify({...result,results:res.map(r=>({...r,baseline:{...r.baseline,looks:undefined},visual:{...r.visual,looks:undefined}}))}));
