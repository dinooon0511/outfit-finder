'use strict';
const crypto=require('node:crypto'),fs=require('node:fs');
const SCHEMA=1,VERSION='v8-shadow-1',MODEL='siglip2@75de2d55ec2d0b4efc50b3e9ad70dba96a7b2fa2';
const F=['width','shape','length','rise','shoulder','sleeve','collar','opening','pleats','structure','sleeveVolume','thighWidth','kneeWidth','hemWidth'];
const D=['unknown','close','regular','roomy','straight','tapered','flared','short','long','low','mid','high','dropped','natural','structured','none','polo','shirt','hood','stand','crew','open','openable','closed','present','absent','soft'];
const C=['bottom','top','layer','outer'];
const digest=s=>crypto.createHash('sha256').update(s).digest('hex'),isHex=(s,n)=>typeof s==='string'&&s.length===n&&/^[0-9a-f]+$/.test(s);
function encode(x,sourceAt){
 if(x.schema!==1||x.version!==VERSION||x.releaseAllowed!==false||!Number.isFinite(Date.parse(sourceAt)))throw Error('invalid source');
 const rows={};for(const [id,p] of Object.entries(x.items)){
  if(!isHex(id,20)||!isHex(p.sha256,64)||typeof p.image!=='string'||!p.image.startsWith('https://')||!C.includes(p.category))throw Error('bad identity');
  const attrs=F.map(k=>{const a=p.passport[k],n=D.indexOf(a?.value);if(n<0||a.source!==(n?'explicit_catalog_text':'unknown'))throw Error('bad evidence');return n.toString(36)}).join('');
  const e=p.experimental;
  if(!e||!Array.isArray(e.scores)||e.scores.length!==3||!e.scores.every(v=>Number.isFinite(v)&&v>=0&&v<=100)||!Number.isFinite(e.risk)||e.risk<0||e.risk>1)throw Error('bad score');
  const w=D.indexOf(e.width),s=D.indexOf(e.shape);if(w<0||s<0)throw Error('bad model value');
  rows[id]=[digest(p.image).slice(0,32),p.sha256,C.indexOf(p.category),attrs,e.scores.map(v=>Math.round(v)),Math.round(e.risk*1000),w,s];
 }
 return {schema:SCHEMA,version:VERSION,model:MODEL,sourceAt,releaseAllowed:false,fields:F,dictionary:D,categories:C,rows};
}
function decode(x,id,image,verifiedSha=null,now=Date.now()){
 if(x?.schema!==SCHEMA||x.version!==VERSION||x.model!==MODEL||x.releaseAllowed!==false||!Number.isFinite(now)||!Number.isFinite(Date.parse(x.sourceAt)))return null;
 const age=now-Date.parse(x.sourceAt);if(age<0||age>7*864e5)return null;
 if(!isHex(id,20)||typeof image!=='string')return null;const p=x.rows?.[id];
 if(!Array.isArray(p)||p.length!==8||p[0]!==digest(image).slice(0,32)||!isHex(p[1],64)||!Number.isInteger(p[2])||!C[p[2]]||typeof p[3]!=='string'||p[3].length!==F.length)return null;
 if(verifiedSha!==null&&p[1]!==verifiedSha)return null;
 const ns=[...p[3]].map(c=>parseInt(c,36));if(ns.some(n=>!Number.isInteger(n)||n<0||n>=D.length)||!Array.isArray(p[4])||p[4].length!==3||p[4].some(n=>!Number.isInteger(n)||n<0||n>100)||!Number.isInteger(p[5])||p[5]<0||p[5]>1000||![p[6],p[7]].every(n=>Number.isInteger(n)&&n>=0&&n<D.length))return null;
 return {category:C[p[2]],sha256:p[1],identity:verifiedSha===null?'url_only':'content_verified',passport:Object.fromEntries(F.map((k,i)=>[k,{value:D[ns[i]],source:ns[i]?'explicit_catalog_text':'unknown'}])),experimental:{scores:p[4],risk:p[5]/1000,width:D[p[6]],shape:D[p[7]]},releaseAllowed:false};
}
// A catalog updater may reuse image inference only for the same verified bytes and model.
function canReuse(a,b){return !!a&&!!b&&a.model===MODEL&&b.model===MODEL&&isHex(a.sha256,64)&&a.sha256===b.sha256}
module.exports={encode,decode,canReuse,digest,MODEL};
if(require.main===module){
 const input=process.argv[2]||'v8-output/passport-sidecar.json',out=process.argv[3]||'v8-output/passport-compact.json';
 const x=JSON.parse(fs.readFileSync(input,'utf8')),v=encode(x,'2026-12-31T13:18:53Z');fs.writeFileSync(out,JSON.stringify(v));
 const now=Date.parse(v.sourceAt),n=Object.entries(x.items).filter(([id,p])=>{const d=decode(v,id,p.image,p.sha256,now);return d&&d.sha256===p.sha256&&JSON.stringify(d.passport)===JSON.stringify(p.passport)}).length;
 if(n!==Object.keys(x.items).length)throw Error('roundtrip mismatch '+n);
 console.log('V8_COMPACT',JSON.stringify({rows:n,verboseBytes:fs.statSync(input).size,compactBytes:fs.statSync(out).size,releaseAllowed:false}));
}
