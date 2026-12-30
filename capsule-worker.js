importScripts('./engine.js?v=selection-20261230','./capsule-engine.js?v=capsule-editorial-2');
self.onmessage=event=>{try{setStylistProfile(event.data.fitProfile);const {rows,opts,operation,capsule,itemUrl}=event.data;const result=operation==='replace'?CapsuleEngine.capsuleReplacements(rows,capsule,itemUrl,opts):operation==='rebuild'?CapsuleEngine.rebuildCapsule(rows,capsule,opts):CapsuleEngine.generateCapsules(rows,opts);self.postMessage({result})}catch(err){self.postMessage({error:String(err?.message||err)})}};

