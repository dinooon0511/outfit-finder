/* P:CLO V9 isolated staging adapter; never enabled by default. */
(function(g){
 'use strict';
 const MODEL='v75-fast:75de2d55ec2d0b4efc50b3e9ad70dba96a7b2fa2:62c08d0bc8a20ac71148e514c02eee184ce91c319e3392c622d976f9c95c7b97';
 const SNAPSHOT='9b97ba4763df4cc08e016100b6fa9e739d811e6a';
 const hex=(s,n)=>typeof s==='string'&&s.length===n&&/^[0-9a-f]+$/.test(s);
 const hash=async s=>Array.from(new Uint8Array(await g.crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
 const off=()=>g.PCLOVisualV9.createRuntime([]);
 async function runtime(rows,config,now=Date.now()){
  // No public enable switch. This adapter is for an isolated developer preview only.
  if(config?.mode!=='research'||!Array.isArray(config.sidecars)||!g.crypto?.subtle||!Array.isArray(rows)||rows.length>20000)return off();
  try{
   const index=new Map(),conflicts=new Set();
   for(const s of config.sidecars){
    if(s?.schema!==1||s.model!==MODEL||s.sourceCommit!==SNAPSHOT||s.releaseAllowed!==false||!s.rows||typeof s.rows!=='object')continue;
    for(const [id,p] of Object.entries(s.rows)){
     if(!hex(id,20)||!Array.isArray(p)||p.length!==6||!hex(p[0],32)||!hex(p[1],64)||!['top','bottom','layer','outer'].includes(p[2])||!Array.isArray(p[3])||p[3].length!==3||!p[3].every(x=>Number.isInteger(x)&&x>=0&&x<=100)||!Number.isInteger(p[4])||p[4]<0||p[4]>1000||!Number.isInteger(p[5]))continue;
     const age=now-p[5]*1000;if(age< -1000||age>7*864e5)continue;
     if(index.has(id)){index.delete(id);conflicts.add(id)}else if(!conflicts.has(id))index.set(id,p);
    }
   }
   if(!index.size)return off();
   const records=[],seen=new Set();
   // Only the current request's catalog products are matched. No network or AI.
   for(let i=0;i<rows.length;i+=128){
    const chunk=await Promise.all(rows.slice(i,i+128).map(async p=>{
     if(!p||p.personal||typeof p.url!=='string'||typeof p.image!=='string'||!p.image.startsWith('https://'))return null;
     const q=index.get((await hash(p.url)).slice(0,20));if(!q||(await hash(p.image)).slice(0,32)!==q[0])return null;
     return {url:p.url,image:p.image,name:p.name,category:q[2],scores:q[3],risk:q[4]/1000};
    }));
    for(const r of chunk)if(r&&!seen.has(r.url)){seen.add(r.url);records.push(r)}
   }
   return records.length?g.PCLOVisualV9.createRuntime(records,{mode:'research'}):off();
  }catch{return off()}
 }
 g.PCLOVisualStaging={runtime,MODEL,SNAPSHOT};
})(globalThis);
