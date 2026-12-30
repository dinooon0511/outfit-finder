/* Capsule engine v3: balanced foundational wardrobe planning and exact outfit enumeration. */
(function(root,factory){
 if(typeof module!=='undefined'&&module.exports)module.exports=factory(require('./engine.js'));
 else root.CapsuleEngine=factory({facts26,insulatingLayer27,guide,passport29,capsuleBase,classify,evaluate,seasonAllows,outfitDetails,seasonalMinimums,preferenceAllowed,preferenceWeight,normalizePreferences,tasteWeights,tasteAdjustment,productStore,outfitKey,generate,prepareValue23});
})(typeof globalThis!=='undefined'?globalThis:this,function(E){
'use strict';
const CATS=['top','bottom','layer','outer','shoe'],SIZES=[6,8,10,12,15,20];
// First layers, bottoms, midlayers, coats, shoes. Targets are interpolated
// between sizes; a missing shoe slot must never create another pair of trousers.
const QUOTAS={
 summer:[[3,2,0,0,1],[5,2,0,0,1],[5,3,0,0,2],[7,3,0,0,2],[8,4,1,0,2],[11,5,1,0,3]],
 mid:[[2,1,1,1,1],[2,2,2,1,1],[3,3,2,1,1],[3,3,3,2,1],[4,4,3,2,2],[6,5,5,2,2]],
 winter:[[1,1,2,1,1],[2,2,2,1,1],[2,2,3,2,1],[3,3,3,2,1],[4,3,4,2,2],[5,5,5,2,3]]
};
const cents=p=>Math.round(Number(p.price)*100),sum=items=>items.reduce((n,p)=>n+cents(p),0),key=items=>E.outfitKey(items);
const modelCache=new WeakMap(),modelColorCache=new WeakMap();
const model=p=>{if(!modelCache.has(p))modelCache.set(p,[E.productStore(p),p.category,String(p.modelId||p.model_id||p.name||'').toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9]+/giu,' ').trim()].join('|'));return modelCache.get(p)};
const modelColor=p=>{if(!modelColorCache.has(p))modelColorCache.set(p,model(p)+'|'+(p.colors?.length?p.colors.slice().sort().join(','):p.color_family));return modelColorCache.get(p)};
const colors=p=>p.colors?.length?p.colors:[p.color_family],known=p=>colors(p).filter(c=>c&&c!=='unknown');
const warm=E.insulatingLayer27;
const group=items=>Object.fromEntries(CATS.map(c=>[c,items.filter(p=>p.category===c)]));
function capsuleQuotas(count,season='any',includeShoes=true){
 if(!Number.isInteger(count)||count<6||count>20)throw Error('Размер капсулы: от 6 до 20 вещей');
 const rows=QUOTAS[season==='any'?'mid':season];if(!rows)throw Error('Некорректный сезон');
 const hi=SIZES.findIndex(x=>x>=count),lo=SIZES[hi]===count?hi:hi-1;
 const raw=rows[lo].map((x,i)=>lo===hi?x:x+(rows[hi][i]-x)*(count-SIZES[lo])/(SIZES[hi]-SIZES[lo]));
 const q=raw.map(Math.floor),order=[1,0,2,4,3].sort((a,b)=>(raw[b]-q[b])-(raw[a]-q[a]));
 for(const i of order.slice(0,count-q.reduce((a,b)=>a+b,0)))q[i]++;
 if(!includeShoes){const slots=q[4];q[4]=0;const order=season==='summer'?[0,0,0]:[0,2,0];for(let i=0;i<slots;i++)q[order[i%order.length]]++;}
 return Object.fromEntries(CATS.map((c,i)=>[c,q[i]]))
}
function options(o={}){
 const count=o.count??12,season=o.season??'any',budget=Number(o.budget),minBudget=Number(o.minBudget??0);
 capsuleQuotas(count,season);
 if(!Number.isFinite(budget)||budget<=0||!Number.isFinite(minBudget)||minBudget<0||minBudget>budget)throw Error('Некорректный диапазон бюджета');
 return {count,season,effective:season==='any'?'mid':season,budget,minBudget,cap:Math.floor(budget*100+1e-7),floor:Math.ceil(minBudget*100-1e-7),prefs:E.normalizePreferences(o.preferences),weights:E.tasteWeights(o.taste),locked:[...new Set((Array.isArray(o.locked)?o.locked:[]).map(x=>typeof x==='string'?x:x?.url).filter(Boolean))],previous:new Set((Array.isArray(o.previous)?o.previous:[]).map(x=>typeof x==='string'?x:key(x.items||[]))),seed:Number.isInteger(o.seed)?o.seed:71,maxMs:Math.max(100,Math.min(15000,Number(o.maxMs)||3500)),limit:Math.max(1,Math.min(5,Math.floor(Number(o.limit)||3))),requirePersonal:o.requirePersonal===true,classificationCache:o.classificationCache instanceof WeakMap?o.classificationCache:new WeakMap()};
}
function coldFootwearConflict(p,o){
 if(o.effective!=='winter'||p.category!=='shoe'||E.facts26(p).warm)return false;
 // Explicitly summer/airy footwear in frost is unsuitable; a generic shoe with
 // no material information is uncertain, not proven unsuitable.
 const g=E.guide(p);
 return p.subtype==='sneaker'&&(/хлопков|из хлопка|cotton|текстильн[а-я]* (?:кед|кроссов)|(?:кеды|кроссовки).*?(?:сетчат|из сетки|из текстиля|текстильные|mesh|canvas)|mesh upper|canvas sneakers|летние кроссовки/.test(g.t)||p.material_family==='linen');
}
function allowed(p,o){return p&&p.available!==false&&p.currency==='RUB'&&(p.price>0||p.price===0&&p.personal===true)&&(p.subtype!=='shorts'||o.effective==='summer')&&E.preferenceAllowed(p,o.prefs)&&E.seasonAllows(p,o.effective,o.prefs)&&!coldFootwearConflict(p,o)&&(o.effective!=='summer'||p.category!=='layer'||p.standalone)}
function prepare(raw,o){const seen=new Set(),out=[];for(const p of (Array.isArray(raw)?raw:[]).slice(0,20000)){let x;if(p&&typeof p==='object'){if(!o.classificationCache.has(p))o.classificationCache.set(p,E.classify(p));x=o.classificationCache.get(p)}else x=E.classify(p);if(!allowed(x,o)||seen.has(x.url)||cents(x)>o.cap)continue;seen.add(x.url);out.push(x)}return E.prepareValue23(out)}
function requirements(items,o){
 const g=group(items),n=g.top.length+g.layer.filter(p=>p.standalone).length;
 if(o.effective==='summer')return n>=2&&g.bottom.length>=2&&(!o.prefs.includeShoes||g.shoe.length>=1)&&!g.outer.length;
 if(o.effective==='mid')return n>=2&&g.bottom.length>=1&&(items.some(warm)||o.prefs.temperature!=null&&o.prefs.temperature>=10&&g.outer.length>=1)&&(!o.prefs.includeShoes||g.shoe.length>=1);
 return g.bottom.length>=1&&(!o.prefs.includeShoes||g.shoe.length>=1)&&g.outer.length>=1&&items.some(warm)&&(g.top.length>=1||g.layer.some(p=>p.standalone&&warm(p)))
}
function patterns(o){
 const p=[];
 for(const base of [['top','bottom'],['layer','bottom'],['top','layer','bottom']]){
  if(o.effective==='summer'&&base.length===3)continue;
  for(const outer of o.effective==='summer'?[false]:o.effective==='winter'?[true]:[false,true])p.push([...base,...(outer?['outer']:[]),...(o.prefs.includeShoes?['shoe']:[])]);
 }return p
}
// A capsule is a wardrobe, not a bag of individually good outfits. Evidence is cached
// by garment; catalogue uncertainty is a ranking signal, never proof of a conflict.
const BASE_COLORS=new Set(['black','white','gray','navy','beige','brown','olive']);
const clamp=(v,lo=0,hi=100)=>Math.max(lo,Math.min(hi,v));
const average=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:0;
const quartile=values=>values.length?values.slice().sort((a,b)=>a-b)[Math.floor((values.length-1)*.25)]:0;
const evidence=v=>v!=null&&v!==''&&v!=='unknown';
const traitCache=new WeakMap();
function outerKind(p){const n=E.guide(p).t;return /дубленк|shearling|sheepskin/.test(n)?'shearling':/пальто|coat/.test(n)?'coat':/пуховик|puffer|down jacket/.test(n)?'puffer':/бомбер|bomber/.test(n)?'bomber':/парка|parka/.test(n)?'parka':/тренч|trench/.test(n)?'trench':/ветровк|windbreaker/.test(n)?'windbreaker':/кожан|leather/.test(n)?'leather':/джинсов|denim/.test(n)?'denim':p.subtype}
function role(p){
 const g=E.guide(p),s=p.subtype;
 if(p.category==='outer')return outerKind(p);
 if(p.category==='shoe')return /челси|chelsea/.test(g.t)?'chelsea':/лофер|loafer|мокасин/.test(g.t)?'loafer':/дерби|derby|оксфорд|oxford/.test(g.t)?'lace-up':s;
 if(p.category==='bottom')return s==='tailored'||g.tailoring&&/стрелк|костюмн|защип|tailored/.test(g.t)?'tailored':/чинос|chino/.test(g.t)?'chino':s;
 if(p.category==='layer'&&['sweater','jumper'].includes(s))return 'pullover';
 return s;
}
function traits(p){
 if(traitCache.has(p))return traitCache.get(p);
 const g=E.guide(p),f=E.facts26(p),pass=E.passport29(p),cs=[...new Set(known(p))].sort();
 const muted=c=>BASE_COLORS.has(c)||c==='blue'&&(p.subtype==='denim'||/деним|джинс|denim|голуб|приглуш|muted|dusty/.test(g.t))||c==='red'&&/бордо|бордов|винн|burgundy|wine|oxblood/.test(g.t);
 const shape=p.category==='bottom'?f.wide?'wide':f.narrow?'narrow':f.straight?'straight':pass.width:pass.fit;
 const pattern=[p.pattern,pass.pattern].find(x=>evidence(x)&&x!=='solid')||'solid';
 const r=role(p),family=cs.length?cs.join('+'):'unknown';
 const strong=g.loud||f.accent,accent=strong||cs.some(c=>!muted(c))||p.accent_level==='medium';
 // Same visual role/color/shape is one foundation even if the shop, SKU or brand changes.
 const signature=[p.category,r,family,shape||'unknown',pass.collar||'unknown',pass.sleeves||'unknown',p.category==='shoe'?pass.shoeMass:pass.length,pattern].join('|');
 const result={g,f,pass,cs,shape,pattern,r,family,strong,accent,quiet:!accent&&cs.length>0,signature,formality:Number.isFinite(p.formality)?p.formality:2};
 traitCache.set(p,result);return result
}
// Apply only to automatic additions. Reopening a saved capsule and honoring
// a user's own explicit locks must work even when their style differs.
const basicCache=new WeakMap();
function basicGrade(p){
 if(basicCache.has(p))return basicCache.get(p);
 const t=traits(p),name=String(p.name||'').toLowerCase().replace(/ё/g,'е');
 const decor=/с узором|орнамент|из коллекции .+×|принт|рисунк|надпис|график|аппликац|вышивк|джоггер|спортивн[а-я]* (?:штан|брюк)|брюки.{0,14}карго|багги|бархат|велюр|пайетк|рван[а-я]*|заклепк|страз|нашивк|потертост|контрастн|камуфляж|градиент|тай[- ]?дай|варен|молниями по бокам|боковыми панелями|декоративн|с кантом|крупн[а-я]* шнуровк|логотип|в клетку|в полоску|\b(graphic|print|printed|logo|ripped|distressed|camo|patchwork|tie[d -]?dye)\b/.test(name);
 const neutral=t.cs.every(c=>BASE_COLORS.has(c)||c==='blue'&&(p.subtype==='denim'||/джинс|деним|denim|голуб|light blue/.test(t.g.t)));
 const statementBottom=p.category==='bottom'&&/кожан|экокож|искусственной кожи|лакирован/.test(name);
 const grade=statementBottom||decor||t.g.loud||!neutral||t.cs.length>2||['print','check','stripe','graphic','floral','camo','animal'].includes(t.pattern)?-1:
   !t.cs.length?0:t.strong||t.accent||t.cs.length>1?1:2;
 basicCache.set(p,grade);return grade
}
function capsuleBasic(p,season){return basicGrade(p)>=0&&!coldFootwearConflict(p,{effective:season})}
function basePreference(p,season){
 const name=String(p.name||'').toLowerCase();
 const special=/дутые|флисовые брюки|треккинг|утяжк|толстовк|майка|худи|искусственной кожи/.test(name);
 const staple=/прямо[йг]|прямые|чинос|хлопков|шерстян|кардиган|джемпер|свитер|лонгслив|рубашк|челси/.test(name);
 const winterShoe=season==='winter'&&p.category==='shoe'?(E.facts26(p).warm?20:/ботин|челси|сапог|boots/.test(name)?10:-5):0;
 return winterShoe+[-25,-12,0,10][basicGrade(p)+1]+(special?-9:staple?4:0)
}
function distributionCost(q,target){
 return Math.abs(q.bottom-target.bottom)*5+Math.abs(q.layer-target.layer)*4+
  Math.abs(q.outer-target.outer)*3+Math.abs(q.shoe-target.shoe)*2+Math.abs(q.top-target.top)
}
function balanced(q,n,o){
 const summer=o.effective==='summer',mild=o.effective==='mid'&&o.prefs.temperature!=null&&o.prefs.temperature>=10;
 const maxBottom=summer?Math.max(Math.ceil(n/4),Math.min(4,Math.floor(n/3))):Math.ceil(n/4);
 if(q.bottom>maxBottom||q.bottom<(n>=10?2:1)||q.shoe>(summer?Math.ceil(n/5):Math.ceil(n/6))||q.outer>Math.ceil(n/6))return false;
 if(q.top+q.layer<Math.floor(n*.45)||q.top+q.layer<q.bottom+(n>=8?1:0))return false;
 if(summer)return q.layer<=Math.ceil(n/8)&&q.top>=q.bottom;
 if(n>=10&&(q.top<2||q.layer<(mild?1:2)))return false;
 if(n>=10&&!mild&&!q.outer)return false;
 if(n>=12&&!mild&&q.layer<3)return false;
 return n<10||q.layer<=Math.ceil(n/3)
}
function similarity(a,b){
 if(a.category!==b.category)return 0;
 const x=traits(a),y=traits(b);if(x.r!==y.r)return 0;
 const sameColor=x.cs.length&&y.cs.length&&x.family===y.family;
 let n=sameColor?15:4;
 const distinct=(u,v)=>evidence(u)&&evidence(v)&&u!==v;
 if(distinct(x.shape,y.shape))n-=sameColor?7:2;
 if(distinct(x.pass.length,y.pass.length))n-=3;
 if(distinct(x.pattern,y.pattern))n-=7;
 if(distinct(a.material_family,b.material_family))n-=2;
 if(distinct(x.pass.collar,y.pass.collar)||distinct(x.pass.sleeves,y.pass.sleeves))n-=4;
 if(distinct(x.pass.shoeMass,y.pass.shoeMass))n-=5;
 if(x.strong!==y.strong)n-=5;
 return Math.max(0,n)
}
function capsuleDiversity(items){
 let penalty=0;for(let i=0;i<items.length;i++)for(let j=0;j<i;j++)penalty+=similarity(items[i],items[j]);
 return penalty
}
const baseSignature=p=>traits(p).signature;
// Complete-link grouping: unknown fit is not evidence that a garment is a new shape.
// A missing attribute also cannot bridge two positively different silhouettes.
function functionalKeys(items){
 const clusters=[],keys=new Map();
 const richness=p=>[traits(p).shape,traits(p).pass.collar,traits(p).pass.sleeves,traits(p).pass.length,p.material_family].filter(evidence).length;
 const ordered=items.slice().sort((a,b)=>richness(b)-richness(a)||a.url.localeCompare(b.url));
 for(const p of ordered){
  let cluster=clusters.find(c=>c.items.every(q=>baseSignature(q)===baseSignature(p)||similarity(p,q)>=13));
  if(!cluster){cluster={key:baseSignature(p),items:[]};clusters.push(cluster)}
  cluster.items.push(p);keys.set(p.url,cluster.key)
 }
 return keys
}
// The garment that is actually visible matters. Under a closed sweater, swapping a tee
// does not create another base wardrobe combination. An open layer shows its base.
function visibleCore(items,semantic=baseSignature){
 const b=items.find(p=>p.category==='bottom'),l=items.find(p=>p.category==='layer'),t=items.find(p=>p.category==='top');
 const open=l&&(/cardigan|overshirt|blazer/.test(l.subtype)||l.closure==='zip'&&l.subtype==='hoodie'&&!/половин|до груди|half.zip|quarter.zip|1\/4/.test(traits(l).g.t));
 return [b,l||t,...(open&&t?[t]:[])].filter(Boolean).map(semantic).join('~')
}
function credibleQuality(look){return Number.isFinite(look.editorialQuality)?look.editorialQuality:clamp((look.styleScore??look.score??0)/2)}
// Exact enumeration; count actual combinations separately from editorially distinct bases.
// Quality floor only discards clearly weak, evidenced combinations, not missing attributes.
function enumerate(items,o,cache){
 const g=group(items),mins=E.seasonalMinimums(g,o.effective,o.prefs),looks=[],usage=Object.fromEntries(items.map(p=>[p.url,0])),partners=new Map(items.map(p=>[p.url,new Set()])),independent=new Map(items.map(p=>[p.url,new Set()])),pairs=new Set(),cores=new Map(),bestByItem=new Map();
 const semanticKeys=functionalKeys(items),semantic=p=>semanticKeys.get(p.url)||baseSignature(p);
 const seen=new Set(),allBottoms=new Set(g.bottom.map(semantic)),allUppers=new Set([...g.top,...g.layer].map(semantic));
 let weak=0;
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
  const quality=credibleQuality(look);
  // Don't present severely unbalanced outfits as real variety. The threshold requires
  // both a low editorial score and multiple evidenced issues; limited evidence is not a ban.
  if(quality<52&&(look.styleSeverity??0)>=7&&look.editorialConfidence!=='limited'){weak++;return}
  looks.push(look);
  const bottom=arr.find(p=>p.category==='bottom'),upper=arr.find(p=>p.category==='top')||arr.find(p=>p.category==='layer'),visible=arr.find(p=>p.category==='layer')||upper;
  const core=visibleCore(arr,semantic);cores.set(core,Math.max(cores.get(core)||0,quality));
  if(bottom&&upper)pairs.add(JSON.stringify([upper.url,bottom.url]));
  for(const p of arr){
   usage[p.url]++;bestByItem.set(p.url,Math.max(bestByItem.get(p.url)||0,quality));
   const relevant=p.category==='bottom'?[upper]:p.category==='shoe'?[bottom]:p.category==='outer'||p.category==='layer'?[bottom,upper]:[bottom];
   for(const q of relevant)if(q&&q.url!==p.url)partners.get(p.url).add(q.url);
   const other=p.category==='bottom'?visible:bottom;
   if(other)independent.get(p.url).add(semantic(other));
  }
 }
 for(const pattern of patterns(o)){
  if(pattern.some(c=>!g[c].length))continue;
  function walk(i,arr){if(i===pattern.length){visit(arr);return}for(const p of g[pattern[i]])walk(i+1,[...arr,p])}
  walk(0,[])
 }
 // Present different bases first, then alternate shoes/outer layers; every look remains available.
 looks.sort((a,b)=>(b.styleScore??b.score)+(b.shoeBonus||0)-(a.styleScore??a.score)-(a.shoeBonus||0)||key(a.items).localeCompare(key(b.items)));
 const first=[],rest=[],presented=new Set();
 for(const l of looks){const c=visibleCore(l.items,semantic);if(presented.has(c))rest.push(l);else{presented.add(c);first.push(l)}}
 const counts=Object.values(usage),scores=looks.map(p=>p.styleScore??p.score),quality=looks.map(credibleQuality);
 const independentUsage=Object.fromEntries([...independent].map(([u,v])=>[u,v.size]));
 const versatility=average(items.map(p=>Math.min(1,independentUsage[p.url]/Math.max(1,Math.min(2,p.category==='bottom'?g.top.length+g.layer.length:g.bottom.length)))));
 return {looks:first.concat(rest),lookCount:looks.length,usageByUrl:usage,partnerCounts:Object.fromEntries([...partners].map(([u,v])=>[u,v.size])),independentUsage,distinctBaseCount:cores.size,distinctUpperCount:allUppers.size,distinctBottomCount:allBottoms.size,qualityMean:average([...cores.values()]),qualityLower:quartile(quality),weakLookCount:weak,weakestItemQuality:items.length?Math.min(...items.map(p=>bestByItem.get(p.url)||0)):0,versatility,coverage:items.length?counts.filter(n=>n>=2).length/items.length:0,minUsage:counts.length?Math.min(...counts):0,partnerCoverage:items.length?[...partners.values()].filter(s=>s.size>=2).length/items.length:0,basePairs:pairs.size,mean:average(scores),lower:quartile(scores)}
}
function enumerateCapsuleLooks(items,opts){const o=options(opts);const p=prepare(items,o);if(p.length!==items.length||p.length>20||new Set(p.map(modelColor)).size!==p.length||sum(p)>o.cap)return {looks:[],lookCount:0,usageByUrl:{},reason:'invalid_items'};return enumerate(p,o)}
function palettePlan(items,o,attempt=0){
 const knownItems=items.filter(p=>traits(p).cs.length),lockedColors=[...new Set(items.flatMap(known))];
 const plans=[['black','white','gray','navy','blue'],['beige','brown','olive','white','black'],['navy','white','beige','gray','blue'],['black','gray','white','brown','beige']];
 // Existing pieces and explicitly preferred colors define the palette before arbitrary defaults.
 const seeds=new Set([...lockedColors,...o.prefs.preferred]),ranked=plans.map((p,i)=>({p,v:p.filter(c=>seeds.has(c)).length*5+(i===attempt%plans.length?1:0)})).sort((a,b)=>b.v-a.v);
 return new Set([...ranked[0].p,...seeds])
}
function paletteAffinity(p,items,plan){
 const same=items.filter(q=>q.color_family===p.color_family);
 const repeated=same.filter(q=>q.category===p.category).length;
 const saturation=repeated*9+Math.max(0,same.length-2)*2;
 const t=traits(p);if(!t.cs.length)return -8;
 if(!items.length)return (t.cs.every(c=>plan.has(c))?5:0)+(t.quiet?4:0);
 const colors=new Set(items.flatMap(known)),newColors=t.cs.filter(c=>!colors.has(c));
 const strong=items.filter(x=>traits(x).strong).length,accents=items.filter(x=>traits(x).accent).length;
 return (t.cs.every(c=>plan.has(c))?5:-3)+(newColors.length===0?5:colors.size<3?4:-2*newColors.length)-saturation
  -(t.strong&&strong?8:0)-(t.accent&&accents>=Math.max(1,Math.floor(items.length*.22))?5:0)
}
function styleAffinity(p,items){
 const t=traits(p),other=items.filter(x=>x.category!==p.category);
 if(!other.length)return 0;
 return average(other.map(q=>{
  const u=traits(q),common=t.pass.styles?.some(k=>k!=='casual'&&u.pass.styles?.includes(k));
  let v=common?3:0;v-=Math.max(0,Math.abs(t.formality-u.formality)-1)*3;
  const b=p.category==='bottom'?t:q.category==='bottom'?u:null,upper=p.category==='bottom'?u:t;
  if(b&&b.f.narrow&&upper.g.relaxed)v-=5;
  if(b&&b.f.wide&&upper.pass.length==='cropped')v+=4;
  if(t.strong&&u.strong)v-=6;
  return v
 }))
}
function roleNovelty(p,items){
 const same=items.filter(q=>q.category===p.category);
 if(!same.length)return 7;
 const r=traits(p).r;
 return (same.every(q=>traits(q).r!==r)?12:0)-same.reduce((n,q)=>n+similarity(p,q),0)*1.25
}
function editorialCapsule(items,o,stats){
 const g=group(items),q=capsuleQuotas(Math.max(6,Math.min(20,items.length)),o.season,o.prefs.includeShoes);
 const quotaPenalty=CATS.reduce((n,c)=>n+Math.abs(g[c].length-q[c]),0),similarityPenalty=capsuleDiversity(items);
 const palette=[...new Set(items.flatMap(known))],ts=items.map(traits),neutralShare=average(ts.map(t=>t.quiet?1:0)),strong=ts.filter(t=>t.strong).length,accent=ts.filter(t=>t.accent).length,unknown=ts.filter(t=>!t.cs.length).length;
 const expressive=['accent','bold'].includes(o.prefs.expression);
 const plan=palettePlan(items.filter(p=>o.locked.includes(p.url)),o);
 const repeated=average(ts.map(t=>t.cs.length&&t.cs.every(c=>plan.has(c)||items.filter(p=>known(p).includes(c)).length>=2)?1:0));
 const paletteScore=clamp(100-12*Math.max(0,palette.length-5)-12*Math.max(0,accent-Math.ceil(items.length*(expressive?.30:.20)))-10*Math.max(0,strong-(expressive?2:1))-8*unknown-12*(1-repeated));
 const uniqueRoles=Object.fromEntries(CATS.map(c=>[c,new Set(g[c].map(p=>traits(p).r)).size]));
 const roleRange=average(CATS.filter(c=>g[c].length>=2).map(c=>Math.min(1,uniqueRoles[c]/Math.min(2,g[c].length))))||1;
 const visibleUpperCount=stats.distinctUpperCount,bottomCount=stats.distinctBottomCount;
 const expected=Math.max(2,Math.min(visibleUpperCount*bottomCount,items.length*1.6));
 const variety=clamp(45*roleRange+55*Math.min(1,stats.distinctBaseCount/expected)-Math.min(50,similarityPenalty*1.4));
 const balance=clamp(100-quotaPenalty*7-(o.effective!=='winter'&&g.bottom.length<2?15:0));
 const outfitQuality=clamp(stats.qualityMean*.5+stats.qualityLower*.35+stats.weakestItemQuality*.15);
 const utility=clamp(50*stats.versatility+50*stats.reach);
 const purchased=items.filter(p=>!p.personal&&p.price>0),purchasedCost=sum(purchased),hiddenCost=sum(purchased.filter(p=>p.category==='top'&&g.layer.length&&!traits(p).accent));
 // Spend where it is visible and durable; never invent quality from a store or luxury price.
 const valuePenalty=o.effective==='winter'&&purchasedCost?Math.max(0,hiddenCost/purchasedCost-.27)*50:0;
 const sporty=ts.filter(t=>t.f.training||t.f.sport||t.g.sports&&t.r==='jogger').length;
 const dressy=ts.filter(t=>t.f.formal||t.g.dress).length;
 const styleSplit=(!['street','utility'].includes(o.prefs.direction)&&sporty&&dressy)?Math.min(sporty,dressy)*5:0;
 const cohesion=average(items.map(p=>styleAffinity(p,items)))-styleSplit;
 const quality=clamp(outfitQuality*.38+utility*.25+variety*.18+paletteScore*.12+balance*.07);
 const focus=expressive&&strong===1?4:0;
 return {quality:Math.round(quality*10)/10,dimensions:{outfitQuality:Math.round(outfitQuality),versatility:Math.round(utility),variety:Math.round(variety),palette:Math.round(paletteScore),balance:Math.round(balance)},similarityPenalty,quotaPenalty,neutralShare,strong,accent,valuePenalty,cohesion,focus,uniqueRoles}
}
function inspect(items,o,cache,requested=o.count){
 const total=sum(items),unique=new Set(items.map(modelColor)),locked=o.locked.every(u=>items.some(p=>p.url===u)),palette=[...new Set(items.flatMap(known))].sort(),brands=[...new Set(items.map(E.productStore).filter(Boolean))];
 const stats=enumerate(items,o,cache),g=group(items);
 // Cross-compatibility represents actual complete outfits, never colour guesses.
 const links=new Map(items.map(p=>[p.url,new Set()]));
 for(const look of stats.looks){const bottom=look.items.find(p=>p.category==='bottom');for(const p of look.items)if(p!==bottom)links.get(p.url).add(bottom.url)}
 const widths=items.filter(p=>p.category!=='bottom').map(p=>links.get(p.url).size);
 stats.reach=widths.reduce((n,v)=>n+v,0)/Math.max(1,widths.length*g.bottom.length);
 const review=editorialCapsule(items,o,stats);
 const preference=average(items.map(p=>E.capsuleBase(p)+E.preferenceWeight(p,o.prefs)+E.tasteAdjustment(p,o.weights,o.prefs)));
 const repeats=items.length-new Set(items.map(model)).size;
 const valid=(!o.requirePersonal||items.some(p=>p.personal))&&stats.reach>=.65&&unique.size===items.length&&locked&&total>=o.floor&&total<=o.cap&&requirements(items,o)&&stats.minUsage>=2;
 const complete=valid&&items.length===requested;
 // Quality and independent foundations lead. Raw shoe/outer permutations have no bonus.
 const target=capsuleQuotas(Math.max(6,Math.min(20,items.length)),o.season,o.prefs.includeShoes);
 const structure=distributionCost(Object.fromEntries(CATS.map(k=>[k,g[k].length])),target);
 const optional=items.filter(p=>!o.locked.includes(p.url));
 const uncertain=optional.filter(p=>basicGrade(p)===0).length;
 const detail=optional.filter(p=>basicGrade(p)===1).length;
 const dominant=Math.max(0,...palette.map(c=>items.filter(p=>known(p).includes(c)).length));
 // Extra T-shirts are useful in summer. In cooler weather favor different
 // necklines, shirt types and knit functions over a third similar piece.
 const redundancy=['top','layer','bottom','outer'].reduce((cost,k)=>{
  const roles=g[k].map(p=>traits(p).r);
  const maxRepeat=k==='top'?(o.effective==='summer'?Math.ceil(roles.length/2):2):1;
  return cost+[...new Set(roles)].reduce((v,r)=>v+Math.max(0,roles.filter(x=>x===r).length-maxRepeat),0)
 },0);
 const foundationPenalty=structure*6+redundancy*12+uncertain*13+detail*8+Math.max(0,dominant-Math.ceil(items.length*.6))*6;
 const score=review.quality*3-foundationPenalty+review.cohesion*2+review.focus+preference*.9+Math.min(3,brands.length)-repeats*5-review.valuePenalty-review.similarityPenalty*.45;
 return {...stats,...review,items,total:total/100,requestedCount:requested,actualCount:items.length,complete,valid,lookCountExact:true,palette,brands,locked:o.locked.slice(),score,status:complete?'ok':valid?'partial':'no_match',reason:complete?null:valid?'smaller_capsule':null,season:o.season,effectiveSeason:o.effective,includeShoes:o.prefs.includeShoes}
}
function reviewCapsule(items,opts){const o=options(opts),p=prepare(items,o);if(p.length!==items.length||p.length>20)return null;return inspect(p,o,new Map())}
function empty(o,reason){return {status:'no_match',reason,requestedCount:o.count,actualCount:0,complete:false,items:[],total:0,looks:[],lookCount:0,lookCountExact:true,usageByUrl:{},palette:[],locked:o.locked.slice(),season:o.season,effectiveSeason:o.effective,includeShoes:o.prefs.includeShoes}}
function generateCapsules(raw,opts={}){
 const o=options(opts),started=Date.now(),all=prepare(raw,o).filter(p=>o.locked.includes(p.url)||capsuleBasic(p)),byUrl=new Map(all.map(p=>[p.url,p])),locks=o.locked.map(u=>byUrl.get(u));
 if(locks.some(p=>!p)||locks.length>o.count||new Set(locks.map(modelColor)).size!==locks.length||sum(locks)>o.cap){
  const lockedIssues=o.locked.filter(u=>!byUrl.has(u)).map(url=>{const rawItem=(Array.isArray(raw)?raw:[]).find(p=>p?.url===url),p=rawItem&&o.classificationCache.get(rawItem);return {url,name:p?.name||rawItem?.name||'',reason:!p?'classification':!E.seasonAllows(p,o.effective,o.prefs)||p.subtype==='shorts'&&o.effective!=='summer'||coldFootwearConflict(p,o)?'season':!E.preferenceAllowed(p,o.prefs)?'preferences':cents(p)>o.cap?'budget':'unavailable'}});
  return {capsules:[],fallback:null,...empty(o,'locked_conflict'),diagnostics:{lockedIssues,eligible:all.length}}
 }
 if(o.requirePersonal&&!all.some(p=>p.personal))return {capsules:[],fallback:null,...empty(o,'no_personal_eligible'),diagnostics:{eligible:all.length}};
 const g=group(all),cache=new Map(),best=[],seen=new Set(),random=()=>((o.seed=Math.imul(o.seed,1664525)+1013904223|0)>>>0)/4294967296;
 // Build category pools with cheap, preferred, and per-brand representatives; no single large store monopolizes them.

 const prefCache=new WeakMap(),storeCache=new WeakMap();
 const pref=p=>{if(!prefCache.has(p))prefCache.set(p,basePreference(p,o.effective)+E.capsuleBase(p)+E.preferenceWeight(p,o.prefs)+E.tasteAdjustment(p,o.weights,o.prefs));return prefCache.get(p)};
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
  const cheapModels=new Map();for(const p of sorted)if(!cheapModels.has(modelColor(p)))cheapModels.set(modelColor(p),p);
  add([...cheapModels.values()].slice(0,32));add(fav.slice(0,24));
  for(const h of hosts){const part=rows.filter(p=>store(p)===h);add(part.slice().sort((a,b)=>cents(a)-cents(b)).slice(0,10));add(part.slice().sort((a,b)=>pref(b)-pref(a)).slice(0,8));}
  const strata=new Map();for(const p of rows){const k=[store(p),role(p),p.color_family,p.fit_profile,p.leg_profile].join('|');if(!strata.has(k)||cents(p)<cents(strata.get(k)))strata.set(k,p)}
  add([...strata.values()].sort((a,b)=>pref(b)-pref(a)||cents(a)-cents(b)).slice(0,48));add(locks.filter(p=>p.category===c));add(rows.filter(p=>p.personal));
  pools[c]=[...selected.values()];
 }
 const start=Date.now(),deadline=start+o.maxMs;
 const minima=o.effective==='summer'?{top:0,bottom:2,layer:0,outer:0,shoe:1}:o.effective==='winter'?{top:0,bottom:1,layer:1,outer:1,shoe:1}:{top:0,bottom:1,layer:0,outer:0,shoe:1};
 if(!o.prefs.includeShoes)minima.shoe=0;
 if(CATS.some(c=>g[c].length<minima[c])||!g.top.length&&!g.layer.length||o.effective!=='summer'&&!all.some(warm)&&!(o.effective==='mid'&&o.prefs.temperature!=null&&o.prefs.temperature>=10&&g.outer.length))return {capsules:[],fallback:null,...empty(o,'missing_category')};
 const lockedGroups=group(locks),lockedModels=new Set(locks.map(modelColor)),lockedCost=sum(locks);
 const categoryCosts=Object.fromEntries(CATS.map(c=>{
  const cheapest=new Map();for(const p of g[c]){const k=modelColor(p);if(!lockedModels.has(k))cheapest.set(k,Math.min(cheapest.get(k)??Infinity,cents(p)))}
  const prefix=[0];for(const v of [...cheapest.values()].sort((a,b)=>a-b).slice(0,o.count))prefix.push(prefix.at(-1)+v);
  return [c,prefix]
 }));
 let requestedBudgetFloor=null;
 function quotaVariants(n){
  const target=capsuleQuotas(n,o.season,o.prefs.includeShoes),variants=[],capacity=Object.fromEntries(CATS.map(c=>[c,categoryCosts[c].length-1+lockedGroups[c].length]));
  // An optimistic bound from distinct purchasable models. Explore affordable quota shapes,
  // not merely the sixteen prettiest on paper; never use an impossible budget allocation.
  function walk(i,left,q){
   if(i===CATS.length){
    if(left||!balanced(q,n,o))return;
    const floor=lockedCost+CATS.reduce((v,c)=>v+(categoryCosts[c][q[c]-lockedGroups[c].length]??Infinity),0);
    if(n===o.count&&Number.isFinite(floor))requestedBudgetFloor=Math.min(requestedBudgetFloor??Infinity,floor);
    if(floor>o.cap)return;
    const cost=distributionCost(q,target);
    variants.push({q:{...q},cost,floor});return
   }
   const c=CATS[i],lo=Math.max(minima[c],lockedGroups[c].length),hi=Math.min(left,capacity[c]);
   for(let x=lo;x<=hi;x++){q[c]=x;walk(i+1,left-x,q)}
  }
  walk(0,n,{});
  const byShape=variants.slice().sort((a,b)=>a.cost-b.cost||b.q.top-a.q.top||a.floor-b.floor);
  const byBudget=variants.slice().sort((a,b)=>a.floor-b.floor||a.cost-b.cost);
  return (byShape[0]?.floor>=o.cap*.75?[...new Set([...byShape.slice(0,2),...byBudget.slice(0,2),...byShape.slice(2,12),...byBudget.slice(2,8)])]:byShape).slice(0,16).map(x=>x.q)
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
  const items=locks.slice(),used=new Set(items.map(modelColor)),plan=palettePlan(items,o,attempt);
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
   const c=slots[i],remaining=slots.slice(i+1),choices=pools[c].filter(p=>!used.has(modelColor(p)));
   const cheapestRemaining=CATS.reduce((v,k)=>{
    const need=remaining.filter(x=>x===k).length;if(!need)return v;
    const available=new Map();for(const p of pools[k]){const id=modelColor(p);if(!used.has(id))available.set(id,Math.min(available.get(id)??Infinity,cents(p)))}
    const prices=[...available.values()].sort((a,b)=>a-b);return prices.length<need?Infinity:v+prices.slice(0,need).reduce((a,b)=>a+b,0)
   },0);
   const spent=sum(items),affordable=choices.filter(p=>spent+cents(p)+cheapestRemaining<=o.cap);
   if(!affordable.length)return null;
   const hosts=new Set(items.map(E.productStore)),target=(o.floor+o.cap)/2/Math.max(1,n);
   const ranked=affordable.map(p=>{
    const priceTerm=attempt%4===0?-cents(p)/Math.max(1,o.cap)*40:attempt%4===1&&o.floor>0?-Math.abs(cents(p)-target)/Math.max(1,o.cap)*25:0;
    const winterFootwear=o.effective==='winter'&&c==='shoe'?(p.subtype==='boot'?9:0)+(traits(p).f.warm?11:0)-(p.subtype==='sneaker'&&o.prefs.temperature!=null&&o.prefs.temperature<=0&&!traits(p).f.warm?8:0):0;
    return {p,v:pref(p)*.65+anchorAffinity(p)+paletteAffinity(p,items,plan)+styleAffinity(p,items)*1.8+roleNovelty(p,items)+(hosts.has(E.productStore(p))?0:1.5)+winterFootwear+(c==='layer'&&warm(p)?4:0)+priceTerm+random()*(attempt%4===0?4:12)}
   }).sort((a,b)=>b.v-a.v);
   const span=attempt%4===0?1:attempt%2===1?3:6;
   const pick=ranked[Math.floor(random()*Math.min(span,ranked.length))].p;items.push(pick);used.add(modelColor(pick))
  }return items
 }
 function improve(items,n){
  let current=inspect(items,o,cache),attempts=0;const improveDeadline=Math.min(deadline,Date.now()+Math.max(60,o.maxMs*.12));
  while(Date.now()<improveDeadline&&attempts++<8){
   const contribution=p=>(current.independentUsage[p.url]||0)*6+Math.min(10,current.usageByUrl[p.url]||0)-current.items.filter(q=>q!==p).reduce((n,q)=>n+similarity(p,q),0);
   const bad=current.items.filter(p=>!o.locked.includes(p.url)).sort((a,b)=>contribution(a)-contribution(b));
   if(!bad.length)break;
   const old=bad[(attempts-1)%Math.min(3,bad.length)],rest=current.items.filter(p=>p.url!==old.url),keys=new Set(rest.map(modelColor));
   const candidates=pools[old.category].filter(p=>p.url!==old.url&&!keys.has(modelColor(p))&&sum(rest)+cents(p)<=o.cap);
   const plan=palettePlan(rest.filter(p=>o.locked.includes(p.url)),o);
   const ranked=candidates.map(p=>({p,v:pref(p)*.45+paletteAffinity(p,rest,plan)+styleAffinity(p,rest)*1.8+roleNovelty(p,rest)+anchorAffinity(p)+random()*5})).sort((a,b)=>b.v-a.v);
   let next=current;
   for(let j=0;j<Math.min(5,ranked.length)&&Date.now()<improveDeadline;j++){
    const p=ranked[j].p,v=inspect([...rest,p],o,cache);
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
   // Give the closest balanced plan half of the first 24 attempts.
   const planIndex=attempt<24?(attempt%2?Math.floor(attempt/2)%Math.min(4,variants.length):0):attempt%variants.length;
   const items=construct(n,variants[planIndex],attempt);
   if(!items)continue;
   const c=addCandidate(items,n);
   if(c&&c.lookCount>0&&attempt%5===0&&Date.now()<until)improve(items,n);
   if(best.some(x=>x.actualCount===n)&&attempt>=23&&(seen.size>=10||best[0].quality>=90&&seen.size>=4))break
  }
  if(best.some(x=>x.actualCount===n))break;
 }
 const full=best.filter(x=>x.complete),fallback=best.find(x=>!x.complete)||null;
 if(full.length)return {...full[0],capsules:full,fallback:null,diagnostics:{elapsedMs:Date.now()-started,searchMs:Date.now()-start,examined:seen.size,eligible:all.length}};
 return {...empty(o,fallback?'smaller_capsule':requestedBudgetFloor!=null&&requestedBudgetFloor>o.cap?'budget_shortfall':'no_compatible_capsule'),capsules:[],fallback,diagnostics:{elapsedMs:Date.now()-started,searchMs:Date.now()-start,examined:seen.size,eligible:all.length,minimumCategoryBudget:requestedBudgetFloor==null?null:requestedBudgetFloor/100}}
}
function capsuleReplacements(raw,capsule,itemUrl,opts={}){
 const o=options({...opts,count:capsule?.items?.length,locked:opts.locked??capsule?.locked??[]}),old=capsule?.items?.find(p=>p.url===itemUrl);
 if(!old||o.locked.includes(itemUrl))return [];
 const all=prepare(raw,o),byUrl=new Map(all.map(p=>[p.url,p])),rest=capsule.items.filter(p=>p.url!==itemUrl).map(p=>byUrl.get(p.url)).filter(Boolean);
 if(rest.length!==o.count-1)return [];
 const keys=new Set(rest.map(modelColor)),urls=new Set(rest.map(p=>p.url)),cache=new Map(),out=[],deadline=Date.now()+o.maxMs;

 const plan=palettePlan(rest,o);
 const candidates=all.filter(p=>p.url!==itemUrl&&capsuleBasic(p)&&!urls.has(p.url)&&p.category===old.category&&!keys.has(modelColor(p))&&sum(rest)+cents(p)>=o.floor&&sum(rest)+cents(p)<=o.cap);
 const ranked=candidates.map(p=>({p,v:basePreference(p,o.effective)+E.capsuleBase(p)*.5+E.preferenceWeight(p,o.prefs)*.6+paletteAffinity(p,rest,plan)+styleAffinity(p,rest)*2+roleNovelty(p,rest)+(role(p)===role(old)?3:0)})).sort((a,b)=>b.v-a.v||cents(a.p)-cents(b.p));
 // Reserve representatives from each function/color, not the first 30 similar SKUs.
 const diverse=new Map();for(const x of ranked){const k=[role(x.p),traits(x.p).family,traits(x.p).shape].join('|');if(!diverse.has(k))diverse.set(k,x.p)}
 const choices=[...new Map([...ranked.slice(0,12).map(x=>x.p),...diverse.values(),...ranked.map(x=>x.p)].map(p=>[p.url,p])).values()];
 for(const p of choices){if(Date.now()>=deadline)break;const c=inspect([...rest,p],o,cache);if(c.complete)out.push({product:p,capsule:c,priceDelta:c.total-capsule.total,lookDelta:c.lookCount-capsule.lookCount})}
 return out.sort((a,b)=>b.capsule.score-a.capsule.score).slice(0,30)
}
function rebuildCapsule(raw,capsule,opts={}){
 const locks=opts.locked??capsule?.locked??[];if(!capsule?.items?.length||locks.length>=capsule.items.length)return {capsules:[],fallback:null,status:'no_match',reason:'all_locked'};
 return generateCapsules(raw,{...opts,count:capsule.items.length,locked:locks,previous:[...(opts.previous||[]),capsule]})
}
return {capsuleQuotas,capsuleBasic,enumerateCapsuleLooks,generateCapsules,capsuleReplacements,rebuildCapsule,capsuleDiversity,reviewCapsule};
});

