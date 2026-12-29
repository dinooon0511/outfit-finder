(function(root){
'use strict';
const config={...(root.PCLO_MULTIBRAND_CONFIG||{}),...Object.fromEntries(Object.entries(root.PCLO_GDESLON_STORES||{}).filter(([h,v])=>v.multibrand===true))};
const stores=Object.fromEntries(Object.entries(config).filter(([host,v])=>/^[a-z0-9.-]+$/.test(host)&&v?.publicationApproved===true&&typeof v.name==='string'&&v.brands&&typeof v.brands==='object'));
const hostOf=p=>{try{const host=new URL(p.url).hostname,alt=host.startsWith('www.')?host.slice(4):'www.'+host;return stores[host]?host:stores[alt]?alt:host}catch{return ''}};
const manufacturer=p=>typeof p?.manufacturer==='string'?p.manufacturer.trim():typeof p?.brand==='string'?p.brand.trim():'';
function clean(filters,hosts=Object.keys(stores)){
 const out={};for(const host of hosts){const brands=stores[host]?.brands;if(!brands||!Array.isArray(filters?.[host]))continue;const list=[...new Set(filters[host].filter(b=>Object.hasOwn(brands,b)))].sort();if(list.length&&list.length<Object.keys(brands).length)out[host]=list}return out
}
function allowed(p,filters){const host=hostOf(p),list=filters?.[host];return !list?.length||list.includes(manufacturer(p))}
async function expand(snapshot,fetchPart){
 if(!snapshot||!stores[snapshot.host]||!Array.isArray(snapshot.parts))return snapshot;
 if(snapshot.publicationApproved!==true||snapshot.blocked||!Number.isSafeInteger(snapshot.count)||snapshot.count<1||snapshot.parts.length<1||snapshot.parts.length>32||new Set(snapshot.parts).size!==snapshot.parts.length)throw Error('Invalid catalog manifest');
 const host=snapshot.host;
 for(const part of snapshot.parts)if(typeof part!=='string'||!part.startsWith(host+'.part-')||!/^\d{2}\.json$/.test(part.slice(host.length+6)))throw Error('Invalid catalog part');
 const data=await Promise.all(snapshot.parts.map(fetchPart));
 if(data.some(d=>d?.host!==host||d.generatedAt!==snapshot.generatedAt||!Array.isArray(d.products)))throw Error('Catalog part mismatch');
 const products=data.flatMap(d=>d.products);
 if(products.length!==snapshot.count||new Set(products.map(p=>p.url)).size!==products.length)throw Error('Incomplete catalog');
 return {...snapshot,products}
}
const api={stores,hostOf,manufacturer,clean,allowed,expand};root.PCLOMultiBrand=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
