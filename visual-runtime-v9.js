(function(g){"use strict";const modules={"./visual-rank-v74.cjs":function(module,exports,require){
'use strict';
const MODERN=new Set(['auto','minimal','casual']);
const ELIGIBLE=new Set([...MODERN,'smart','classic']);
const CATEGORIES=['top','bottom','layer','outer'];
const clip=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
function valid(q){return !!q&&Array.isArray(q.scores)&&q.scores.length===3&&q.scores.every(x=>Number.isFinite(x)&&x>=0&&x<=100)&&Number.isFinite(q.risk)&&q.risk>=0&&q.risk<=1;}
function createRank(records=[],enabled=false){
 const index=new Map(),conflicts=new Set();
 for(const q of records){if(!valid(q)||typeof q.url!=='string'||typeof q.image!=='string'||!q.image||!CATEGORIES.includes(q.category))continue;if(index.has(q.url)){conflicts.add(q.url);index.delete(q.url)}else if(!conflicts.has(q.url))index.set(q.url,{...q,scores:q.scores.slice()})}
 function get(p){if(!enabled||!p||p.personal||!CATEGORIES.includes(p.category))return null;const q=index.get(p.url);return q&&q.image===p.image&&q.category===p.category?q:null;}
 function bonus(p,prefs={},mode='outfit'){
  const q=get(p),d=prefs.direction||'auto';if(!q||!ELIGIBLE.has(d))return 0;
  const [m,b,v]=q.scores;const modern=MODERN.has(d),risk=modern&&q.risk>=.45?Math.min(3,3*q.risk):0;
  const n=mode==='capsule'?(modern?.025*(m-75):0)+.12*(b-75)+.085*(v-75)-risk*.5:(modern?.13*(m-75):0)+.035*(v-75)-risk;
  return clip(n,-6,6);
 }
 function stats(items){const clothing=items.filter(p=>CATEGORIES.includes(p.category)),by={};let scored=0,tot=[0,0,0],risk=0;
  for(const p of clothing){const q=get(p);const k=by[p.category]??={total:0,scored:0};k.total++;if(!q)continue;k.scored++;scored++;q.scores.forEach((v,i)=>tot[i]+=v);risk+=Number(q.risk>=.45)}
  return {total:clothing.length,scored,coverage:clothing.length?scored/clothing.length:0,mean:scored?tot.map(v=>v/scored):null,risk,by};
 }
 return {get,bonus,stats,enabled:!!enabled};
}
function comparable(a,b){if(!a.mean||!b.mean||a.coverage<.8||b.coverage<.8||a.scored!==b.scored)return false;return CATEGORIES.every(k=> (a.by[k]?.scored||0)===(b.by[k]?.scored||0)&&(a.by[k]?.total||0)===(b.by[k]?.total||0));}
function chooseCapsule(base,candidates,rank,opts={}){
 if(!rank.enabled||!base?.valid||!base.complete||!Array.isArray(base.items))return {chosen:base,changed:false,reason:'disabled_or_incomplete'};
 const a=rank.stats(base.items),modern=MODERN.has(opts.preferences?.direction||'auto');let best=base,bestGain=.5;
 const k=x=>x.items.map(p=>p.url).sort().join('|');const locked=(opts.locked||[]).map(x=>typeof x==='string'?x:x.url);
 for(const c of candidates||[]){
  if(!c?.valid||!c.complete||!Array.isArray(c.items)||c.items.length!==base.items.length||k(c)===k(base)||!Number.isFinite(c.total)||c.total>opts.budget||c.total<(opts.minBudget||0)||locked.some(u=>!c.items.some(p=>p.url===u))||(opts.requirePersonal&&!c.items.some(p=>p.personal)))continue;
  if(!['distinctBaseCount','reach','minUsage','quality'].every(s=>Number.isFinite(c[s])&&Number.isFinite(base[s]))||c.distinctBaseCount<base.distinctBaseCount||c.reach+1e-8<base.reach||c.minUsage<base.minUsage||c.quality<base.quality-1)continue;
  const b=rank.stats(c.items);if(!comparable(a,b)||b.mean[1]<a.mean[1]||b.mean[2]<a.mean[2]||(modern&&(b.mean[0]<a.mean[0]-1||b.risk>a.risk)))continue;
  const gain=.55*(b.mean[1]-a.mean[1])+.45*(b.mean[2]-a.mean[2]);if(gain>bestGain){best=c;bestGain=gain}
 }
 return {chosen:best,changed:best!==base,reason:best===base?'no_safe_gain':'predicted_basic_versatility_gain'};
}
module.exports={createRank,chooseCapsule,comparable};

},
"./visual-passport-v8.cjs":function(module,exports,require){
'use strict';
const {createRank,chooseCapsule}=require('./visual-rank-v74.cjs');
const VERSION='v8-shadow-1',UNKNOWN='unknown',CATS=['bottom','top','layer','outer'];
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const clean=s=>String(s??'').toLowerCase().replaceAll('ё','е').replace(/<[^>]*>/g,' ');
const choose=(t,patterns)=>{const a=Object.entries(patterns).filter(([k,re])=>re.test(t)).map(([k])=>k);return a.length===1?a[0]:UNKNOWN};
const explicitShoe=p=>/^\s*(?:мокасин|лофер|кроссов|кед[ыа]|ботин|туфл|дерби|челси|сандал|сапог|sneakers?|loafers?|boots?|moccasins?)/i.test(p.name||'');
const attr=(value,source)=>({value,source:value===UNKNOWN?'unknown':source});
function passport(p){
 const title=clean(p.name).replace(/beverly hills polo club|polo ralph lauren|polo club/g,' '),a=clean(typeof p.attributes==='object'?JSON.stringify(p.attributes):p.attributes);
 // Descriptions frequently describe proposed styling, not the pictured garment.
 const t=title+' '+a;
 const bottom=p.category==='bottom';
 const width=choose(t,{close:/\bskinny\b|\bslim(?: fit)?\b|скинни|узкого кроя|приталенн|облегающ/,regular:/\bregular(?: fit)?\b|стандартн[а-я]* (?:силуэт|кро[йя])/,roomy:/\brelaxed\b|oversiz|оверсайз|свободн[а-я]* (?:силуэт|кро[йя])|широкие (?:брюки|джинсы)|wide.leg/});
 const shape=bottom?choose(t,{straight:/\bstraight\b|прям[а-я]* (?:силуэт|кро[йя]|брюки|джинсы)/,tapered:/\btapered\b|зауженн/,flared:/\bflared\b|расклеш|клеш/}):UNKNOWN;
 const length=choose(t,{short:/\bcropped\b|укороченн/,long:/\belongated\b|\blongline\b|удлиненн/,regular:/стандартн[а-я]* длин|обычн[а-я]* длин/});
 const rise=bottom?choose(t,{low:/low.rise|заниженн[а-я]* посадк|низк[а-я]* посадк/,high:/high.rise|завышенн[а-я]* посадк|высок[а-я]* посадк/,mid:/mid.rise|средн[а-я]* посадк/}):UNKNOWN;
 const shoulder=bottom?UNKNOWN:choose(t,{dropped:/спущенн[а-я]* плеч|drop.ped.shoulder|drop.shoulder/,natural:/втачн[а-я]* рукав|set.in.sleeve/,structured:/подплечник|shoulder.pad/});
 const sleeve=bottom?UNKNOWN:choose(t,{short:/коротк[а-я]* рукав|short.sleeve/,long:/длинн[а-я]* рукав|long.sleeve/,none:/без рукав|sleeveless/});
 const collar=bottom?UNKNOWN:choose(title,{polo:/(?:^|[^\p{L}])поло(?:$|[^\p{L}])|\bpolo\b/u,shirt:/рубашк|(?<!t-)\bshirt\b/,hood:/худи|капюшон|hood/,stand:/водолаз|стойк|высок[а-я]* воротник|turtleneck/,crew:/кругл[а-я]* вырез|crew.neck/,open:/v.образн|v.neck|кардиган|cardigan/});
 const opening=bottom?UNKNOWN:choose(t,{openable:/кардиган|cardigan|на пуговицах|на молнии|на кнопках|zip.front/,closed:/без застежк|pullover|пуловер/});
 const pleats=bottom?choose(t,{present:/со складк|с защип|pleated/,absent:/без складок|без защип|flat.front/}):UNKNOWN;
 const structure=bottom?UNKNOWN:choose(t,{structured:/структурирован|жестк[а-я]* каркас|подплечник/,soft:/мягк[а-я]* конструкц|unstructured|без подкладки/});
 const sleeveVolume=bottom?UNKNOWN:choose(t,{roomy:/объемн[а-я]* рукав|широк[а-я]* рукав|balloon.sleeve/,close:/узк[а-я]* рукав|slim.sleeve/});
 const values={width,shape,length,rise,shoulder,sleeve,collar,opening,pleats,structure,sleeveVolume,thighWidth:UNKNOWN,kneeWidth:UNKNOWN,hemWidth:UNKNOWN};
 return Object.fromEntries(Object.entries(values).map(([k,v])=>[k,attr(v,'explicit_catalog_text')]));
}
function priceSafe(base,c){
 if(!base?.complete||!c?.complete||!Number.isFinite(base.total)||!Number.isFinite(c.total)||base.total<=0)return false;
 if(c.total<=base.total*1.10)return true;
 // Expensive replacements need genuinely more independent foundations, not permutations.
 if(!Number.isFinite(base.distinctBaseCount)||!Number.isFinite(c.distinctBaseCount)||base.distinctBaseCount<=0||c.distinctBaseCount<=base.distinctBaseCount)return false;
 return c.total/c.distinctBaseCount<=base.total/base.distinctBaseCount&&c.quality>=base.quality;
}
function createVisual(records=[],enabled=false){
 const rank=createRank(records.filter(r=>!explicitShoe(r)),enabled),profiles=new WeakMap(),memo=new WeakMap(),prior=new WeakMap();
 function profile(p){if(!profiles.has(p))profiles.set(p,passport(p));return profiles.get(p)}
 const modern=p=>['auto','minimal','casual'].includes(p.direction||'auto')&&(!p.fit||p.fit==='any');
 function review(items,prefs={}){
  if(!enabled)return {points:0,rules:[],evidence:0};
  const get=k=>items.find(p=>p.category===k),b=get('bottom'),top=get('top'),layer=get('layer'),outer=get('outer'),up=layer||top;
  const P=p=>p?Object.fromEntries(Object.entries(profile(p)).map(([k,v])=>[k,v.value])):{};
  const B=P(b),U=P(up),T=P(top),L=P(layer),O=P(outer);let points=0;const rules=[];const add=(n,k)=>{points+=n;rules.push(k)};
  if(modern(prefs)){
   if(B.width==='roomy'&&U.width==='roomy'&&U.length==='long')add(-3,'excess_long_volume');
   if(B.width==='roomy'&&(U.width==='regular'||U.length==='short'))add(2,'balanced_volume');
   if(B.width==='close'&&U.width==='close')add(-2,'close_indoor');
   if(B.shape==='straight'&&U.length==='short'&&B.width!=='close')add(1,'straight_compact');
   if(B.rise==='low'&&U.length==='short')add(-1,'low_rise_short_top');
  }
  if(top&&layer&&L.opening!=='openable'&&['shirt','polo'].includes(T.collar)&&['shirt','polo','stand'].includes(L.collar))add(-3,'competing_collars');
  if(outer&&layer&&O.length==='short'&&L.length==='long'&&O.opening==='closed')add(-1,'shell_length_conflict');
  return {points:clamp(points,-4,4),rules,evidence:rules.length};
 }
 function pre(p,prefs){if(!enabled||p.personal)return 0;let m=prior.get(p);if(m===undefined){m=clamp(rank.bonus(p,prefs,'outfit')*.35,-2,2);prior.set(p,m)}return m}
 function bonus(o,prefs){
  if(!enabled)return 0;if(memo.has(o))return memo.get(o);
  const c=o.items.filter(p=>CATS.includes(p.category)),k=c.filter(p=>rank.get(p));
  const n=k.length>=Math.ceil(c.length*.8)&&c.length?k.reduce((v,p)=>v+rank.bonus(p,prefs,'outfit'),0)/c.length:0;
  const z=clamp(n*.8+review(o.items,prefs).points,-5,5);memo.set(o,z);return z;
 }
 function value(c){const s=rank.stats(c.items||[]);if(!s.mean||s.coverage<.8)return null;
  const compatibility=100*(c.reach||0),roles=new Set(c.items.map(p=>p.category+'|'+p.subtype)).size/Math.max(1,c.items.length)*100;
  // Durability unknown: omit the 10% and normalize known terms; no fabricated value.
  return (.25*compatibility+.20*s.mean[1]+.20*s.mean[2]+.15*s.mean[0]+.10*roles)/.90;
 }
 function capsule(base,ranked,opts){
  const eligible=(ranked||[]).filter(c=>priceSafe(base,c));
  const a=chooseCapsule(base,eligible,rank,opts);if(!a.changed)return a;
  const av=value(base),bv=value(a.chosen);if(av===null||bv===null||bv<av)return {chosen:base,changed:false,reason:'capsule_value_not_improved'};
  const mean=c=>c.looks?.length?c.looks.reduce((n,o)=>n+review(o.items,opts.preferences).points,0)/c.looks.length:0;
  if(mean(a.chosen)<mean(base)-.25)return {chosen:base,changed:false,reason:'cohesion_regression'};
  return a;
 }
 return {profile,review,bonus,pre,capsule,rank,value};
}
function patchEngine(source,visual){
 const a='q=>preferenceWeight(q,prefs)),tasteScore',b='if(rank>bscore){best=i;bscore=rank}';
 if(source.split(a).length!==2||source.split(b).length!==2)throw Error('engine patch mismatch');
 const code=source.replace(a,'q=>preferenceWeight(q,prefs)+visualPre(q,prefs)),tasteScore').replace(b,'const v8Rank=rank+visualTieBreak(o,prefs);if(v8Rank>bscore){best=i;bscore=v8Rank}');
 const m={exports:{}};new Function('module','exports','visualPre','visualTieBreak',code)(m,m.exports,(p,prefs)=>visual.pre(p,prefs),(o,prefs)=>visual.bonus(o,prefs));return m.exports;
}
function sidecar(records){
 const out={schema:1,version:VERSION,releaseAllowed:false,items:{}};
 for(const r of records){if(!CATS.includes(r.category)||explicitShoe(r)||!r.id||!r.sha256||!r.image||!r.v75)continue;
  const q=r.v75;out.items[r.id]={image:r.image,sha256:r.sha256,category:r.category,passport:passport(r),experimental:{scores:q.scores,risk:q.risk,width:q.width,shape:q.shape},source:'v75_frozen_photo_analysis'};
 }return out;
}
module.exports={VERSION,passport,explicitShoe,priceSafe,createVisual,patchEngine,sidecar};

},
"./visual-release-v9.cjs":function(module,exports,require){
'use strict';
// Candidate release. The application remains unchanged; research is opt-in.
// No unvalidated visual width, length or collar predictions affect choices.
const {createRank}=require('./visual-rank-v74.cjs');
const {passport,explicitShoe,priceSafe,createVisual}=require('./visual-passport-v8.cjs');
const VERSION='v9-rc3',CATS=['bottom','top','layer','outer'];
const bound=(n,m)=>Math.max(-m,Math.min(m,n));
const modern=p=>['auto','minimal','casual'].includes(p.direction||'auto')&&(!p.fit||p.fit==='any');
function createRuntime(records=[],options={}){
 const active=options.mode==='research'; // no public/pilot enable path until release evidence is approved
 const rank=createRank(records.filter(r=>!explicitShoe(r)),active),legacy=createVisual(records,active);
 const cache=new WeakMap(),memo=new WeakMap();
 function profile(p){
  if(cache.has(p))return cache.get(p);
  const x=Object.fromEntries(Object.entries(passport(p)).map(([k,v])=>[k,v.value]));
  // Category/subtype is already checked by the existing engine; no photo guess.
  if(x.collar==='unknown'){
   if(p.subtype==='shirt')x.collar='shirt';
   if(p.subtype==='polo')x.collar='polo';
   if(p.subtype==='turtleneck')x.collar='stand';
   if(p.subtype==='hoodie')x.collar='hood';
  }
  if(x.opening==='unknown'&&['cardigan','overshirt'].includes(p.subtype))x.opening='openable';
  cache.set(p,x);return x;
 }
 function review(items,prefs={}){
  if(!active)return {points:0,evidence:0,rules:[]};
  const get=c=>{const p=items.find(x=>x.category===c);return p?profile(p):{}};
  const b=get('bottom'),t=get('top'),l=get('layer'),o=get('outer'),u=items.some(p=>p.category==='layer')?l:t;
  let points=0;const rules=[];const add=(n,k)=>{points+=n;rules.push(k)};
  if(modern(prefs)){
   if(b.width==='roomy'&&u.width==='roomy'&&u.length==='long')add(-3,'long_roomy_volume');
   else if(b.width==='roomy'&&(u.width==='regular'||u.length==='short'))add(2,'balanced_volume');
   if(b.width==='close'&&u.width==='close')add(-2,'close_indoor');
   if(b.shape==='straight'&&u.length==='short'&&['roomy','regular'].includes(b.width))add(1,'straight_compact');
  }
  if(l.opening==='closed'&&['shirt','polo'].includes(t.collar)&&['shirt','polo','stand'].includes(l.collar))add(-3,'competing_closed_collars');
  if(o.opening==='closed'&&o.length==='short'&&l.length==='long')add(-1,'short_shell_long_layer');
  return {points:bound(points,3),evidence:rules.length,rules};
 }
 function bonus(outfit,prefs={}){
  if(!active||!['auto','minimal','casual','smart','classic'].includes(prefs.direction||'auto'))return 0;
  let by=memo.get(outfit);if(!by){by=new Map();memo.set(outfit,by)}const k=(prefs.direction||'auto')+'|'+(prefs.fit||'any');if(by.has(k))return by.get(k);
  const clothes=outfit.items.filter(p=>CATS.includes(p.category)),known=clothes.filter(p=>rank.get(p));
  // Complete photographic evidence for this foundation, otherwise no model bonus.
  // Never infer that missing scores indicate low quality.
  let score=0;
  if(clothes.length&&known.length===clothes.length)score=known.reduce((n,p)=>n+rank.bonus(p,prefs,'outfit'),0)/clothes.length*.7;
  const n=bound(score+review(outfit.items,prefs).points,4);by.set(k,n);return n;
 }
 function chooseBatch(base,shortlist,prefs={}){
  if(!active||!Array.isArray(base)||!base.length)return base;
  const flat=x=>x.flatMap(l=>l.items),sig=l=>l.items.map(p=>p.url).sort().join('|'),foundation=l=>l.items.filter(p=>['top','layer','bottom'].includes(p.category)).map(p=>p.url).sort().join('|');
  const unique=x=>new Set(flat(x).map(p=>p.url)).size,distinct=x=>new Set(x.map(foundation)).size,complete=x=>x.filter(l=>l.complete).length;
  const init={unique:unique(base),distinct:distinct(base),complete:complete(base),stats:rank.stats(flat(base))};
  let chosen=base.slice(),changes=0;
  for(let i=0;i<base.length&&changes<2;i++){
   const old=base[i],alternatives=Array.isArray(shortlist[i])?shortlist[i]:[shortlist[i]];
   // Try several already-qualified candidates rather than discarding an entire slot
   // because its first alternative conflicts with a later original selection.
   for(const alt of alternatives){
    if(!alt||sig(old)===sig(alt)||alt.complete!==old.complete||alt.priority!==old.priority||alt.styleSeverity>old.styleSeverity||alt.editorialQuality<old.editorialQuality-1||bonus(alt,prefs)-bonus(old,prefs)<.25)continue;
    if(Number.isFinite(old.total)&&(!Number.isFinite(alt.total)||alt.total>old.total*1.10))continue;
    const candidate=chosen.slice();candidate[i]=alt;
    if(new Set(candidate.map(sig)).size!==candidate.length||unique(candidate)<init.unique||distinct(candidate)<init.distinct||complete(candidate)<init.complete)continue;
    const q=rank.stats(flat(candidate)),a=init.stats;
    if(!a.mean||!q.mean||a.coverage<.8||q.coverage<.8||q.scored!==a.scored||q.risk>a.risk||q.mean[1]<a.mean[1]-1||q.mean[2]<a.mean[2]-1||modern(prefs)&&q.mean[0]<a.mean[0]-.25)continue;
    chosen=candidate;changes++;break;
   }
  }
  return chosen;
 }
 function capsule(base,opts={}){
  if(!active)return {chosen:base,changed:false,reason:'off'};
  const safe=(base?.capsules||[]).filter(c=>Number.isFinite(c.lookCount)&&c.lookCount>=base.lookCount);
  const pick=legacy.capsule(base,safe,opts);
  if(!pick.changed)return pick;
  if(!priceSafe(base,pick.chosen))return {chosen:base,changed:false,reason:'price_guard'};
  const mean=c=>c.looks?.length?c.looks.reduce((n,l)=>n+review(l.items,opts.preferences).points,0)/c.looks.length:0;
  if(mean(pick.chosen)<mean(base)-.25)return {chosen:base,changed:false,reason:'cohesion_guard'};
  return pick;
 }
 return {version:VERSION,active,bonus,review,capsule,rank,profile,chooseBatch};
}
// Static source generation: no eval/new Function at user runtime. Explicit per-call opt-in.
function patchSource(source){
 const a='preferences,taste,onProgress){const prefs=normalizePreferences(preferences),learnedWeights=tasteWeights(taste);';
 const b='if(rank>bscore){best=i;bscore=rank}';
 if(source.split(a).length!==2||source.split(b).length!==2)throw Error('engine revision mismatch');
 const c='while(selected.length<5&&candidates.length){',d='let best=-1,bscore=-Infinity;',e='const o=candidates.splice(best,1)[0];selected.push(o);',f='return selected}';
 for(const x of [c,d,e,f])if(source.split(x).length!==2)throw Error('selection marker mismatch '+x);
 return source.replace(a,'preferences,taste,onProgress,visualRuntime){const prefs=normalizePreferences(preferences),learnedWeights=tasteWeights(taste);')
 .replace(c,'const visualShortlist=visualRuntime?.active?[]:null;'+c)
 .replace(d,d+'const visualBest=[];')
 .replace(b,b+'if(visualShortlist){const gain=visualRuntime.bonus(o,prefs);const v9rank=rank+gain*2;const last=visualBest[visualBest.length-1];if(visualBest.length<12||v9rank>last.score){visualBest.push({o,score:v9rank,rank});visualBest.sort((a,b)=>b.score-a.score);if(visualBest.length>12)visualBest.pop()}}')
 .replace(e,'if(visualShortlist)visualShortlist.push(visualBest.filter(v=>v.rank>=bscore-16).map(v=>v.o));'+e)
 .replace(f,'return visualShortlist?visualRuntime.chooseBatch(selected,visualShortlist,prefs):selected}');
}
module.exports={VERSION,createRuntime,patchSource};

}},cache={};function load(k){if(cache[k])return cache[k].exports;if(!modules[k])throw Error("missing module");const m={exports:{}};cache[k]=m;modules[k](m,m.exports,load);return m.exports}g.PCLOVisualV9=load("./visual-release-v9.cjs")})(globalThis);
