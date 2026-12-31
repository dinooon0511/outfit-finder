importScripts('./engine-v9.js','./visual-runtime-v9.js','./visual-beta-data.js','./capsule-engine.js');
self.onmessage=async({data})=>{try{
 setStylistProfile(data.fitProfile);const {rows,opts}=data;
 const {rt,meta}=await PCLOVisualBetaData.runtime(rows),base=CapsuleEngine.generateCapsules(rows,opts),pick=visualCapsuleGuard91(base,rt.capsule(base,opts),opts,rt);
 const key=c=>(c?.items||[]).map(p=>p.url).sort().join('|');meta.changed=Number(!!pick.changed);
 const result=pick.changed?{...base,...pick.chosen,capsules:[pick.chosen,...(base.capsules||[]).filter(c=>key(c)!==key(pick.chosen))]}:base;
 self.postMessage({result,visualBeta:meta});
}catch(err){self.postMessage({error:String(err?.message||err)})}};
