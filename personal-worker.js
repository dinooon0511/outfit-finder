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
   // Enumerate a bounded, reproducible subset of complete outfits containing the candidate.
   const p=classify(anchor), groups=Object.fromEntries(['top','layer','outer','bottom','shoe'].map(k=>[k,mine.filter(x=>x.category===k&&seasonAllows(x,period))]));
   const patterns=[['top','bottom','shoe'],['layer','bottom','shoe'],['top','layer','bottom','shoe']].map(a=>a.filter(k=>preferences.includeShoes||k!=='shoe'));
   if(period!=='summer')patterns.push(...patterns.map(a=>[...a,'outer']));
   const seen=new Set(),partners=new Set();let examined=0,truncated=false;
   for(const pattern of patterns){
    if(!p||!pattern.includes(p.category)||period==='winter'&&!pattern.includes('outer'))continue;
    const walk=(i,arr)=>{
      if(examined>=12000){truncated=true;return}
      if(i===pattern.length){examined++;const o=evaluate(arr,'auto',period,cap,preferences);if(!o||!outfitDetails(o,{},period,cap,preferences.includeShoes).complete||seen.has(outfitKey(arr)))return;seen.add(outfitKey(arr));for(const q of arr)if(q.url!==p.url)partners.add(q.url);if(options.length<5)options.push(o);return}
      const choices=pattern[i]===p.category?[p]:groups[pattern[i]];
      for(const q of choices){if(examined>=12000){truncated=true;break}walk(i+1,arr.concat(q))}
    };walk(0,[])
   }
   self.postMessage({options,count:seen.size,partners:[...partners],truncated});return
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
