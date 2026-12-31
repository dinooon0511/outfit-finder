'use strict';
// Candidate release. The application remains unchanged; research is opt-in.
// No unvalidated visual width, length or collar predictions affect choices.
const {createRank}=require('./visual-rank-v74.cjs');
const {passport,explicitShoe,priceSafe,createVisual}=require('./visual-passport-v8.cjs');
const VERSION='v9-rc1',CATS=['bottom','top','layer','outer'];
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
 function capsule(base,opts={}){
  if(!active)return {chosen:base,changed:false,reason:'off'};
  const pick=legacy.capsule(base,base?.capsules||[],opts);
  if(!pick.changed)return pick;
  if(!priceSafe(base,pick.chosen))return {chosen:base,changed:false,reason:'price_guard'};
  const mean=c=>c.looks?.length?c.looks.reduce((n,l)=>n+review(l.items,opts.preferences).points,0)/c.looks.length:0;
  if(mean(pick.chosen)<mean(base)-.25)return {chosen:base,changed:false,reason:'cohesion_guard'};
  return pick;
 }
 return {version:VERSION,active,bonus,review,capsule,rank,profile};
}
// Static source generation: no eval/new Function at user runtime. Explicit per-call opt-in.
function patchSource(source){
 const a='preferences,taste,onProgress){const prefs=normalizePreferences(preferences),learnedWeights=tasteWeights(taste);';
 const b='if(rank>bscore){best=i;bscore=rank}';
 if(source.split(a).length!==2||source.split(b).length!==2)throw Error('engine revision mismatch');
 return source.replace(a,'preferences,taste,onProgress,visualRuntime){const prefs=normalizePreferences(preferences),learnedWeights=tasteWeights(taste);')
 .replace(b,'const v9rank=rank+(visualRuntime?.active?visualRuntime.bonus(o,prefs):0);if(v9rank>bscore){best=i;bscore=v9rank}');
}
module.exports={VERSION,createRuntime,patchSource};
