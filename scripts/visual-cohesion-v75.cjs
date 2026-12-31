'use strict';
// Soft, bounded whole-outfit evidence; no new hard rules, no AI calls.
// Explicit width and leg shape are independent. Uncertain data is neutral.
const {createRank,chooseCapsule}=require('./visual-rank-v74.cjs');
const cap=(x,a,b)=>Math.max(a,Math.min(b,x));
const modern=p=>['auto','minimal','casual'].includes(p.direction||'auto')&&(!p.fit||p.fit==='any');
function createVisual(records=[],enabled=false){
 const rank=createRank(records,enabled),extra=new Map(),seen=new Set(),profiles=new WeakMap(),lookCache=new WeakMap();
 for(const r of records){if(seen.has(r.url))extra.delete(r.url);else{seen.add(r.url);extra.set(r.url,r)}}
 function profile(p){
  if(profiles.has(p))return profiles.get(p);
  const x=rank.get(p),q=x?extra.get(p.url):null;
  const n=String(p.name||'').toLowerCase(),a=String(typeof p.attributes==='object'?JSON.stringify(p.attributes):p.attributes||'').toLowerCase();
  const t=n+' '+a;
  const explicit=(patterns)=>{const a=Object.entries(patterns).filter(([k,re])=>re.test(t)).map(([k])=>k);return a.length===1?a[0]:'unknown'};
  const w=explicit({close:/\bskinny\b|\bslim(?: fit)?\b|скинни|узкого кроя|приталенн|облегающ/,regular:/\bregular(?: fit)?\b|стандартн[а-я]* (?:силуэт|кро[йя])/,roomy:/\brelaxed\b|\boversize[d]?\b|\bwide.leg\b|свободн[а-я]* (?:силуэт|кро[йя])|оверсайз|широкие (?:брюки|джинсы)/});
  const v=q&&['close','regular','roomy'].includes(q.width)?q.width:'unknown';
  const width=w!=='unknown'&&v!=='unknown'&&w!==v?'unknown':w!=='unknown'?w:v;
  const shape=explicit({straight:/\bstraight\b|прям[а-я]* (?:силуэт|кро[йя]|брюки|джинсы)/,tapered:/\btapered\b|зауженн/,flared:/\bflared\b|расклеш|кл[её]ш/});
  const length=explicit({short:/\bcropped\b|укороченн/,long:/\belongated\b|\blongline\b|удлин[её]нн/,regular:/стандартн[а-я]* длин|обычн[а-я]* длин/});
  const polo=p.subtype==='polo'||/(?:^|[^\p{L}])поло(?:$|[^\p{L}])|\bpolo\b/u.test(n),shirt=p.subtype==='shirt'||/рубашк|\bshirt\b/.test(n)&&!/футболк|t-shirt|свитшот/.test(n);
  const collar=polo?'polo':shirt?'shirt':p.subtype==='turtleneck'||/высок[а-я]* воротник|стойк[а-я]* воротник/.test(n)?'high':'unknown';
  const open=p.subtype==='cardigan'||p.subtype==='overshirt'||/на пуговицах|на молнии|на кнопках/.test(n);
  const out={width,shape:shape!=='unknown'?shape:(q?.shape||'unknown'),length,collar,open,visual:!!q};
  profiles.set(p,out);return out;
 }
 function review(items,prefs={}){
  if(!enabled)return {points:0,rules:[],evidence:0};
  const b=items.find(p=>p.category==='bottom'),top=items.find(p=>p.category==='top'),layer=items.find(p=>p.category==='layer'),outer=items.find(p=>p.category==='outer'),u=layer||top;
  const B=b?profile(b):{},U=u?profile(u):{},T=top?profile(top):{},L=layer?profile(layer):{},O=outer?profile(outer):{};
  let points=0,evidence=0;const rules=[];const add=(n,k)=>{points+=n;evidence++;rules.push(k)};
  // Only modern default styles; intentional tailoring and explicit fit choices are not penalized.
  if(modern(prefs)&&B.width&&B.width!=='unknown'&&U.width&&U.width!=='unknown'){
   if(B.width==='roomy'&&U.width==='roomy'&&U.length==='long')add(-3,'volume_long_indoor');
   else if(B.width==='roomy'&&(U.width==='regular'||U.length==='short'))add(2,'balanced_volume');
   else if(B.width==='close'&&U.width==='close')add(-2,'close_indoor_foundation');
   else if(B.width==='regular'&&U.width==='regular')add(1,'balanced_regular');
  }
  if(top&&layer&&!L.open&&['polo','shirt'].includes(T.collar)&&['polo','shirt','high'].includes(L.collar))add(-3,'competing_collars');
  if(outer&&layer&&O.length==='short'&&L.length==='long'&&!O.open&&modern(prefs))add(-1,'short_closed_shell_long_midlayer');
  return {points:cap(points,-4,4),rules,evidence};
 }
 function bonus(o,prefs){
  if(!enabled)return 0;let m=lookCache.get(o);if(m===undefined){
   const clothing=o.items.filter(p=>p.category!=='shoe'),known=clothing.filter(p=>rank.get(p));
   // Require comparable evidence within a candidate; no reward for merely having a photo.
   const individual=known.length&&known.length>=Math.ceil(clothing.length*.75)?known.reduce((n,p)=>n+rank.bonus(p,prefs,'outfit'),0)/clothing.length:0;
   m=cap(individual+review(o.items,prefs).points,-6,6);lookCache.set(o,m);
  }return m;
 }
 function capsule(base,ranked,opts){
  // One original search and conservative shortlist only. No extra generation.
  const a=chooseCapsule(base,ranked,rank,opts);
  if(!a.changed)return a;
  const mean=c=>{const l=c.looks||[];return l.length?l.reduce((n,o)=>n+review(o.items,opts.preferences).points,0)/l.length:0};
  if(mean(a.chosen)<mean(base)-.25)return {chosen:base,changed:false,reason:'cohesion_regression'};
  return a;
 }
 return {profile,review,bonus,capsule,rank};
}
function patchEngine(source,visual){
 const marker='if(rank>bscore){best=i;bscore=rank}';
 if(source.split(marker).length!==2)throw Error('engine patch mismatch');
 // Keep original candidate pools, severity, editorial quality, budget and novelty.
 // Change only ranking within original qualified candidates.
 const code=source.replace(marker,'const visualRank=rank+visualTieBreak(o,prefs);if(visualRank>bscore){best=i;bscore=visualRank}');
 const m={exports:{}};new Function('module','exports','visualTieBreak',code)(m,m.exports,(o,p)=>visual.bonus(o,p));return m.exports;
}
module.exports={createVisual,patchEngine};
