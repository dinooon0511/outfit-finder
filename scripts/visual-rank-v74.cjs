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
