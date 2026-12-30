/* Capsule engine v1: exact enumeration within a bounded heuristic search. */
(function(root,factory){
 if(typeof module!=='undefined'&&module.exports)module.exports=factory(require('./engine.js'));
 else root.CapsuleEngine=factory({facts26,insulatingLayer27,guide,capsuleBase,classify,evaluate,seasonAllows,outfitDetails,seasonalMinimums,preferenceAllowed,preferenceWeight,normalizePreferences,tasteWeights,tasteAdjustment,productStore,outfitKey,generate,prepareValue23});
})(typeof globalThis!=='undefined'?globalThis:this,function(E){
'use strict';
const CATS=['top','bottom','layer','outer','shoe'],SIZES=[6,8,10,12,15,20];
const QUOTAS={summer:[[3,2,0,0,1],[4,3,0,0,1],[4,4,0,0,2],[6,4,0,0,2],[7,5,1,0,2],[9,7,1,0,3]],mid:[[1,2,1,1,1],[2,2,2,1,1],[3,2,2,1,2],[4,3,2,1,2],[5,4,3,1,2],[6,5,4,2,3]],winter:[[1,1,2,1,1],[2,2,2,1,1],[2,2,3,1,2],[3,3,3,1,2],[4,4,3,2,2],[5,5,5,2,3]]};
const cents=p=>Math.round(Number(p.price)*100),sum=items=>items.reduce((n,p)=>n+cents(p),0),key=items=>E.outfitKey(items);
const model=p=>[E.productStore(p),p.category,String(p.modelId||p.model_id||p.name||'').toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9]+/giu,' ').trim()].join('|');
const modelColor=p=>model(p)+'|'+(p.colors?.length?p.colors.slice().sort().join(','):p.color_family);
const colors=p=>p.colors?.length?p.colors:[p.color_family],known=p=>colors(p).filter(c=>c&&c!=='unknown');
const warm=E.insulatingLayer27;
const standalone=p=>p.category==='top'||p.category==='layer'&&p.standalone;
const group=items=>Object.fromEntries(CATS.map(c=>[c,items.filter(p=>p.category===c)]));
function capsuleQuotas(count,season='any',includeShoes=true){
 if(!Number.isInteger(count)||count<6||count>20)throw Error('Размер капсулы: от 6 до 20 вещей');
 const rows=QUOTAS[season==='any'?'mid':season];if(!rows)throw Error('Некорректный сезон');
 const hi=SIZES.findIndex(x=>x>=count),lo=SIZES[hi]===count?hi:hi-1;
 const raw=rows[lo].map((x,i)=>lo===hi?x:x+(rows[hi][i]-x)*(count-SIZES[lo])/(SIZES[hi]-SIZES[lo]));
 const q=raw.map(Math.floor),order=[1,0,2,4,3].sort((a,b)=>(raw[b]-q[b])-(raw[a]-q[a]));
 for(const i of order.slice(0,count-q.reduce((a,b)=>a+b,0)))q[i]++;
 if(!includeShoes){const slots=q[4];q[4]=0;const order=season==='summer'?[0,1]:[0,1,2];for(let i=0;i<slots;i++)q[order[i%order.length]]++;}
 return Object.fromEntries(CATS.map((c,i)=>[c,q[i]]))
}
function options(o={}){
 const count=o.count??12,season=o.season??'any',budget=Number(o.budget),minBudget=Number(o.minBudget??0);
 capsuleQuotas(count,season);
 if(!Number.isFinite(budget)||budget<=0||!Number.isFinite(minBudget)||minBudget<0||minBudget>budget)throw Error('Некорректный диапазон бюджета');
 return {count,season,effective:season==='any'?'mid':season,budget,minBudget,cap:Math.floor(budget*100+1e-7),floor:Math.ceil(minBudget*100-1e-7),prefs:E.normalizePreferences(o.preferences),weights:E.tasteWeights(o.taste),locked:[...new Set((Array.isArray(o.locked)?o.locked:[]).map(x=>typeof x==='string'?x:x?.url).filter(Boolean))],previous:new Set((Array.isArray(o.previous)?o.previous:[]).map(x=>typeof x==='string'?x:key(x.items||[]))),seed:Number.isInteger(o.seed)?o.seed:71,maxMs:Math.max(100,Math.min(15000,Number(o.maxMs)||3500)),limit:Math.max(1,Math.min(5,Math.floor(Number(o.limit)||3))),requirePersonal:o.requirePersonal===true,classificationCache:o.classificationCache instanceof WeakMap?o.classificationCache:new WeakMap()};
}
function allowed(p,o){return p&&p.available!==false&&p.currency==='RUB'&&(p.price>0||p.price===0&&p.personal===true)&&(p.subtype!=='shorts'||o.effective==='summer')&&E.preferenceAllowed(p,o.prefs)&&E.seasonAllows(p,o.effective,o.prefs)&&(o.effective!=='summer'||p.category!=='layer'||p.standalone)}
function prepare(raw,o){const seen=new Set(),out=[];for(const p of (Array.isArray(raw)?raw:[]).slice(0,20000)){let x;if(p&&typeof p==='object'){if(!o.classificationCache.has(p))o.classificationCache.set(p,E.classify(p));x=o.classificationCache.get(p)}else x=E.classify(p);if(!allowed(x,o)||seen.has(x.url)||cents(x)>o.cap)continue;seen.add(x.url);out.push(x)}return E.prepareValue23(out)}
function requirements(items,o){
 const g=group(items),n=g.top.length+g.layer.filter(p=>p.standalone).length;
 if(o.effective==='summer')return n>=2&&g.bottom.length>=2&&(!o.prefs.includeShoes||g.shoe.length>=1)&&!g.outer.length;
 if(o.effective==='mid')return n>=2&&g.bottom.length>=1&&items.some(warm)&&(!o.prefs.includeShoes||g.shoe.length>=1);
 return g.bottom.length>=1&&(!o.prefs.includeShoes||g.shoe.length>=1)&&g.outer.length>=1&&items.some(warm)&&(g.top.length>=1||g.layer.some(p=>p.standalone&&warm(p)))
}
function patterns(o){
 const p=[];
 for(const base of [['top','bottom'],['layer','bottom'],['top','layer','bottom']]){
  if(o.effective==='summer'&&base.length===3)continue;
  for(const outer of o.effective==='summer'?[false]:o.effective==='winter'?[true]:[false,true])p.push([...base,...(outer?['outer']:[]),...(o.prefs.includeShoes?['shoe']:[])]);
 }return p
}
// Full enumeration, never the existing five-look sampler. Cache valid and invalid combinations during search.
function enumerate(items,o,cache){
 const g=group(items),mins=E.seasonalMinimums(g,o.effective,o.prefs),looks=[],usage=Object.fromEntries(items.map(p=>[p.url,0])),partners=new Map(items.map(p=>[p.url,new Set()])),pairs=new Set();
 const seen=new Set();
 function visit(arr){
  const k=key(arr);if(seen.has(k))return;seen.add(k);
  let look=cache?.get(k);
  if(look===undefined){
   const ev=E.evaluate(arr,'auto',o.effective,o.budget,o.prefs,o.weights);
   look=ev?E.outfitDetails(ev,mins,o.effective,o.budget,o.prefs.includeShoes):null;
   if(!look?.complete||o.effective==='winter'&&!arr.some(warm))look=null;
   if(cache&&cache.size<25000)cache.set(k,look)
  }
  if(!look)return;
  looks.push(look);
  const bottom=arr.find(p=>p.category==='bottom'),upper=arr.find(p=>p.category==='top')||arr.find(p=>p.category==='layer'),shoe=arr.find(p=>p.category==='shoe');
  if(bottom&&upper)pairs.add(JSON.stringify([upper.url,bottom.url]));
  for(const p of arr){usage[p.url]++;const relevant=p.category==='bottom'?[upper]:p.category==='shoe'?[bottom]:p.category==='outer'||p.category==='layer'?[bottom,upper]:[bottom];for(const q of relevant)if(q&&q.url!==p.url)partners.get(p.url).add(q.url)}
 }
 for(const pattern of patterns(o)){
  if(pattern.some(c=>!g[c].length))continue;
  function walk(i,arr){if(i===pattern.length){visit(arr);return}for(const p of g[pattern[i]])walk(i+1,[...arr,p])}
  walk(0,[])
 }
 looks.sort((a,b)=>(b.styleScore??b.score)+(b.shoeBonus||0)-(a.styleScore??a.score)-(a.shoeBonus||0)||key(a.items).localeCompare(key(b.items)));
 const counts=Object.values(usage),scores=looks.map(p=>p.styleScore??p.score).sort((a,b)=>a-b);
 return {looks,lookCount:looks.length,usageByUrl:usage,partnerCounts:Object.fromEntries([...partners].map(([u,v])=>[u,v.size])),coverage:items.length?counts.filter(n=>n>=2).length/items.length:0,minUsage:counts.length?Math.min(...counts):0,partnerCoverage:items.length?[...partners.values()].filter(s=>s.size>=2).length/items.length:0,basePairs:pairs.size,mean:scores.length?scores.reduce((a,b)=>a+b,0)/scores.length:0,lower:scores.length?scores[Math.floor((scores.length-1)*.25)]:0}
}
function enumerateCapsuleLooks(items,opts){const o=options(opts);const p=prepare(items,o);if(p.length!==items.length||p.length>20||new Set(p.map(modelColor)).size!==p.length||sum(p)>o.cap)return {looks:[],lookCount:0,usageByUrl:{},reason:'invalid_items'};return enumerate(p,o)}
// Similarity is deliberately soft: missing evidence never proves a distinct cut.
function outerKind(p){const n=(p.name||'')+' '+(p.subtype||'');return /пальто|coat/i.test(n)?'coat':/пуховик|puffer|down jacket/i.test(n)?'puffer':/бомбер|bomber/i.test(n)?'bomber':/парка|parka/i.test(n)?'parka':/тренч|trench/i.test(n)?'trench':/ветровк|windbreaker/i.test(n)?'windbreaker':/кожан|leather/i.test(n)?'leather':/джинсов|denim/i.test(n)?'denim':p.subtype}
function similarity(a,b){
 if(a.category!==b.category)return 0;
 const type=p=>p.category==='outer'?outerKind(p):p.subtype;
 if(type(a)!==type(b))return 0;
 const ac=known(a),bc=known(b),sameColor=ac.length&&bc.length&&ac.slice().sort().join('|')===bc.slice().sort().join('|');
 if(!sameColor)return 1.5;
 let n=14;
 const distinct=(k)=>a[k]&&b[k]&&a[k]!=='unknown'&&b[k]!=='unknown'&&a[k]!==b[k];
 if(distinct('fit_profile'))n-=5;
 if(distinct('leg_profile'))n-=6;
 if(distinct('hem_length'))n-=3;
 if(distinct('pattern')||distinct('print_scale'))n-=7;
 if(distinct('material_family'))n-=2;
 if(distinct('neckline')||distinct('sleeve_length'))n-=3;
 if(Boolean(a.designer_statement)!==Boolean(b.designer_statement))n-=4;
 return Math.max(0,n)
}
function capsuleDiversity(items){
 let penalty=0;for(let i=0;i<items.length;i++)for(let j=0;j<i;j++)penalty+=similarity(items[i],items[j]);
 return penalty
}
function inspect(items,o,cache,requested=o.count){
 const total=sum(items),unique=new Set(items.map(modelColor)),locked=o.locked.every(u=>items.some(p=>p.url===u)),palette=[...new Set(items.flatMap(known))].sort(),brands=[...new Set(items.map(E.productStore).filter(Boolean))];
 const stats=enumerate(items,o,cache),q=capsuleQuotas(items.length>=6?Math.min(20,items.length):6,o.season,o.prefs.includeShoes),g=group(items);
 const quotaPenalty=CATS.reduce((n,c)=>n+Math.abs(g[c].length-q[c]),0),similarityPenalty=capsuleDiversity(items),outerVariety=new Set(g.outer.map(outerKind)).size,outerGoal=o.effective==='summer'?0:items.length>=10?2:1,outerBonus=Math.min(outerGoal,g.outer.length)*5+Math.min(outerGoal,outerVariety)*4;
 const repeats=items.length-new Set(items.map(model)).size,accents=items.filter(p=>p.designer_statement||p.accent_level==='high'||p.print_scale==='bold').length;
 const preference=items.reduce((n,p)=>n+E.capsuleBase(p)+E.preferenceWeight(p,o.prefs)+E.tasteAdjustment(p,o.weights,o.prefs),0)/Math.max(1,items.length);
 // Count distinct pairings that occur in accepted complete looks, not permutations of shoes.
 const links=new Map(items.map(p=>[p.url,new Set()]));
 for(const look of stats.looks){
  const bottom=look.items.find(p=>p.category==='bottom');
  for(const p of look.items)if(p!==bottom)links.get(p.url).add(bottom.url)
 }
 const widths=items.filter(p=>p.category!=='bottom').map(p=>links.get(p.url).size);
 const reach=widths.reduce((n,v)=>n+v,0)/Math.max(1,widths.length*g.bottom.length);
 const statements=items.filter(p=>E.guide(p).loud).length;
 const valid=(!o.requirePersonal||items.some(p=>p.personal))&&statements<=1&&reach>=.65&&unique.size===items.length&&locked&&total>=o.floor&&total<=o.cap&&requirements(items,o)&&stats.minUsage>=2;
 const complete=valid&&items.length===requested;
 const focal=items.filter(p=>E.guide(p).accent).length;
 const focusBonus=['accent','bold'].includes(o.prefs.expression)&&focal===1?22:0;
 const score=focusBonus-Math.max(0,focal-1)*9+reach*45+Math.min(...widths,2)*6+stats.mean*.36+stats.lower*.24+Math.log1p(stats.lookCount)*9+Math.log1p(stats.basePairs)*8+stats.partnerCoverage*14+stats.coverage*20+brands.length+preference*1.4-quotaPenalty*2-Math.max(0,palette.length-5)*7-Math.max(0,accents-Math.ceil(items.length*.25))*6-repeats*5-similarityPenalty*1.35+outerBonus;
 return {...stats,reach,similarityPenalty,items,total:total/100,requestedCount:requested,actualCount:items.length,complete,valid,lookCountExact:true,palette,brands,locked:o.locked.slice(),score,status:complete?'ok':valid?'partial':'no_match',reason:complete?null:valid?'smaller_capsule':null,season:o.season,effectiveSeason:o.effective,includeShoes:o.prefs.includeShoes}
}
function empty(o,reason){return {status:'no_match',reason,requestedCount:o.count,actualCount:0,complete:false,items:[],total:0,looks:[],lookCount:0,lookCountExact:true,usageByUrl:{},palette:[],locked:o.locked.slice(),season:o.season,effectiveSeason:o.effective,includeShoes:o.prefs.includeShoes}}
function generateCapsules(raw,opts={}){
 const o=options(opts),started=Date.now(),all=prepare(raw,o),byUrl=new Map(all.map(p=>[p.url,p])),locks=o.locked.map(u=>byUrl.get(u));
 if(locks.some(p=>!p)||locks.length>o.count||new Set(locks.map(modelColor)).size!==locks.length||sum(locks)>o.cap){
  const lockedIssues=o.locked.filter(u=>!byUrl.has(u)).map(url=>{const rawItem=(Array.isArray(raw)?raw:[]).find(p=>p?.url===url),p=rawItem&&o.classificationCache.get(rawItem);return {url,name:p?.name||rawItem?.name||'',reason:!p?'classification':!E.seasonAllows(p,o.effective,o.prefs)||p.subtype==='shorts'&&o.effective!=='summer'?'season':!E.preferenceAllowed(p,o.prefs)?'preferences':cents(p)>o.cap?'budget':'unavailable'}});
  return {capsules:[],fallback:null,...empty(o,'locked_conflict'),diagnostics:{lockedIssues,eligible:all.length}}
 }
 if(o.requirePersonal&&!all.some(p=>p.personal))return {capsules:[],fallback:null,...empty(o,'no_personal_eligible'),diagnostics:{eligible:all.length}};
 const g=group(all),cache=new Map(),best=[],seen=new Set(),random=()=>((o.seed=Math.imul(o.seed,1664525)+1013904223|0)>>>0)/4294967296;
 // Build category pools with cheap, preferred, and per-brand representatives; no single large store monopolizes them.
 const wantAccent=['accent','bold'].includes(o.prefs.expression);
 const prefCache=new WeakMap(),storeCache=new WeakMap();
 const pref=p=>{if(!prefCache.has(p))prefCache.set(p,(wantAccent&&E.guide(p).accent?E.guide(p).loud?19:10:0)+E.capsuleBase(p)+E.preferenceWeight(p,o.prefs)+E.tasteAdjustment(p,o.weights,o.prefs));return prefCache.get(p)};
 const store=p=>{if(!storeCache.has(p))storeCache.set(p,E.productStore(p));return storeCache.get(p)};
 const pools={};
 for(const c of CATS){
  let rows=g[c].slice();
  // In a default modern capsule, narrow denim is a fallback, not a foundational choice.
  if(c==='bottom'&&o.prefs.fit!=='regular'&&!['classic','smart'].includes(o.prefs.direction)){
   const modern=rows.filter(p=>p.subtype!=='denim'||!E.facts26(p).narrow),modernUrls=new Set(modern.map(p=>p.url));
   if(new Set(modern.filter(p=>p.price<=o.budget/o.count*1.5).map(modelColor)).size>=Math.max(4,Math.ceil(o.count*.4)))rows=rows.filter(p=>modernUrls.has(p.url)||o.locked.includes(p.url));
  }
  const hosts=[...new Set(rows.map(store))],sorted=rows.slice().sort((a,b)=>cents(a)-cents(b)),fav=rows.slice().sort((a,b)=>pref(b)-pref(a)||cents(a)-cents(b)),selected=new Map();
  const add=arr=>{for(const p of arr)selected.set(p.url,p)};
  add(sorted.slice(0,24));add(fav.slice(0,24));
  for(const h of hosts){const part=rows.filter(p=>store(p)===h);add(part.slice().sort((a,b)=>cents(a)-cents(b)).slice(0,10));add(part.slice().sort((a,b)=>pref(b)-pref(a)).slice(0,8));}
  const strata=new Map();for(const p of rows){const k=[store(p),p.subtype,p.color_family,p.fit_profile].join('|');if(!strata.has(k)||cents(p)<cents(strata.get(k)))strata.set(k,p)}
  add([...strata.values()].sort((a,b)=>pref(b)-pref(a)||cents(a)-cents(b)).slice(0,48));add(locks.filter(p=>p.category===c));
  pools[c]=[...selected.values()];
 }
 const start=Date.now(),deadline=start+o.maxMs;
 const minima=o.effective==='summer'?{top:0,bottom:2,layer:0,outer:0,shoe:1}:o.effective==='winter'?{top:0,bottom:1,layer:1,outer:1,shoe:1}:{top:0,bottom:1,layer:0,outer:0,shoe:1};
 if(!o.prefs.includeShoes)minima.shoe=0;
 if(CATS.some(c=>g[c].length<minima[c])||!g.top.length&&!g.layer.length||o.effective!=='summer'&&!all.some(warm))return {capsules:[],fallback:null,...empty(o,'missing_category')};
 function quotaVariants(n){
  const target=capsuleQuotas(n,o.season,o.prefs.includeShoes),lockedGroups=group(locks),variants=[],capacity=Object.fromEntries(CATS.map(c=>[c,new Set(g[c].map(modelColor)).size]));
  // Enumerate feasible counts, then prioritize target shape. Only counts, not catalog combinations.
  function walk(i,left,q){if(i===CATS.length){if(left)return;const upp=q.top+q.layer;if(upp<2)return;const cost=CATS.reduce((v,c)=>v+Math.abs(q[c]-target[c]),0)-(o.effective!=='summer'&&n>=10&&q.outer>=2?2.5:0);variants.push({q:{...q},cost});return}
   const c=CATS[i],lo=Math.max(minima[c],lockedGroups[c].length),hi=Math.min(left,capacity[c]);for(let x=lo;x<=hi;x++){q[c]=x;walk(i+1,left-x,q)}}
  walk(0,n,{});return variants.sort((a,b)=>a.cost-b.cost||b.q.bottom-a.q.bottom||b.q.top-a.q.top).slice(0,16).map(x=>x.q)
 }
 function addCandidate(items,n){
  if(items.length!==n||sum(items)>o.cap||sum(items)<o.floor||!requirements(items,o))return null;
  const k=key(items);if(seen.has(k))return null;seen.add(k);
  const c=inspect(items,o,cache,o.count);if(!c.valid||o.previous.has(k))return c;
  best.push(c);best.sort((a,b)=>b.actualCount-a.actualCount||b.score-a.score);if(best.length>o.limit)best.pop();return c
 }
 const anchorAffinityCache=new WeakMap();
 function anchorAffinity(p){
  if(!locks.length)return 0;if(anchorAffinityCache.has(p))return anchorAffinityCache.get(p);
  const base=[...locks.filter(q=>q.category!==p.category),p],bottom=base.find(q=>q.category==='bottom'),upper=base.find(q=>q.category==='top'||q.category==='layer');
  let points=0;
  if(bottom&&upper&&new Set(base.map(q=>q.category)).size===base.length){
   // Actual compatibility is a ranking signal, not a hard rejection of incomplete sets.
   const match=E.evaluate(base,'auto',o.effective,o.budget,o.prefs,o.weights);
   points=match?12+Math.min(8,(match.styleScore??match.score??0)*.04):-10;
  }
  anchorAffinityCache.set(p,points);return points
 }
 function construct(n,quota,attempt){
  const items=locks.slice(),used=new Set(items.map(modelColor));
  if(o.requirePersonal&&!items.some(p=>p.personal)){
   const selectedGroups=group(items),ownedPool=all.filter(p=>p.personal&&!used.has(modelColor(p))&&quota[p.category]>selectedGroups[p.category].length&&sum(items)+cents(p)<=o.cap);
   if(!ownedPool.length)return null;
   const ranked=ownedPool.slice().sort((a,b)=>pref(b)-pref(a)||cents(a)-cents(b));
   const owned=ranked[attempt%ranked.length];items.push(owned);used.add(modelColor(owned));
  }
  const by=group(items),slots=CATS.flatMap(c=>Array(Math.max(0,quota[c]-by[c].length)).fill(c));
  // Required anchor categories first, rotate other slots to explore different starting outfits.
  const order=['bottom','top','layer','shoe','outer'];
  slots.sort((a,b)=>order.indexOf(a)-order.indexOf(b));
  if(attempt%3===1)slots.reverse();
  for(let i=0;i<slots.length;i++){
   const c=slots[i],remaining=slots.slice(i+1),choices=pools[c].filter(p=>!used.has(modelColor(p))&&(!E.guide(p).accent||!items.some(x=>E.guide(x).accent)||attempt%4===3));
   const cheapestRemaining=remaining.reduce((v,k)=>v+Math.min(...pools[k].filter(p=>!used.has(modelColor(p))).map(cents)),0);
   const affordable=choices.filter(p=>sum(items)+cents(p)+cheapestRemaining<=o.cap);
   if(!affordable.length)return null;
   const palette=new Set(items.flatMap(known)),hosts=new Set(items.map(E.productStore)),target=(o.floor+o.cap)/2/Math.max(1,n);
   const ranked=affordable.map(p=>{
    const same=items.filter(x=>x.category===c),other=items.filter(x=>x.category!==c);
    // Pair proxies are soft only. Actual full combinations are checked later.
    const compatible=other.filter(x=>new Set([...known(x),...known(p)]).size<=3).length;
    const novelty=5-same.reduce((n,x)=>n+similarity(x,p)*1.4,0);
    const priceTerm=attempt%4===0?-cents(p)/Math.max(1,o.cap)*40:attempt%4===1?-Math.abs(cents(p)-target)/Math.max(1,o.cap)*25:0;
    return {p,v:pref(p)*.85+anchorAffinity(p)+compatible*.8+novelty+(hosts.has(E.productStore(p))?0:2)+(known(p).every(x=>palette.has(x))?3:0)+(o.effective==='winter'&&c==='shoe'&&p.subtype==='boot'?5:0)+(c==='layer'&&warm(p)?4:0)+priceTerm+random()*(attempt%4===0?5:12)}
   }).sort((a,b)=>b.v-a.v);
   const pick=ranked[Math.floor(random()*Math.min(attempt%4===0?2:6,ranked.length))].p;items.push(pick);used.add(modelColor(pick))
  }return items
 }
 function improve(items,n){
  let current=inspect(items,o,cache),attempts=0;const improveDeadline=Math.min(deadline,Date.now()+Math.max(60,o.maxMs*.12));
  while(Date.now()<improveDeadline&&attempts++<8){
   const bad=current.items.filter(p=>!o.locked.includes(p.url)).sort((a,b)=>(current.usageByUrl[a.url]||0)-(current.usageByUrl[b.url]||0));
   if(!bad.length)break;
   const old=bad[(attempts-1)%Math.min(3,bad.length)],rest=current.items.filter(p=>p.url!==old.url),keys=new Set(rest.map(modelColor));
   const candidates=pools[old.category].filter(p=>p.url!==old.url&&!keys.has(modelColor(p))&&sum(rest)+cents(p)<=o.cap);
   let next=current;
   for(let j=0;j<Math.min(5,candidates.length)&&Date.now()<improveDeadline;j++){
    const p=candidates[Math.floor(random()*candidates.length)],v=inspect([...rest,p],o,cache);
    if(v.coverage>next.coverage||v.coverage===next.coverage&&(v.valid&&!next.valid||v.valid===next.valid&&v.score>next.score))next=v
   }
   if(next!==current){current=next;addCandidate(current.items,n)}
  }
 }
 // Reserve some time for smaller valid alternatives, but never silently apply them.
 const fullDeadline=start+o.maxMs*.78;
 for(let n=o.count;n>=Math.max(6,locks.length);n--){
  if(Date.now()>=deadline)break;
  const variants=quotaVariants(n);if(!variants.length)continue;
  const until=n===o.count?fullDeadline:deadline;
  for(let attempt=0;attempt<(n===o.count?96:32)&&Date.now()<until;attempt++){
   const q=variants[attempt%Math.min(variants.length,attempt<24?4:16)],items=construct(n,q,attempt);
   if(!items)continue;
   const c=addCandidate(items,n);
   if(c&&c.lookCount>0&&attempt%5===0&&Date.now()<until)improve(items,n);
   if(best.some(x=>x.actualCount===n)&&attempt>=23)break
  }
  if(best.some(x=>x.actualCount===n))break;
 }
 const full=best.filter(x=>x.complete),fallback=best.find(x=>!x.complete)||null;
 if(full.length)return {...full[0],capsules:full,fallback:null,diagnostics:{elapsedMs:Date.now()-started,searchMs:Date.now()-start,examined:seen.size,eligible:all.length}};
 return {...empty(o,fallback?'smaller_capsule':'no_compatible_capsule'),capsules:[],fallback,diagnostics:{elapsedMs:Date.now()-started,searchMs:Date.now()-start,examined:seen.size,eligible:all.length}}
}
function capsuleReplacements(raw,capsule,itemUrl,opts={}){
 const o=options({...opts,count:capsule?.items?.length,locked:opts.locked??capsule?.locked??[]}),old=capsule?.items?.find(p=>p.url===itemUrl);
 if(!old||o.locked.includes(itemUrl))return [];
 const all=prepare(raw,o),byUrl=new Map(all.map(p=>[p.url,p])),rest=capsule.items.filter(p=>p.url!==itemUrl).map(p=>byUrl.get(p.url)).filter(Boolean);
 if(rest.length!==o.count-1)return [];
 const keys=new Set(rest.map(modelColor)),urls=new Set(rest.map(p=>p.url)),cache=new Map(),out=[],deadline=Date.now()+o.maxMs;
 const groupKey=p=>['top','layer'].includes(p.category)?'upper':p.category;
 const choices=all.filter(p=>p.url!==itemUrl&&!urls.has(p.url)&&groupKey(p)===groupKey(old)&&!keys.has(modelColor(p))&&sum(rest)+cents(p)>=o.floor&&sum(rest)+cents(p)<=o.cap).sort((a,b)=>E.preferenceWeight(b,o.prefs)-E.preferenceWeight(a,o.prefs)||cents(a)-cents(b));
 for(const p of choices){if(Date.now()>=deadline)break;const c=inspect([...rest,p],o,cache);if(c.complete)out.push({product:p,capsule:c,priceDelta:c.total-capsule.total,lookDelta:c.lookCount-capsule.lookCount})}
 return out.sort((a,b)=>b.capsule.score-a.capsule.score).slice(0,30)
}
function rebuildCapsule(raw,capsule,opts={}){
 const locks=opts.locked??capsule?.locked??[];if(!capsule?.items?.length||locks.length>=capsule.items.length)return {capsules:[],fallback:null,status:'no_match',reason:'all_locked'};
 return generateCapsules(raw,{...opts,count:capsule.items.length,locked:locks,previous:[...(opts.previous||[]),capsule]})
}
return {capsuleQuotas,enumerateCapsuleLooks,generateCapsules,capsuleReplacements,rebuildCapsule,capsuleDiversity};
});

