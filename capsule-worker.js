importScripts('./engine.js?v=smart142','./capsule-engine.js?v=smart142');
self.onmessage=event=>{try{const {rows,opts}=event.data;self.postMessage({result:CapsuleEngine.generateCapsules(rows,opts)})}catch(err){self.postMessage({error:String(err?.message||err)})}};
