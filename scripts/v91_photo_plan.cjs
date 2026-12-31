'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),E=require('../engine.js');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8')),sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const cats={shoe:120,bottom:60,top:25,layer:25,outer:20},groups={},seen=new Set(),photos=new Set();
for(const store of Object.keys(read('live/catalog-counts.json').counts)){
 const m=read('live/catalogs/'+store+'.json');
 for(const f of m.parts||[store+'.json'])for(const p of read('live/catalogs/'+f).products||[]){
  if(!p||p.available===false||E.excludedAudience(p)||typeof p.image!=='string'||!p.image.startsWith('https://')||seen.has(p.url)||photos.has(p.image))continue;
  const c=E.classify(p);if(!c||!cats[c.category])continue;
  seen.add(p.url);photos.add(p.image);
  const h=new URL(p.image).hostname;if(h==='www.finn-flare.ru'||h.endsWith('finn-flare.ru'))continue;
  const r={id:sha(p.url).slice(0,20),url:p.url,image:p.image,store,category:c.category,subtype:c.subtype,name:p.name};
  ((groups[c.category]??={})[store]??=[]).push(r);
 }
}
const rows=[];
for(const [cat,n] of Object.entries(cats)){
 const pools=Object.values(groups[cat]||{});for(const pool of pools)pool.sort((a,b)=>sha('v91'+a.id).localeCompare(sha('v91'+b.id)));
 let selected=0;while(selected<n&&pools.some(a=>a.length)){for(const a of pools){if(!a.length||selected>=n)continue;rows.push(a.pop());selected++}}
}
fs.mkdirSync('v91-pilot',{recursive:true});fs.writeFileSync('v91-pilot/plan.json',JSON.stringify(rows));console.log('V91_PILOT_PLAN',JSON.stringify({total:rows.length,categories:rows.reduce((a,x)=>(a[x.category]=(a[x.category]||0)+1,a),{})}));
