/* Worker-only cached research ratings. Missing or invalid data falls back. */
(function(g){
 'use strict';
 const VERSION='v9-rc3', MAX_AGE=7*864e5;
 let loading=null;
 async function load(){
  if(!loading)loading=(async()=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),3500);
   try{const r=await fetch('./visual-beta-records.json',{cache:'no-store',signal:c.signal});if(!r.ok)throw Error('http');const d=await r.json();const age=Date.now()-Date.parse(d.sourceAt);
    if(d.schema!==1||d.version!==VERSION||d.sourceRun!==52979473146||d.beta!==true||!Number.isFinite(age)||age< -300000||age>MAX_AGE||!Array.isArray(d.records)||d.records.length>2000)throw Error('schema');
    return d.records;
   }finally{clearTimeout(t)}
  })().catch(()=>null);
  return loading;
 }
 async function runtime(rows){
  const all=await load(),meta={matched:0,total:0,changed:0};
  const off=reason=>({rt:g.PCLOVisualV9.createRuntime([]),meta:{...meta,reason}});
  if(!all||!Array.isArray(rows))return off('data_unavailable');
  const index=new Map(),conflicts=new Set();
  for(const p of all){
   if(!p||typeof p.url!=='string'||typeof p.image!=='string'||!['top','bottom','layer','outer'].includes(p.category)||!Array.isArray(p.scores)||p.scores.length!==3||!p.scores.every(x=>Number.isFinite(x)&&x>=0&&x<=100)||!Number.isFinite(p.risk)||p.risk<0||p.risk>1||!/^[a-f0-9]{64}$/.test(p.sha256))continue;
   if(index.has(p.url)){index.delete(p.url);conflicts.add(p.url)}else if(!conflicts.has(p.url))index.set(p.url,p);
  }
  const picked=[],seen=new Set();
  for(const p of rows){
   if(!p||p.personal||typeof p.url!=='string'||seen.has(p.url))continue;seen.add(p.url);
   const c=g.classify(p);if(!c||!['top','bottom','layer','outer'].includes(c.category))continue;meta.total++;
   const r=index.get(p.url);if(r&&r.image===p.image&&r.category===c.category)picked.push(r);
  }
  meta.matched=picked.length;if(!picked.length)return off('no_matches');
  const rt=g.PCLOVisualV9.createRuntime(picked,{mode:'research'}),choose=rt.chooseBatch;
  rt.chooseBatch=(base,shortlist,prefs)=>{const a=choose(base,shortlist,prefs);meta.changed=a.reduce((n,x,i)=>n+Number(x!==base[i]),0);return a};
  return {rt,meta};
 }
 g.PCLOVisualBetaData={runtime};
})(globalThis);
