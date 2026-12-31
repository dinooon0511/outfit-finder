'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
const E=require('../engine.js'),{explicitShoe}=require('./visual-passport-v8.cjs');
const root='live/catalogs',read=f=>JSON.parse(fs.readFileSync(f,'utf8')),sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const counts=read('live/catalog-counts.json').counts,rows=[],audit={},seen=new Set(),ids=new Set();
for(const store of Object.keys(counts).sort()){
 const manifest=read(path.join(root,store+'.json')),files=manifest.parts||[store+'.json'];
 const stat=audit[store]={expected:counts[store],raw:0,eligible:0,shoe:0,invalid:0,duplicate:0,mismatch:0,missingPhoto:0};
 for(const file of files)for(const p of read(path.join(root,file)).products||[]){
  stat.raw++;if(!p||typeof p.url!=='string'||p.available===false||E.excludedAudience(p)){stat.invalid++;continue}
  if(seen.has(p.url)){stat.duplicate++;continue}seen.add(p.url);
  const c=E.classify(p);if(!c){stat.invalid++;continue}
  if(explicitShoe(p)&&c.category!=='shoe'){stat.mismatch++;continue}
  if(c.category==='shoe'){stat.shoe++;continue}
  if(!['top','bottom','layer','outer'].includes(c.category)){stat.invalid++;continue}
  if(typeof p.image!=='string'||!p.image.startsWith('https://')){stat.missingPhoto++;continue}
  const id=sha(p.url).slice(0,20);if(ids.has(id))throw Error('product hash collision');ids.add(id);
  rows.push({id,url:p.url,image:p.image,name:p.name||'',category:c.category,store});stat.eligible++;
 }
}
// Stable store round-robin; one batch includes small brands before dominating large stores.
const groups=Object.fromEntries(Object.keys(audit).map(s=>[s,rows.filter(r=>r.store===s).sort((a,b)=>sha('v9catalog'+a.id).localeCompare(sha('v9catalog'+b.id)))]));
const ordered=[];let remaining=rows.length;while(remaining){for(const s of Object.keys(groups)){const r=groups[s].pop();if(r){ordered.push(r);remaining--}}}
const manifest={schema:1,sourceCommit:process.env.CATALOG_COMMIT,rows:ordered,audit};
fs.mkdirSync('v9-catalog',{recursive:true});fs.writeFileSync('v9-catalog/inventory.json',JSON.stringify(manifest));console.log('V9_CATALOG_INVENTORY',JSON.stringify({stores:Object.keys(audit).length,totalRaw:Object.values(audit).reduce((n,s)=>n+s.raw,0),eligible:rows.length,shoes:Object.values(audit).reduce((n,s)=>n+s.shoe,0),categoryMismatches:Object.values(audit).reduce((n,s)=>n+s.mismatch,0),missingPhoto:Object.values(audit).reduce((n,s)=>n+s.missingPhoto,0),audit}));
