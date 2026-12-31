'use strict';
// Reconcile the frozen mass artifact with the current production catalog. Fail closed.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib'),assert=require('node:assert/strict'),E=require('../engine.js');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8')),sha=s=>crypto.createHash('sha256').update(s).digest('hex'),ROOT='visual-v9-mass',MODEL='v75-fast:75de2d55ec2d0b4efc50b3e9ad70dba96a7b2fa2:62c08d0bc8a20ac71148e514c02eee184ce91c319e3392c622d976f9c95c7b97',RUN=52986881199,VERSION='v9-rc3-mass1';
const p=read('mass/catalog-progress.json'),s=read('mass/summary.json');
assert.equal(p.sourceCommit,'9b97ba4763df4cc08e016100b6fa9e739d811e6a');assert.equal(p.model,MODEL);assert.equal(p.releaseAllowed,false);
assert.equal(s.processed,17252);assert.equal(s.eligible,17491);assert.equal(p.records.length,s.processed);assert.equal(s.missingShards.length,0);
const roundEven=x=>{const lo=Math.floor(x);return x-lo===.5?lo+(lo%2):Math.round(x)};
const sources=new Map(),ids=new Set(),sidecars=new Map(),groups=new Map(),matched=new Set(),names=Object.keys(read('catalog-counts.json').counts),now=Date.now();
for(const r of p.records){
 assert.equal(r.status,'processed');assert.equal(r.id,sha(r.url).slice(0,20));assert(!ids.has(r.id)&&!sources.has(r.url));ids.add(r.id);sources.set(r.url,r);
 assert.equal(new URL(r.url).hostname,r.store);assert(r.image.startsWith('https://')&&/^[a-f0-9]{64}$/.test(r.sha256));assert(['top','bottom','layer','outer'].includes(r.category));
 assert(r.scores.length===3&&r.scores.every(x=>Number.isFinite(x)&&x>=0&&x<=100)&&Number.isFinite(r.risk)&&r.risk>=0&&r.risk<=1);
 assert(Number.isFinite(r.verifiedAt)&&now-r.verifiedAt*1000>=-300000&&now-r.verifiedAt*1000<=7*864e5);
 if(!sidecars.has(r.store)){const d=read('mass/sidecars/'+r.store+'.json');assert.equal(d.model,MODEL);assert.equal(d.sourceCommit,p.sourceCommit);assert.equal(d.releaseAllowed,false);sidecars.set(r.store,d.rows)}
 const expected=[sha(r.image).slice(0,32),r.sha256,r.category,r.scores.map(roundEven),roundEven(r.risk*1000),roundEven(r.verifiedAt)];
 assert.deepEqual(sidecars.get(r.store)[r.id],expected);
}
assert.equal([...sidecars.values()].reduce((n,r)=>n+Object.keys(r).length,0),17252);
const mismatch=[];
for(const store of names){
 const m=read('catalogs/'+store+'.json');
 for(const file of m.parts||[store+'.json'])for(const item of read('catalogs/'+file).products||[]){
  const r=sources.get(item.url);if(!r||matched.has(item.url))continue;
  const c=E.classify(item);
  if(r.store!==store||item.available===false||E.excludedAudience(item)||!c||c.category!==r.category||item.image!==r.image){mismatch.push(r.id);continue}
  matched.add(r.url);
  if(!groups.has(store))groups.set(store,[]);
  groups.get(store).push([r.url,r.image,r.category,r.scores,r.risk,r.sha256,Math.round(r.verifiedAt)]);
 }
}
assert.equal(matched.size,17252,'catalog changed; review unmatched records before release');
fs.mkdirSync(ROOT,{recursive:true});
const manifest={schema:2,version:VERSION,model:MODEL,sourceRun:RUN,beta:true,total:matched.size,stores:{}};let bytes=0,gzip=0;
for(const [store,records] of [...groups].sort(([a],[b])=>a.localeCompare(b))){
 const file=store+'.json',buf=Buffer.from(JSON.stringify({schema:2,version:VERSION,model:MODEL,sourceRun:RUN,store,records}));
 fs.writeFileSync(path.join(ROOT,file),buf);bytes+=buf.length;gzip+=zlib.gzipSync(buf).length;manifest.stores[store]={file,count:records.length};
}
fs.writeFileSync(path.join(ROOT,'manifest.json'),JSON.stringify(manifest));console.log('V9_MASS_MATERIALIZED',JSON.stringify({records:matched.size,stores:groups.size,bytes,gzipBytes:gzip,mismatch:mismatch.length,sourceRun:RUN}));
