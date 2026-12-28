(function(root){
'use strict';
const config=root.PCLO_MULTIBRAND_CONFIG||{};
const stores=Object.fromEntries(Object.entries(config).filter(([host,v])=>/^[a-z0-9.-]+$/.test(host)&&v?.publicationApproved===true&&typeof v.name==='string'&&v.brands&&typeof v.brands==='object'));
const hostOf=p=>{try{const host=new URL(p.url).hostname,alt=host.startsWith('www.')?host.slice(4):'www.'+host;return stores[host]?host:stores[alt]?alt:host}catch{return ''}};
const manufacturer=p=>typeof p?.manufacturer==='string'?p.manufacturer.trim():typeof p?.brand==='string'?p.brand.trim():'';
function clean(filters,hosts=Object.keys(stores)){
 const out={};for(const host of hosts){const brands=stores[host]?.brands;if(!brands||!Array.isArray(filters?.[host]))continue;const list=[...new Set(filters[host].filter(b=>Object.hasOwn(brands,b)))].sort();if(list.length&&list.length<Object.keys(brands).length)out[host]=list}return out
}
function allowed(p,filters){const host=hostOf(p),list=filters?.[host];return !list?.length||list.includes(manufacturer(p))}
const api={stores,hostOf,manufacturer,clean,allowed};root.PCLOMultiBrand=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
