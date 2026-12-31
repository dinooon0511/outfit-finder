'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),E=require('../engine.js');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8')),records=read('rc3/matched-records.json'),map=new Map(records.map(r=>[r.url,r])),matches=[],seen=new Set();
const counts=read('catalog-counts.json').counts;
for(const store of Object.keys(counts)){
 const m=read('catalogs/'+store+'.json');
 for(const file of m.parts||[store+'.json'])for(const p of read('catalogs/'+file).products||[]){
  const r=map.get(p.url);if(!r||seen.has(p.url)||p.available===false||E.excludedAudience(p))continue;
  const c=E.classify(p);
  if(!c||c.category!==r.category||r.image!==p.image||!/^[a-f0-9]{64}$/.test(r.sha256)||!Array.isArray(r.scores)||r.scores.length!==3||!r.scores.every(x=>Number.isFinite(x)&&x>=0&&x<=100)||!Number.isFinite(r.risk)||r.risk<0||r.risk>1)continue;
  seen.add(p.url);matches.push({url:r.url,image:r.image,category:r.category,sha256:r.sha256,scores:r.scores.map(x=>Math.round(x*100)/100),risk:Math.round(r.risk*1000)/1000,store});
 }
}
assert(matches.length>=500);
const result={schema:1,version:'v9-rc3',beta:true,sourceRun:52979473146,sourceAt:'2026-12-31T13:18:53Z',records:matches};
fs.writeFileSync('visual-beta-records.json',JSON.stringify(result));for(const name of ['engine-v9.js','visual-runtime-v9.js'])fs.copyFileSync('rc3/'+name,name);
console.log('V9_BETA_DATA',JSON.stringify({matched:matches.length,stores:matches.reduce((a,r)=>(a[r.store]=(a[r.store]||0)+1,a),{}),bytes:fs.statSync('visual-beta-records.json').size}));
