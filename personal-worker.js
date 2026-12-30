importScripts('./engine.js?v=stylist29-1','./capsule-engine.js?v=capsule-editorial-2');
self.onmessage=({data:{fitProfile,mine=[],rows=[],period='any',cap=20000,locks=[],caps=false,occasion='everyday',count=10,task='generate',outfit,index,anchor,preferences,previous=[]}})=>{
 try{
 setStylistProfile(fitProfile);
 for(const p of mine)privateRows.add(p);
 const pool=mine.concat(rows),style=['office','meeting'].includes(occasion)?'classic':['date','restaurant'].includes(occasion)?'minimal':'auto';
 // Fresh anchor selections must be category-unique. Editing/rebuilding an existing
 // capsule is different: its locked alternatives can share a category.
 if(task==='generate'&&!outfit){
  const selected=[...new Set(locks)].map(url=>pool.find(p=>p.url===url)).map(p=>p&&classify(p));
  if(selected.some(p=>!p?.category)||new Set(selected.map(p=>p.category)).size!==selected.length)throw Error('Выбери по одной вещи каждой категории.');
 }
 const occasionDirection={office:'smart',meeting:'classic',date:'smart',restaurant:'smart',event:'smart',walk:'casual',travel:'casual',university:'casual',weekend:'casual'};
 const hasShoes=pool.some(p=>p.category==='shoe')||pool.some(p=>classify(p)?.category==='shoe'),lockedShoe=locks.some(url=>{const p=pool.find(q=>q.url===url);return p&&(p.category==='shoe'||classify(p)?.category==='shoe')});
 preferences={...preferences,includeShoes:lockedShoe||(!mine.length||hasShoes)&&(preferences?.includeShoes??(outfit?.includeShoes!==false)),direction:preferences?.direction&&preferences.direction!=='auto'?preferences.direction:occasionDirection[occasion]||'auto'};

 const cfg={count,season:period,budget:cap,locked:locks,maxMs:task==='generate'&&caps?4500:2500,limit:1,preferences,previous,requirePersonal:mine.length>0,classificationCache:new WeakMap()};
 let options=[],diagnostics;
 if(task==='replace'){
   options=caps?CapsuleEngine.capsuleReplacements(pool,outfit,outfit.items[index].url,cfg).map(x=>x.capsule):replacements(pool,outfit,index,style,cap,period,0,preferences).map(x=>x.outfit);
 }else if(task==='recommend'){
   // Use the same outfit rules as normal generation. Count unique valid combinations;
   // if shoes are not part of this wardrobe, check clothing without them.
   const owned=mine.find(q=>q.url===anchor?.url);let p=owned||classify(anchor);
   if(p?.subtype==='turtleneck'&&p.category==='top'){p={...p,category:'layer',neckline:'high',standalone:true};}
   setStylistProfile({}); // Compatibility measures clothing, not the user's saved fit or preferred aesthetic.
   if(!p)throw Error('Не удалось определить категорию вещи');
   const unique=[...new Map(mine.filter(q=>q.url!==p.url).map(q=>[q.url,q])).values()];
   const includeShoes=p.category==='shoe'||(preferences.includeShoes!==false&&unique.some(q=>q.category==='shoe'));
   const prefs=normalizePreferences({direction:'auto',includeShoes}),eligible=unique.filter(q=>q.category!==p.category&&(includeShoes||q.category!=='shoe')&&seasonAllows(q,period));
   const groups=Object.fromEntries(['top','layer','outer','bottom','shoe'].map(k=>[k,eligible.filter(x=>x.category===k&&seasonAllows(x,period)&&preferenceAllowed(x,normalizePreferences(prefs)))]));
   const similar=mine.filter(q=>q.url===p.url||q.category===p.category&&q.subtype===p.subtype&&q.color_family===p.color_family&&p.color_family!=='unknown').map(q=>q.url);
   const full=new Set(),partial=new Set(),fullPartners=new Set(),partialPartners=new Set(),fullOptions=[],partialOptions=[];
   const effectiveCap=Math.max(1,Math.round(Number(p.price)*100)/100);
   const patterns=[];
   for(const base of [['top','bottom'],['layer','bottom'],['top','layer','bottom']]){
    for(const outer of period==='summer'?[false]:[false,true])for(const shoe of includeShoes?[false,true]:[false]){
     const pattern=[...base,...(outer?['outer']:[]),...(shoe?['shoe']:[])];
     if(pattern.includes(p.category))patterns.push(pattern)
    }
   }
   // Search complete templates first, then useful incomplete foundations.
   patterns.sort((a,b)=>{const priority=x=>Number(!includeShoes||x.includes('shoe'))+Number(period!=='winter'||x.includes('outer')&&x.includes('layer'))+Number(period!=='mid'||x.includes('layer'));return priority(b)-priority(a)||a.length-b.length});
   let examined=0,truncated=false;
   const mins=seasonalMinimums(groups,period),limit=24;
   function keep(list,o){list.push(o);list.sort((a,b)=>(b.styleScore??b.score)-(a.styleScore??a.score));if(list.length>limit)list.pop()}
   if(seasonAllows(p,period)&&preferenceAllowed(p,normalizePreferences(prefs)))for(const pattern of patterns){
    if(pattern.some(k=>k!==p.category&&!groups[k].length))continue;
    function walk(i,arr){
     if(examined>=12000){truncated=true;return}
     if(i===pattern.length){
      examined++;const ev=evaluate(arr,'auto',period,effectiveCap,prefs);if(!ev)return;
      const o=outfitDetails(ev,mins,period,effectiveCap,includeShoes),key=outfitKey(arr),seen=o.complete?full:partial,partners=o.complete?fullPartners:partialPartners;
      if(seen.has(key))return;seen.add(key);for(const q of arr)if(q.url!==p.url)partners.add(q.url);keep(o.complete?fullOptions:partialOptions,o);return
     }
     for(const q of pattern[i]===p.category?[p]:groups[pattern[i]]){walk(i+1,arr.concat(q));if(truncated)break}
    }walk(0,[]);if(truncated)break
   }
   // A wardrobe can contain individual compatible pieces even before a complete outfit exists.
   // Score only complementary seasonal categories, never duplicates or a user's optional style filter.
   const partners=new Set([...fullPartners,...partialPartners]),quality=new Map();
   const anchorSeason=seasonAllows(p,period);
   if(anchorSeason)for(const q of eligible){
    const pair=[p,q],colors=new Set(pair.flatMap(x=>x.colors?.length?x.colors:x.color_family==='unknown'?[]:[x.color_family]));
    const palette=paletteTraits(pair,colors);if(colors.size>3||!palette.ok||!layeringAllowed(pair))continue;
    const types=new Set(pair.map(x=>x.subtype)),cats=new Set(pair.map(x=>x.category));
    if(types.has('jogger')&&['leather_shoe','tailored','blazer','coat','shirt'].some(x=>types.has(x)))continue;
    if(types.has('shirt')&&pair.some(x=>x.category==='layer'&&(x.neckline==='high'||x.subtype==='turtleneck')))continue;
    if(cats.has('bottom')&&(cats.has('top')||cats.has('layer'))&&!evaluate(pair,'auto',period,effectiveCap,prefs))continue;
    const formality=Math.abs((p.formality??2)-(q.formality??2));
    // Neutral or harmonious colours and coherent formality are a strong match.
    let value=palette.score<0?.72:1;
    if(formality>=3)value*=.75;
    if(pair.some(x=>x.color_family==='unknown'))value*=.65;
    if(pair.every(x=>guide(x).loud))value*=.65;
    partners.add(q.url);quality.set(q.url,value)
   }
   for(const url of [...fullPartners,...partialPartners]){
    // A validated ensemble is positive evidence even if an isolated pair would need an extra layer.
    const q=eligible.find(x=>x.url===url);if(q)quality.set(url,Math.max(quality.get(url)||0,q.color_family==='unknown'||p.color_family==='unknown'?.65:.85))
   }
   const score=eligible.length&&anchorSeason?Math.round([...quality.values()].reduce((a,b)=>a+b,0)/eligible.length*100):0;
   const missing=Object.entries(groups).filter(([k,v])=>k!==p.category&&!v.length&&(k==='bottom'||k==='top'&&!groups.layer.length||period==='winter'&&['layer','outer'].includes(k)||includeShoes&&k==='shoe'||period==='mid'&&k==='layer')).map(([k])=>k);
   self.postMessage({options:full.size?fullOptions:partialOptions,count:full.size,partialCount:partial.size,partners:[...partners],eligibleCount:eligible.length,score,similar,includeShoes,truncated,missing,anchorSeason:seasonAllows(p,period)});return
 }else if(task==='complete'){
   const old=outfit.items.map(p=>classify(p)||p),missing=(outfit.missing||['shoe']).filter(k=>preferences.includeShoes||k!=='shoe');
   const group=Object.fromEntries(['top','layer','outer','bottom','shoe'].map(k=>[k,pool.map(classify).filter(p=>p&&p.category===k&&seasonAllows(p,period))]));
   const category=missing.find(k=>!old.some(p=>p.category===k));
   if(category)options=(group[category]||[]).map(p=>evaluate(old.concat(p),'auto',period,cap,preferences)).filter(Boolean).sort((a,b)=>b.styleScore-a.styleScore).slice(0,12).map(o=>outfitDetails(o,seasonalMinimums(group,period),period,cap,preferences.includeShoes));
 }else if(caps){
   let r=CapsuleEngine.generateCapsules(pool,cfg),relaxed=false;
   // Match the outfit workflow: retry with broader style preferences, never remove locks,
   // exceed the budget, ignore season or weaken garment compatibility rules.
   if(!r.capsules.length&&preferences.direction!=='auto'&&!r.diagnostics?.lockedIssues?.some(x=>x.reason==='season'||x.reason==='classification')){
    const retry=CapsuleEngine.generateCapsules(pool,{...cfg,maxMs:3500,preferences:{...preferences,direction:'auto'}});
    if(retry.capsules.length||(!r.fallback&&retry.fallback)||(retry.fallback?.actualCount||0)>(r.fallback?.actualCount||0)){r=retry;relaxed=true}
   }
   diagnostics={reason:r.reason,...r.diagnostics};
   options=(r.capsules.length?r.capsules:r.fallback?.items?.length?[r.fallback]:[]).map(o=>relaxed?{...o,relaxedStyle:true}:o);
 }else{
   const distinct=[...new Set(locks)],locked=distinct.map(url=>pool.find(p=>p.url===url)).map(p=>p&&classify(p));
   if(locked.some(p=>!p)||new Set(locked.map(p=>p.category)).size!==locked.length)throw Error('Выбери не более одной вещи каждой категории.');
   locks=distinct;
   const keepMine=list=>mine.length?list.filter(o=>o.items.some(p=>p.personal)):list;
   options=keepMine(generate(pool,style,cap,period,previous,locks,0,preferences));
   // Occasions and profile directions are preferences, not absolute bans on user-selected garments.
   // Keep all engine constraints on seasons, categories, proportions, palettes and layering.
   if(mine.length&&!options.length&&(style!=='auto'||preferences.direction!=='auto')){
    const fallback={...preferences,direction:'auto'};
    options=keepMine(generate(pool,'auto',cap,period,previous,locks,0,fallback)).map(o=>({...o,relaxedStyle:true}));
   }
 }
 if(mine.length)options=options.filter(o=>o.items.some(p=>p.personal));
 self.postMessage({diagnostics,options:options.map(o=>({...o,capsule:caps,locked:locks,config:{period,cap,count,occasion,temperature:preferences.temperature??null,direction:o.relaxedStyle?'auto':preferences.direction}}))})
 }catch(e){self.postMessage({error:e.message})}
};

