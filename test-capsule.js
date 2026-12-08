const assert=require('node:assert/strict');
const E=require('./engine.js'),C=require('./capsule-engine.js'),demo=require('./demo.json');
for(let count=6;count<=20;count++)for(const season of ['summer','mid','winter','any']){
 const q=C.capsuleQuotas(count,season);assert.equal(Object.values(q).reduce((a,b)=>a+b,0),count);
 assert(Object.values(q).every(n=>Number.isInteger(n)&&n>=0));
}
for(const season of ['summer','mid','winter','any']){
 const o={count:12,budget:90000,season,maxMs:2500,limit:2};
 const r=C.generateCapsules(demo,o);assert.equal(r.status,'ok');assert.equal(r.items.length,12);
 assert(r.total<=o.budget);assert.equal(r.total,r.items.reduce((n,p)=>n+Math.round(p.price*100),0)/100);
 assert.equal(new Set(r.items.map(p=>p.url)).size,12);assert(r.minUsage>=2);assert(r.lookCount>0);
 const exact=C.enumerateCapsuleLooks(r.items,o);assert.equal(exact.lookCount,r.lookCount);assert.equal(new Set(exact.looks.map(x=>E.outfitKey(x.items))).size,r.lookCount);
 assert(r.looks.every(x=>x.complete&&E.evaluate(x.items,'auto',r.effectiveSeason,o.budget)));
 if(season==='any')assert.equal(r.effectiveSeason,'mid');
}
const make=(name,category,i,host='big.test',price=1000)=>({name,category,price,currency:'RUB',url:'https://'+host+'/'+i});
const big=[...Array.from({length:100},(_,i)=>make('Черная футболка модель '+i,'top','t'+i)),...Array.from({length:100},(_,i)=>make('Черные брюки модель '+i,'bottom','b'+i)),...Array.from({length:100},(_,i)=>make('Черные кеды модель '+i,'shoe','s'+i))];
const small=Array.from({length:12},(_,i)=>make('Белая футболка модель '+i,'top','t'+i,'small.test'));
const extra=[make('Красная футболка','top','red'),make('Футболка','top','unknown'),make('Черные зауженные джинсы','bottom','skinny')],pool=[...big,...small,...extra];
const opts={count:12,budget:16000,minBudget:11000,season:'summer',preferences:{excluded:['red']},maxMs:2500,limit:2};
const r=C.generateCapsules(pool,opts);assert.equal(r.status,'ok');assert(r.brands.length===2);assert(r.minUsage>=2);assert(r.items.every(p=>!['red','unknown'].includes(p.color_family)&&!p.name.includes('зауженные')));
const same=r.items.filter(p=>p.category==='top').slice(0,2).map(p=>p.url);assert.equal(same.length,2);
const rebuilt=C.rebuildCapsule(pool,{...r,locked:same},opts);assert.equal(rebuilt.status,'ok');assert(same.every(u=>rebuilt.items.some(p=>p.url===u)));assert(E.outfitKey(rebuilt.items)!==E.outfitKey(r.items));
const old=r.items.find(p=>!same.includes(p.url));const replacements=C.capsuleReplacements(pool,{...r,locked:same},old.url,{...opts,maxMs:1000});
assert(replacements.length>0);assert(replacements.every(x=>x.capsule.minUsage>=2&&x.capsule.items.length===12&&r.items.filter(p=>p.url!==old.url).every(p=>x.capsule.items.some(q=>q.url===p.url))));
assert.equal(C.capsuleReplacements(pool,{...r,locked:same},same[0],opts).length,0);
assert.equal(C.rebuildCapsule(pool,{...r,locked:r.items.map(p=>p.url)},opts).reason,'all_locked');
assert.equal(C.generateCapsules(pool,{...opts,locked:['https://missing.test/x']}).reason,'locked_conflict');
assert.equal(C.generateCapsules(pool.filter(p=>p.category!=='shoe'),opts).status,'no_match');
assert.equal(C.generateCapsules(pool,{...opts,budget:100,minBudget:0}).status,'no_match');
const fallback=C.generateCapsules(demo,{count:20,budget:90000,season:'summer',maxMs:2500});assert.equal(fallback.status,'no_match');if(fallback.fallback){assert(fallback.fallback.actualCount<20);assert(fallback.fallback.minUsage>=2);assert.equal(fallback.fallback.status,'partial')}
console.log('Capsule tests PASS');
