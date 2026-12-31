'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const E=require('../engine.js'),C=require('../capsule-engine.js'),{createRuntime,patchSource}=require('./visual-release-v9.cjs'),{explicitShoe}=require('./visual-passport-v8.cjs');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),hash=s=>crypto.createHash('sha256').update(s).digest('hex'),id=s=>hash(s).slice(0,20);
const out='v9-output';fs.mkdirSync(out,{recursive:true});
const src=fs.readFileSync('engine.js','utf8'),built=patchSource(src);fs.writeFileSync(out+'/engine-v9.cjs',built);
const V=require(path.resolve(out+'/engine-v9.cjs')),rec=read('v9-input/records.json'),byUrl=new Map(rec.map(r=>[r.url,r])),matches=[],raw=[],seen=new Set(),mismatch=[],stores=[...new Set(rec.map(r=>r.store))].sort();
for(const store of stores){
 const manifest=read('catalogs/'+store+'.json');const files=manifest.parts||[store+'.json'];
 for(const file of files)for(const p of read('catalogs/'+file).products||[]){
  const r=byUrl.get(p.url);if(!r||seen.has(p.url)||p.available===false||E.excludedAudience(p))continue;
  const c=E.classify(p);if(!c||explicitShoe(p)&&c.category!=='shoe'||c.category!==r.category||p.image!==r.image){mismatch.push(r.id);continue;}
  seen.add(p.url);raw.push(p);matches.push(r);
 }
}
const shoes=read('prepared/shoes.json'),rt=createRuntime(matches,{mode:'research'}),off=createRuntime(matches),cases=[],results=[],pairs=[],keys=[];
const byStore=Object.fromEntries(stores.map(s=>[s,raw.filter(p=>E.productStore(p)===s.replace(/^www\./,''))]));
const order=['stockmann.ru','kanzler-style.ru','befree.ru','www.sela.ru','limestore.com','zarina.ru','all-onlineshop.ru','humanist.clothing','mere.moscow','fablestore.ru','shuclothes.com','noconcept.ru'].filter(s=>byStore[s]?.length);
assert.equal(order.length,12,'all 12 stores must be represented');
const sets=[['stockmann.ru'],['kanzler-style.ru'],['befree.ru','www.sela.ru'],['limestore.com','zarina.ru'],['all-onlineshop.ru','humanist.clothing'],['mere.moscow','fablestore.ru'],['shuclothes.com','noconcept.ru'],['stockmann.ru','kanzler-style.ru'],['befree.ru','limestore.com','zarina.ru'],['humanist.clothing','mere.moscow','noconcept.ru']];
const now=()=>Number(process.hrtime.bigint())/1e6;
const clean=p=>({url:p.url,image:p.image,name:p.name,category:p.category,price:p.price,id:byUrl.get(p.url)?.id||id(p.url)});
function summary(looks,budget,locked,prefs){
 const items=looks.flatMap(l=>l.items),q=rt.rank.stats(items),values=looks.map(l=>rt.review(l.items,prefs));
 return {n:looks.length,complete:looks.filter(l=>l.complete).length,coverage:q.coverage,ratings:q.mean,cohesion:values.length?values.reduce((n,x)=>n+x.points,0)/values.length:null,evidence:values.reduce((n,x)=>n+x.evidence,0),distinct:new Set(looks.map(l=>l.items.filter(p=>['top','layer','bottom'].includes(p.category)).map(p=>p.url).sort().join('|'))).size,uniqueItems:new Set(items.map(p=>p.url)).size,overBudget:looks.filter(l=>l.total>budget).length,duplicate:looks.filter(l=>new Set(l.items.map(p=>p.category)).size!==l.items.length).length,lockViolation:looks.filter(l=>locked.some(u=>!l.items.some(p=>p.url===u))).length,looks:looks.map(l=>({items:l.items.map(clean),total:l.total,complete:l.complete}))};
}
function pair(kind,caseId,j,a,b){
 if(!a?.items?.length||!b?.items?.length||a.complete===false||b.complete===false)return;
 const signature=x=>x.items.map(p=>p.url).sort().join('|'),sa=signature(a),sb=signature(b);
 const pid=id(kind+'|'+caseId+'|'+j+'|'+sa+'|'+sb),flip=parseInt(hash('blind-v9:'+pid)[0],16)%2;
 pairs.push({id:pid,kind,caseId,identical:sa===sb,A:flip?b:a,B:flip?a:b});
 keys.push({id:pid,visual:flip?'A':'B',identical:sa===sb,signature:hash([sa,sb].sort().join('||'))});
}
let parity=true;
const outfitPlans=sets.flatMap((group,si)=>['summer','mid','winter'].map((season,j)=>({group,si,j,season,extra:false,round:0})));
for(let round=1;round<=3;round++)for(const [si,group] of sets.entries())for(const [j,season] of ['summer','mid','winter'].entries())outfitPlans.push({group,si,j,season,extra:true,round});
for(const [pi,plan] of outfitPlans.entries()){
 const {group,si,j,season,extra,round}=plan;
 // More varied scenarios only when needed to collect genuinely changed pairs.
 if(extra&&new Set(keys.filter(k=>!k.identical&&pairs.find(p=>p.id===k.id)?.kind==='outfit').map(k=>k.signature)).size>=150)break;
 const caseId='O'+String(pi+1).padStart(3,'0'),direction=['minimal','casual','smart','classic'][(si+j+round)%4],includeShoes=si!==1&&((si+j+round)%3===0),prefs={includeShoes,direction},budget=Math.round([45000,80000,130000][j]*[1,.72,1.3,1.65][round]);
 const input=group.flatMap(s=>byStore[s]).concat(includeShoes?shoes:[]),locked=[];
 // Original engine is responsible for validation; no forced invalid anchor.
 if(si===7&&j===1||extra&&round===2){const candidate=input.map(E.classify).find(p=>p?.category==='bottom'&&E.seasonAllows(p,season,E.normalizePreferences(prefs))&&p.price<budget*.3);if(candidate)locked.push(candidate.url)}
 const args=['auto',budget,season,[],locked,0,prefs],start=now(),a=E.generate(input,...args),baseMs=now()-start,t=now(),b=V.generate(input,...args,undefined,undefined,rt),visualMs=now()-t;
 if(!extra&&(si===0&&j===0||si===7&&j===1))parity&&=JSON.stringify(a)===JSON.stringify(V.generate(input,...args,undefined,undefined,off));
 const A=summary(a,budget,locked,prefs),B=summary(b,budget,locked,prefs);assert.equal(A.overBudget+B.overBudget+A.duplicate+B.duplicate+A.lockViolation+B.lockViolation,0);
 for(let k=0;k<Math.min(A.looks.length,B.looks.length);k++)pair('outfit',caseId,k,A.looks[k],B.looks[k]);
 const x={kind:'outfits',caseId,group,season,extra,direction,includeShoes,budget,locked,nProducts:input.length,baseMs:Math.round(baseMs),visualMs:Math.round(visualMs),baseline:A,visual:B};results.push(x);console.log('V9_OUTFIT',JSON.stringify({caseId,group,season,complete:[A.complete,B.complete],distinct:[A.distinct,B.distinct],unique:[A.uniqueItems,B.uniqueItems],ms:[x.baseMs,x.visualMs],ratings:[A.ratings,B.ratings]}));
}
assert(parity,'disabled mode must reproduce original engine');
for(const [si,group] of sets.entries())for(const [j,season] of ['summer','mid','winter'].entries()){
 const caseId='C'+String(si*3+j+1).padStart(2,'0'),includeShoes=si!==1&&((si+j)%3===0),budget=[85000,140000,210000][j],count=[8,10,12][j],prefs={includeShoes,direction:'minimal'},input=group.flatMap(s=>byStore[s]).concat(includeShoes?shoes:[]);
 const opts={season,budget,count,limit:5,seed:901+si*3+j,maxMs:2200,preferences:prefs},start=now(),a=C.generateCapsules(input,opts),baseMs=now()-start,t=now(),pick=rt.capsule(a,opts),b=pick.chosen,rerankMs=now()-t;
 const q=c=>({complete:c?.complete===true,items:(c?.items||[]).map(clean),total:c?.total||0,combinations:c?.lookCount||0,distinct:c?.distinctBaseCount||0,reach:c?.reach||0,minUsage:c?.minUsage||0,quality:c?.quality||0,validLooks:(c?.looks||[]).every(l=>l.complete&&new Set(l.items.map(p=>p.category)).size===l.items.length&&l.total<=budget)});
 const A=q(a),B=q(b);assert(A.total<=budget&&B.total<=budget&&A.validLooks&&B.validLooks);
 if(A.complete)assert(B.complete&&B.distinct>=A.distinct&&B.reach+1e-8>=A.reach&&B.minUsage>=A.minUsage&&B.combinations>=A.combinations);
 pair('capsule',caseId,0,A,B);
 results.push({kind:'capsule',caseId,group,season,budget,count,includeShoes,baseMs:Math.round(baseMs),rerankMs:Math.round(rerankMs*100)/100,decision:pick.reason,baseline:A,visual:B});console.log('V9_CAPSULE',JSON.stringify({caseId,group,season,complete:[A.complete,B.complete],decision:pick.reason,combinations:[A.combinations,B.combinations],price:[A.total,B.total],distinct:[A.distinct,B.distinct]}));
}
const report={version:'v9-rc3',scope:'frozen cached cohorts; V71 training overlap; no independent quality claim',stores:order,matched:matches.length,mismatch:mismatch.length,offParity:parity,paidApiCalls:0,productionWrite:false,releaseAllowed:false,reviewPairs:pairs.map(p=>({id:p.id,kind:p.kind})),results};
fs.writeFileSync(out+'/report.json',JSON.stringify(report));fs.writeFileSync(out+'/blind-key.json',JSON.stringify(keys));fs.writeFileSync(out+'/pairs.json',JSON.stringify(pairs));fs.writeFileSync(out+'/matched-records.json',JSON.stringify(matches));
const os=results.filter(r=>r.kind==='outfits'),cs=results.filter(r=>r.kind==='capsule');
const sum=(a,f)=>a.reduce((n,x)=>n+f(x),0),unique=new Set(keys.filter(k=>!k.identical).map(k=>k.signature)).size;
console.log('V9_SUMMARY',JSON.stringify({stores:order.length,matched:matches.length,mismatch:mismatch.length,outfitCases:os.length,capsuleCases:cs.length,completeOutfits:[sum(os,x=>x.baseline.complete),sum(os,x=>x.visual.complete)],completeCapsules:[sum(cs,x=>Number(x.baseline.complete)),sum(cs,x=>Number(x.visual.complete))],pairs:pairs.length,nonidenticalUnique:unique,changedCapsules:cs.filter(x=>x.decision==='predicted_basic_versatility_gain').length,baseMs:sum(os,x=>x.baseMs),visualMs:sum(os,x=>x.visualMs),offParity:parity,releaseAllowed:false}));
