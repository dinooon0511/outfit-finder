/* V9 mass beta: store-specific static ratings, exact URL/photo/category checks. */
(function(g){
 'use strict';
 const RUN=52986881199,VERSION='v9-rc3-mass1',MODEL='v75-fast:75de2d55ec2d0b4efc50b3e9ad70dba96a7b2fa2:62c08d0bc8a20ac71148e514c02eee184ce91c319e3392c622d976f9c95c7b97',MAX_AGE=7*864e5,ROOT='./visual-v9-mass/';
 const cats=new Set(['top','bottom','layer','outer']),host=url=>{try{return new URL(url).hostname.toLowerCase()}catch{return ''}};
 let manifestPromise=null;const loaded=new Map();
 function validTime(t,now){const age=now-t*1000;return Number.isFinite(t)&&age>=-300000&&age<=MAX_AGE}
 async function get(file,signal){const r=await fetch(ROOT+file,{cache:'no-cache',signal});if(!r.ok)throw Error('http');return r.json()}
 async function manifest(signal){
  if(!manifestPromise)manifestPromise=get('manifest.json',signal).then(m=>{
   if(m?.schema!==2||m.version!==VERSION||m.model!==MODEL||m.sourceRun!==RUN||m.beta!==true||!m.stores||typeof m.stores!=='object'||Object.keys(m.stores).length>30)throw Error('manifest');
   return m;
  }).catch(()=>null);
  return manifestPromise;
 }
 async function store(h,m,signal){
  if(!loaded.has(h))loaded.set(h,(async()=>{
   const def=m.stores[h];
   if(!def||!/^[a-z0-9.-]+$/.test(h)||def.file!==h+'.json'||!Number.isInteger(def.count)||def.count<1||def.count>18000)return null;
   const d=await get(def.file,signal);
   if(d.schema!==2||d.version!==VERSION||d.model!==MODEL||d.sourceRun!==RUN||d.store!==h||!Array.isArray(d.records)||d.records.length!==def.count)return null;
   const map=new Map(),conflicts=new Set();
   for(const p of d.records){
    if(!Array.isArray(p)||p.length!==7)continue;
    const [url,image,category,scores,risk,sha256,verifiedAt]=p;
    if(typeof url!=='string'||host(url)!==h||typeof image!=='string'||!image.startsWith('https://')||!cats.has(category)||!Array.isArray(scores)||scores.length!==3||!scores.every(x=>Number.isFinite(x)&&x>=0&&x<=100)||!Number.isFinite(risk)||risk<0||risk>1||!/^[a-f0-9]{64}$/.test(sha256)||!validTime(verifiedAt,Date.now()))continue;
    if(map.has(url)){map.delete(url);conflicts.add(url)}else if(!conflicts.has(url))map.set(url,{url,image,category,scores,risk,sha256,verifiedAt});
   }
   return map;
  })().catch(()=>null));
  return loaded.get(h);
 }
 async function runtime(rows){
  const meta={matched:0,total:0,changed:0,storesLoaded:0,storesUnavailable:0};
  const off=reason=>({rt:g.PCLOVisualV9.createRuntime([]),meta:{...meta,reason}});
  if(!Array.isArray(rows))return off('invalid_rows');
  const groups=new Map(),seen=new Set(),now=Date.now();
  for(const p of rows){
   if(!p||p.personal||typeof p.url!=='string'||seen.has(p.url))continue;seen.add(p.url);
   if(typeof p.image!=='string'||!p.image.startsWith('https://')||p.available===false)continue;
   const h=host(p.url);if(!h)continue;meta.total++;if(!groups.has(h))groups.set(h,[]);groups.get(h).push(p);
  }
  if(!groups.size)return off('no_matches');
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),6500),picked=[];
  try{
   const m=await manifest(ctl.signal);if(!m)return off('data_unavailable');
   const hosts=[...groups.keys()].filter(h=>Object.hasOwn(m.stores,h));
   meta.storesUnavailable=groups.size-hosts.length;
   let cursor=0;
   async function pull(){while(cursor<hosts.length&&!ctl.signal.aborted){
    const h=hosts[cursor++],map=await store(h,m,ctl.signal);
    if(!map){meta.storesUnavailable++;continue}
    meta.storesLoaded++;
    for(const p of groups.get(h)){
     // Exact catalog identity here; the existing rank.get also requires the final classified category.
     const r=map.get(p.url);if(r&&r.image===p.image&&validTime(r.verifiedAt,now))picked.push(r);
    }
   }}
   await Promise.all(Array.from({length:Math.min(4,hosts.length)},pull));meta.storesUnavailable+=hosts.length-cursor;
  }catch{return off('data_unavailable')}finally{clearTimeout(timer)}
  meta.matched=picked.length;if(!picked.length)return off('no_matches');
  const rt=g.PCLOVisualV9.createRuntime(picked,{mode:'research'}),choose=rt.chooseBatch;
  rt.chooseBatch=(base,shortlist,prefs)=>{const a=choose(base,shortlist,prefs);meta.changed=a.reduce((n,x,i)=>n+Number(x!==base[i]),0);return a};
  return {rt,meta};
 }
 g.PCLOVisualBetaData={runtime};
})(globalThis);
