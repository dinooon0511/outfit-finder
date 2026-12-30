importScripts('./engine.js?v=stylist29-1','./auto-brands.js?v=clothing-ux-1');
self.onmessage=async({data})=>{try{
 setStylistProfile(data.fitProfile);
 const progress=value=>self.postMessage({progress:value});
 const result=data.task==='minimum'?minimumOutfitPrice(data.rows,data.season,data.preferences):data.task==='rank'?await AutoBrands.rankAsync(data.snapshots,data.options,progress):data.task==='generate'?generate(data.rows,...data.args,progress):null;
 self.postMessage({result});
}catch(err){self.postMessage({error:String(err?.message||err)})}};
