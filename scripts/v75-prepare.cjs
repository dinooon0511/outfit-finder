'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict'),E=require('../engine.js');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),hash=x=>crypto.createHash('sha256').update(x).digest('hex'),id=x=>hash(x).slice(0,20);
const prior=[...fs.readFileSync('previous/predictions.jsonl','utf8').trim().split('\n').map(JSON.parse),...read('baseline/manifest.json')];
const pu=new Set(prior.map(p=>p.url)),pi=new Set(prior.map(p=>p.image));
const counts={bottom:200,layer:150,top:75,outer:75},pools=Object.fromEntries(Object.keys(counts).map(c=>[c,new Map()])),seen=new Set(),images=new Set(),allK=[],neutralShoes=new Map();
const unsupported=p=>/термобель|нательн|пижам|кальсон|трусы|боксеры|бельев|детск|женск/i.test(p.name||'');
const priorKnown=p=>pu.has(p.url)||pi.has(p.image);
const row=(p,c,store)=>({id:id(p.url),url:p.url,image:typeof p.image==='string'?p.image:'',name:p.name,category:c,store,prior_seen:priorKnown(p)});
for(const file of read('catalogs/stockmann.ru.json').parts){
 for(const p of read('catalogs/'+file).products||[]){
  if(p.available===false||typeof p.url!=='string'||seen.has(p.url)||E.excludedAudience(p))continue;seen.add(p.url);
  const c=E.classify(p);if(!c)continue;
  if(c.category==='shoe'&&c.price<=25000){const k=c.subtype+'|'+c.color_family+'|'+Number(E.facts26(c).warm);const q=neutralShoes.get(k);if(!q||c.price<q.price)neutralShoes.set(k,c);continue;}
  if(!(c.category in counts)||unsupported(p)||typeof p.image!=='string'||!p.image.startsWith('https://')||priorKnown(p)||images.has(p.image))continue;images.add(p.image);
  const brand=String(p.brand||p.manufacturer||'unknown');const m=pools[c.category];if(!m.has(brand))m.set(brand,[]);m.get(brand).push(row(p,c.category,'stockmann.ru'));
 }
}
const stock=[];
for(const [c,n] of Object.entries(counts)){
 const m=pools[c];for(const a of m.values())a.sort((a,b)=>hash('v75:'+a.url).localeCompare(hash('v75:'+b.url)));const keys=[...m.keys()].sort((a,b)=>hash('v75:'+a).localeCompare(hash('v75:'+b)));
 let got=0;while(got<n){let before=got;for(const k of keys){if(got>=n)break;const a=m.get(k);if(a.length){stock.push(a.pop());got++}}if(got===before)throw Error('insufficient fresh '+c)}
}
for(const p of read('catalogs/kanzler-style.ru.json').products||[]){
 assert(typeof p.url==='string');const c=E.classify(p);
 const category=p.available===false?'unavailable':E.excludedAudience(p)||unsupported(p)?'unsupported':c&&c.category in counts?c.category:c?.category==='shoe'?'shoe':'unsupported';
 allK.push(row(p,category,'kanzler-style.ru'));
}
assert.equal(stock.length,500);assert.equal(new Set([...stock,...allK].map(p=>p.id)).size,stock.length+allK.length);
const cohort=[...stock,...allK].sort((a,b)=>hash('shard:'+a.id).localeCompare(hash('shard:'+b.id)));
fs.mkdirSync('v75-prepared',{recursive:true});fs.writeFileSync('v75-prepared/manifest.json',JSON.stringify(cohort,null,2));fs.writeFileSync('v75-prepared/shoes.json',JSON.stringify([...neutralShoes.values()]));
console.log('V75_PLAN',JSON.stringify({stock:stock.length,kanzler:allK.length,kanzlerCategories:allK.reduce((m,p)=>(m[p.category]=(m[p.category]||0)+1,m),{}),stockCategories:counts,shoes:neutralShoes.size,total:cohort.length}));
