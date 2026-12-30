/* Rank store combinations using eligible assortment, not brand popularity. */
(function(root,factory){if(typeof module!=='undefined'&&module.exports)module.exports=factory(require('./engine.js'));else root.AutoBrands=factory({classify,seasonAllows,preferenceAllowed,preferenceWeight,normalizePreferences,tasteWeights,tasteAdjustment,minimumOutfitPrice,evaluate,outfitDetails,seasonalMinimums})})(typeof globalThis!=='undefined'?globalThis:this,function(E){
const categories=['top','bottom','layer','outer','shoe'];
function* rankSteps(snapshots,options){
 const prefs=E.normalizePreferences(options.preferences),taste=E.tasteWeights(options.taste),season=options.mode==='capsule'&&options.season==='any'?'mid':options.season||'any',budget=Number(options.budget),count=options.mode==='capsule'?Number(options.count)||12:1;
 if(!Number.isFinite(budget)||budget<=0)return [];
 const eligible=p=>p&&p.currency==='RUB'&&p.available!==false&&p.price<=budget&&(p.subtype!=='shorts'||season==='summer'||season==='any')&&E.seasonAllows(p,season,prefs)&&E.preferenceAllowed(p,prefs);
 const profiles=[];let completed=0;
 for(const s of snapshots){const rows=(s.products||[]).filter(p=>!Number.isFinite(p?.price)||p.price<=budget).map(E.classify).filter(eligible),groups=Object.fromEntries(categories.map(c=>[c,rows.filter(p=>p.category===c).sort((a,b)=>a.price-b.price)]));const affinity=Object.fromEntries(categories.map(c=>[c,groups[c].map(p=>({p,w:E.preferenceWeight(p,prefs)})).sort((a,b)=>b.w-a.w).slice(0,6)]));if(rows.length)profiles.push({host:s.host,rows,groups,affinity});yield {fraction:.55*++completed/Math.max(1,snapshots.length),phase:'profiles'};}
 const target=options.mode==='capsule'?{top:Math.max(1,Math.round(count*.27)),bottom:Math.max(2,Math.round(count*.23)),layer:season==='summer'?0:Math.max(1,Math.round(count*.22)),outer:season==='winter'?1:season==='mid'?1:0,shoe:Math.max(1,Math.round(count*.14))}:{top:1,bottom:1,layer:season==='winter'||season==='mid'?1:0,outer:season==='winter'?1:0,shoe:1};
 if(!prefs.includeShoes)target.shoe=0;
 const combos=[];
 function score(stores){
  const size=Object.fromEntries(categories.map(c=>[c,stores.reduce((n,s)=>n+s.groups[c].length,0)]));const g=Object.fromEntries(categories.map(c=>[c,stores.flatMap(s=>s.groups[c].slice(0,Math.max(1,target[c]))).sort((a,b)=>a.price-b.price)]));
  if(!g.bottom.length||!g.top.length&&!g.layer.length)return;
  // Lower-bound estimate, then verify actual compatibility with a small diverse pool.
  const floor=g.bottom[0].price+Math.min(g.top[0]?.price??Infinity,g.layer[0]?.price??Infinity);
  if(floor>budget)return;
  let coverage=0,shortage=0,estimate=0,affinity=0;
  for(const c of categories){const q=target[c],rows=g[c];if(!q)continue;coverage+=Math.min(1,size[c]/q);shortage+=Math.max(0,q-size[c]);estimate+=rows.slice(0,q).reduce((n,p)=>n+p.price,0);const a=stores.flatMap(s=>s.affinity[c]).sort((a,b)=>b.w-a.w).slice(0,6);affinity+=a.length?a.reduce((n,x)=>n+x.w+E.tasteAdjustment(x.p,taste,prefs),0)/a.length:0}
  const capacity=categories.reduce((n,c)=>n+Math.log1p(Math.min(60,size[c]))* (target[c]?1:.1),0);
  const penalty=estimate>budget?(estimate/budget-1)*25:0;
  combos.push({hosts:stores.map(s=>s.host),score:coverage*20-shortage*9+capacity*1.6+affinity*.45-penalty+stores.length*.6,stores})
 }
 for(let i=0;i<profiles.length;i++){score([profiles[i]]);for(let j=i+1;j<profiles.length;j++){score([profiles[i],profiles[j]]);for(let k=j+1;k<profiles.length;k++)score([profiles[i],profiles[j],profiles[k]])}yield {fraction:.55+.15*(i+1)/profiles.length,phase:'combinations'}}
 combos.sort((a,b)=>b.score-a.score);
 // Confirm a compatible foundation from each shortlisted combination; never mistake cheap incompatible items for a valid look.
 const out=[],shortlist=combos.slice(0,48),classificationCache=new WeakMap(),maxResults=Math.max(1,Number(options.maxResults)||48);let checked=0;for(const c of shortlist){const rows=['top','bottom','layer'].flatMap(k=>c.stores.flatMap(s=>s.groups[k]));const min=E.minimumOutfitPrice(rows,season,prefs,classificationCache);if(min!==null&&min<=budget)out.push({hosts:c.hosts,score:c.score,minimum:min});yield {fraction:.7+.3*++checked/Math.max(1,shortlist.length),phase:'compatibility'};if(out.length>=maxResults)break}yield {fraction:1,phase:'compatibility'}
 return out
}
function rank(snapshots,options){const iterator=rankSteps(snapshots,options);let step;do{step=iterator.next()}while(!step.done);return step.value}
async function rankAsync(snapshots,options,onProgress=()=>{}){
 const iterator=rankSteps(snapshots,options);let step;
 do{step=iterator.next();if(!step.done){onProgress(step.value);await new Promise(r=>setTimeout(r,0))}}while(!step.done);
 return step.value
}
return {rank,rankAsync};
});
