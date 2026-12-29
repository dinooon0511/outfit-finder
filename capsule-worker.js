importScripts('./engine.js?v=stylist25-editorial1','./capsule-engine.js?v=stylist25-editorial1');
self.onmessage=event=>{try{setStylistProfile(event.data.fitProfile);const {rows,opts,operation,capsule,itemUrl}=event.data;const result=operation==='replace'?CapsuleEngine.capsuleReplacements(rows,capsule,itemUrl,opts):operation==='rebuild'?CapsuleEngine.rebuildCapsule(rows,capsule,opts):CapsuleEngine.generateCapsules(rows,opts);self.postMessage({result})}catch(err){self.postMessage({error:String(err?.message||err)})}};

