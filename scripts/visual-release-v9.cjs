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
