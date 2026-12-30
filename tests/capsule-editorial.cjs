const assert=require('node:assert/strict');
const C=require('../capsule-engine.js'),E=require('../engine.js');
let id=0;
const item=(name,category,extra={})=>({name,category,currency:'RUB',price:1000,url:'https://capsule.test/'+id++,...extra});
const summer={count:6,budget:10000,season:'summer',maxMs:1500};
const base=[item('Черные прямые брюки','bottom'),item('Серые прямые брюки','bottom'),item('Белые кеды','shoe')];
const nearDuplicates=[...base,item('Черная футболка модель А','top'),item('Черная футболка модель Б','top'),item('Черная футболка модель В','top')];
const varied=[...base,item('Черная футболка','top'),item('Белая футболка','top'),item('Темно-синее поло','top')];
const a=C.reviewCapsule(nearDuplicates,summer),b=C.reviewCapsule(varied,summer);
assert(a.valid&&b.valid);
assert.equal(a.lookCount,b.lookCount,'same permutations do not imply equal wardrobe value');
assert.equal(a.distinctBaseCount,2);assert.equal(b.distinctBaseCount,6);
assert(b.quality>a.quality&&b.score>a.score&&b.similarityPenalty<a.similarityPenalty);
assert(b.dimensions.versatility>a.dimensions.versatility);
// Changing a hidden base under a closed sweater must not inflate visual variety.
const mid=[item('Черные прямые брюки','bottom'),item('Серые прямые брюки','bottom'),item('Белая футболка','top'),item('Черная футболка','top'),item('Черный шерстяной свитер','layer'),item('Серые кожаные кеды','shoe')];
const m=C.reviewCapsule(mid,{...summer,season:'mid'});
assert(m.valid);assert(m.lookCount>m.distinctBaseCount);assert.equal(m.distinctBaseCount,2);
assert(m.looks.slice(0,2).every(l=>l.items.find(p=>p.category==='layer')));
const cold=[item('Коричневая зимняя дублёнка','outer'),item('Черные прямые брюки','bottom'),item('Серые прямые брюки','bottom'),item('Серый шерстяной свитер','layer'),item('Черный лонгслив','top'),item('Черные зимние ботинки на меху','shoe'),item('Текстильные кроссовки','shoe'),item('Черная футболка','top')];
const winter={...summer,count:7,season:'winter',preferences:{temperature:-12},locked:[cold[0].url,cold[1].url]};
const w=C.generateCapsules(cold,winter);
assert.equal(w.status,'ok');assert(w.items.every(p=>p.url!==cold[6].url));assert(w.items.some(p=>p.url===cold[5].url));
assert(winter.locked.every(u=>w.items.some(p=>p.url===u)));
const conflict=C.generateCapsules(cold,{...winter,locked:[cold[6].url]});
assert.equal(conflict.reason,'locked_conflict');assert.equal(conflict.diagnostics.lockedIssues[0].reason,'season');
// Warm mild-weather outer + base counts as seasonal coverage, without unnecessary knitwear.
const mild=[item('Черная легкая куртка','outer'),item('Серые прямые брюки','bottom'),item('Синие прямые джинсы','bottom'),item('Белая футболка','top'),item('Черная футболка','top'),item('Белые кожаные кеды','shoe')];
const mildOpts={...summer,season:'mid',preferences:{temperature:15}};
const mildResult=C.generateCapsules(mild,mildOpts);assert.equal(mildResult.status,'ok');
const all=[...new Map([...nearDuplicates,...varied].map(p=>[p.url,p])).values()];
const replacement=C.capsuleReplacements(all,a,nearDuplicates[3].url,summer);
assert(replacement.length);assert(replacement[0].capsule.distinctBaseCount>a.distinctBaseCount);
for(const c of [a,b,m,w,mildResult,...replacement.map(x=>x.capsule)]){
 assert(c.lookCount===c.looks.length&&c.distinctBaseCount<=c.lookCount);
 assert(c.minUsage>=2&&c.reach>=.65);
 assert(c.looks.every(l=>l.complete&&new Set(l.items.map(p=>p.category)).size===l.items.length));
 assert(c.quality>=0&&c.quality<=100&&Object.values(c.dimensions).every(x=>x>=0&&x<=100));
}
console.log('Capsule editorial: independent bases, functional diversity, quality ranking, seasonal footwear, mild weather, replacement PASS');

// Seasonal balance is enforced in generated capsules, including shoe-free builds.
const demo=require('../demo.json');
const noisy=['Чёрная футболка с принтом','Белая футболка с вышивкой','Футболка неоновая','Белая футболка с логотипом','Красная футболка','Футболка в полоску'].map(n=>item(n,'top'));
for(const p of noisy)assert(!C.capsuleBasic(E.classify(p)),p.name);
const wardrobe=demo.concat(item('Серый лонгслив','top'),item('Черная футболка','top'),item('Белый лонгслив из хлопка','top'),noisy,Array.from({length:16},(_,i)=>item('Черные прямые брюки '+i,'bottom')));
for(const includeShoes of [false,true]){
 const opts={count:12,season:'mid',budget:90000,maxMs:2500,limit:1,preferences:{includeShoes}};
 const q=C.capsuleQuotas(12,'mid',includeShoes);
 assert.equal(q.bottom,3);assert.equal(q.layer,3);assert.equal(q.outer,2);assert.equal(q.shoe,Number(includeShoes));
 const result=C.generateCapsules(wardrobe,opts);
 assert.equal(result.status,'ok');
 const amount=k=>result.items.filter(p=>p.category===k).length;
 assert(amount('bottom')<=3&&amount('layer')>=3&&amount('outer')>=1);
 assert(result.items.every(p=>!noisy.some(q=>q.url===p.url)));
 assert.equal(amount('shoe')>0,includeShoes);
 const top=result.items.find(p=>p.category==='top');
 const swaps=C.capsuleReplacements(wardrobe,result,top.url,opts);
 assert(swaps.every(s=>s.product.category==='top'&&C.capsuleBasic(s.product)));
}
for(const season of ['mid','winter','summer'])for(let count=6;count<=20;count++){
 const a=C.capsuleQuotas(count,season),b=C.capsuleQuotas(count,season,false);
 assert.equal(a.bottom,b.bottom);assert.equal(b.shoe,0);
 assert.equal(Object.values(b).reduce((x,y)=>x+y),count);
}
console.log('Capsule v3: base-only additions, shoe-free quotas and seasonal balance PASS');
assert.equal(C.reviewCapsule([],{budget:10000}).valid,false);
const cottonSneaker=E.classify(item('Кеды хлопковые Tommy Hilfiger','shoe'));
assert(!C.capsuleBasic(cottonSneaker,'winter'));
assert(C.capsuleBasic(cottonSneaker,'summer'));
