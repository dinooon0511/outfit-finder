importScripts('./engine-v9.js','./visual-runtime-v9.js','./visual-staging-v9.js','./capsule-engine.js');
self.onmessage=async({data})=>{try{
 setStylistProfile(data.fitProfile);const {rows,opts,operation,capsule,itemUrl}=data;
 let result;
 if(operation==='replace')result=CapsuleEngine.capsuleReplacements(rows,capsule,itemUrl,opts);
 else if(operation==='rebuild')result=CapsuleEngine.rebuildCapsule(rows,capsule,opts);
 else{
  const base=CapsuleEngine.generateCapsules(rows,opts),rt=await PCLOVisualStaging.runtime(rows,data.visual),pick=rt.capsule(base,opts);
  // Preserve root metadata and original candidate list; no duplicate candidate.
  const key=c=>(c?.items||[]).map(p=>p.url).sort().join('|');
  result=pick.changed?{...base,...pick.chosen,capsules:[pick.chosen,...(base.capsules||[]).filter(c=>key(c)!==key(pick.chosen))]}:base;
 }
 self.postMessage({result});
}catch(err){self.postMessage({error:String(err?.message||err)})}};
