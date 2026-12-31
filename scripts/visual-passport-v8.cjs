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
