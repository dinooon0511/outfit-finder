importScripts('./engine.js?v=stylist24-neck1','./capsule-engine.js?v=stylist24-neck1');
self.onmessage=({data:{fitProfile,mine=[],rows=[],period='any',cap=20000,locks=[],caps=false,occasion='everyday',count=10,task='generate',outfit,index,anchor,preferences,previous=[]}})=>{
 try{
 setStylistProfile(fitProfile);
 for(const p of mine)privateRows.add(p);
 const pool=mine.concat(rows),style=occasion==='office'?'classic':occasion==='date'?'minimal':'auto';
 preferences={...preferences,includeShoes:preferences?.includeShoes??(outfit?.includeShoes!==false)};
 const cfg={count,season:period,budget:cap,locked:locks,maxMs:2500,limit:1,preferences,previous};
 let options=[];
 if(task==='replace'){
   options=caps?CapsuleEngine.capsuleReplacements(pool,outfit,outfit.items[index].url,cfg).map(x=>x.capsule):replacements(pool,outfit,index,style,cap,period,0,preferences).map(x=>x.outfit);
 }else if(task==='recommend'){
   // Use the same outfit rules as normal generation. Count unique valid combinations;
   // if shoes are not part of this wardrobe, check clothing without them.
   const owned=mine.find(q=>q.url===anchor?.url),p=owned||classify(anchor);
   if(!p)throw Error('Не удалось определить категорию вещи');
   const unique=[...new Map(mine.filter(q=>q.url!==p.url).map(q=>[q.url,q])).values()];
   const includeShoes=p.category==='shoe'||(preferences.includeShoes!==false&&unique.some(q=>q.category==='shoe'));
   const prefs={...preferences,includeShoes},eligible=unique.filter(q=>q.category!==p.category&&(includeShoes||q.category!=='shoe'));
   const groups=Object.fromEntries(['top','layer','outer','bottom','shoe'].map(k=>[k,eligible.filter(x=>x.category===k&&seasonAllows(x,period)&&preferenceAllowed(x,normalizePreferences(prefs)))]));
   const similar=unique.filter(q=>q.category===p.category&&q.subtype===p.subtype&&q.color_family===p.color_family&&p.color_family!=='unknown').map(q=>q.url);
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
   const partners=full.size?fullPartners:partialPartners,score=eligible.length?Math.round(partners.size/eligible.length*100):0;
   const missing=Object.entries(groups).filter(([k,v])=>k!==p.category&&!v.length&&(k==='bottom'||k==='top'&&!groups.layer.length||period==='winter'&&['layer','outer'].includes(k)||includeShoes&&k==='shoe'||period==='mid'&&k==='layer')).map(([k])=>k);
   self.postMessage({options:full.size?fullOptions:partialOptions,count:full.size,partialCount:partial.size,partners:[...partners],eligibleCount:eligible.length,score,similar,includeShoes,truncated,missing,anchorSeason:seasonAllows(p,period)});return
 }else if(task==='complete'){
   const old=outfit.items.map(p=>classify(p)||p),missing=(outfit.missing||['shoe']).filter(k=>preferences.includeShoes||k!=='shoe');
   const group=Object.fromEntries(['top','layer','outer','bottom','shoe'].map(k=>[k,pool.map(classify).filter(p=>p&&p.category===k&&seasonAllows(p,period))]));
   const category=missing.find(k=>!old.some(p=>p.category===k));
   if(category)options=(group[category]||[]).map(p=>evaluate(old.concat(p),'auto',period,cap,preferences)).filter(Boolean).sort((a,b)=>b.styleScore-a.styleScore).slice(0,12).map(o=>outfitDetails(o,seasonalMinimums(group,period),period,cap,preferences.includeShoes));
 }else if(caps){
   const r=CapsuleEngine.generateCapsules(pool,cfg);options=r.capsules.length?r.capsules:r.fallback?.items?.length?[r.fallback]:[];
 }else options=generate(pool,style,cap,period,previous,locks,0,preferences);
 if(mine.length)options=options.filter(o=>o.items.some(p=>p.personal));
 self.postMessage({options:options.map(o=>({...o,capsule:caps,locked:locks,config:{period,cap,count,occasion}}))})
 }catch(e){self.postMessage({error:e.message})}
};
