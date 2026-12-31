importScripts('./engine-v9.js','./visual-runtime-v9.js','./visual-staging-v9.js','./capsule-engine.js','./auto-brands.js');
self.onmessage=async({data})=>{try{
 setStylistProfile(data.fitProfile);
 const progress=value=>self.postMessage({progress:value});
 let result;
 if(data.task==='minimum')result=minimumOutfitPrice(data.rows,data.season,data.preferences);
 else if(data.task==='rank')result=await AutoBrands.rankAsync(data.snapshots,data.options,progress);
 else if(data.task==='generate'){
  const [style,budget,season,previous,locked,minBudget,preferences,taste]=data.args||[];
  const rt=await PCLOVisualStaging.runtime(data.rows,data.visual);
  result=generate(data.rows,style,budget,season,previous,locked,minBudget,preferences,taste,progress,rt);
 }else result=null;
 self.postMessage({result});
}catch(err){self.postMessage({error:String(err?.message||err)})}};
