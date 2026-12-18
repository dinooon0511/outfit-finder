importScripts('./engine.js','./capsule-engine.js');
self.onmessage=({data:{mine,rows,period,cap,locks,caps,occasion}})=>{
 for(const p of mine)privateRows.add(p);
 const pool=mine.concat(rows);
 const options=caps?CapsuleEngine.generateCapsules(pool,{count:6,season:period,budget:cap,locked:locks,maxMs:1600,limit:1}).capsules:generate(pool,occasion==='office'?'classic':occasion==='date'?'minimal':'auto',cap,period,[],locks,0);
 self.postMessage(options.filter(o=>o.items.some(p=>p.personal)).map(o=>({items:o.items,complete:o.complete,capsule:caps})))
};
