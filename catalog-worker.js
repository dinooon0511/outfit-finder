importScripts('./engine.js?v=selection-20261230','./capsule-engine.js?v=base31','./auto-brands.js?v=selection-20261230');
self.onmessage=async({data})=>{try{
 setStylistProfile(data.fitProfile);
 const progress=value=>self.postMessage({progress:value});
 const result=data.task==='minimum'?minimumOutfitPrice(data.rows,data.season,data.preferences):data.task==='rank'?await AutoBrands.rankAsync(data.snapshots,data.options,progress):data.task==='generate'?generate(data.rows,...data.args,progress):null;
 self.postMessage({result});
}catch(err){self.postMessage({error:String(err?.message||err)})}};
