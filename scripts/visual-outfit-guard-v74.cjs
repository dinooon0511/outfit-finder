'use strict';
const {comparable}=require('./visual-rank-v74.cjs');
// Research guard for two batches already accepted by the original engine.
function chooseOutfits(base,alternative,rank,opts={}){
 const stay=reason=>({chosen:base,changed:false,reason});
 const d=opts.preferences?.direction||'auto';if(!rank.enabled||!['auto','minimal','casual','smart','classic'].includes(d))return stay('disabled_or_style');
 const valid=looks=>Array.isArray(looks)&&looks.length>0&&looks.every(l=>l.complete===true&&Number.isFinite(l.total)&&l.total<=opts.budget&&l.total>=(opts.minBudget||0)&&Array.isArray(l.items)&&new Set(l.items.map(p=>p.category)).size===l.items.length&&(opts.locked||[]).every(u=>l.items.some(p=>p.url===(typeof u==='string'?u:u.url)))&&(!opts.requirePersonal||l.items.some(p=>p.personal)));
 if(!Number.isFinite(opts.budget)||!valid(base)||!valid(alternative)||base.length!==alternative.length)return stay('constraints');
 const flat=x=>x.flatMap(l=>l.items),signature=l=>l.items.filter(p=>['top','layer','bottom'].includes(p.category)).map(p=>p.url).sort().join('|');
 const a=rank.stats(flat(base)),b=rank.stats(flat(alternative));if(!comparable(a,b))return stay('insufficient_comparable_coverage');
 const count=x=>new Set(x.map(signature)).size,unique=x=>new Set(flat(x).map(p=>p.url)).size;
 if(count(alternative)<count(base)||unique(alternative)<Math.ceil(.9*unique(base)))return stay('diversity');
 const delta=b.mean.map((v,i)=>v-a.mean[i]);
 if(d==='classic'||d==='smart'){
  if(delta[1]<-1||delta[2]<-1||.5*(delta[1]+delta[2])<.5)return stay('no_classic_gain');
 }else if(delta[0]<.5||delta[1]<-1||delta[2]<-1||b.risk>a.risk)return stay('no_safe_modern_gain');
 return {chosen:alternative,changed:true,reason:'predicted_gain',delta};
}
module.exports={chooseOutfits};
