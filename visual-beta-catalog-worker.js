importScripts('./engine-v9.js','./visual-runtime-v9.js','./visual-beta-data.js');
self.onmessage=async({data})=>{try{
 setStylistProfile(data.fitProfile);
 const progress=value=>self.postMessage({progress:value});
 const {rt,meta}=await PCLOVisualBetaData.runtime(data.rows);
 const [style,budget,season,previous,locked,minBudget,preferences,taste]=data.args||[];
 const result=generate(data.rows,style,budget,season,previous,locked,minBudget,preferences,taste,progress,rt);
 if(rt.active){meta.strategy='v9.1';meta.changed=rt.editorialReport?.changed??0;meta.guard=rt.editorialReport?.strategy||'reference';meta.reviewed=result.filter(o=>o.visualEditorial?.version==='9.1').length;}
 self.postMessage({result,visualBeta:meta});
}catch(err){self.postMessage({error:String(err?.message||err)})}};
