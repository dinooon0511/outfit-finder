/* Merge verified GdeSlon products into the existing store, preserving nonpartner catalog rows. */
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const [source,out,host='zarina.ru']=process.argv.slice(2),root=path.resolve(__dirname,'..'),cfgs={'zarina.ru':['ZARINA','110385']},cfg=cfgs[host];
assert(cfg&&out);const data=JSON.parse(fs.readFileSync(source)),engine=require('../engine.js');
const catalogFile=path.join(root,'catalogs',host+'.json'),old=JSON.parse(fs.readFileSync(catalogFile));
const products=[],links={},categories={};for(const p of data.products){const c=engine.classify(p);if(!c||!c.color_family||c.color_family==='unknown')continue;products.push(p);links[p.url]=data.links[p.url];categories[c.category]=(categories[c.category]||0)+1;}
assert(products.length>=5,'Insufficient validated assortment');
const previous=old.products.filter(p=>p.source==='gdeslon-yml').length;assert(!previous||products.length>=previous*.7,'Unexpected reduction; old catalog kept');
const merged=new Map(old.products.filter(p=>p.source!=='gdeslon-yml').map(p=>[p.url,p]));const overlap=products.filter(p=>merged.has(p.url)).length;for(const p of products)merged.set(p.url,p);
const snapshot={...old,products:[...merged.values()],gdeslon:{generatedAt:data.generatedAt,partnerCount:products.length,provider:'gdeslon'}};
let affiliate=fs.readFileSync(path.join(root,'affiliate-links.js'),'utf8');const match=affiliate.match(/const feeds=(\{[^\n]*\});\nconst config=(\{[^\n]*\});/);assert(match);const feeds=JSON.parse(match[1]),config=JSON.parse(match[2]);feeds[host]={provider:'gdeslon',generatedAt:data.generatedAt,links};config[host]=[cfg[0],'xf.gdeslon.ru',null,cfg[1]];affiliate=affiliate.replace(match[0],'const feeds='+JSON.stringify(feeds)+';\nconst config='+JSON.stringify(config)+';');
if(!affiliate.includes("feed.provider==='gdeslon'")){
 const anchor='  const t=new URL(link),q=t.searchParams;';assert(affiliate.includes(anchor));affiliate=affiliate.replace(anchor,anchor+`
  if(feed.provider==='gdeslon'){
   if(t.protocol!=='https:'||!['xf.gdeslon.ru','f.gdeslon.ru'].includes(t.hostname)||t.username||t.password||t.port||t.hash||!/^\\/[A-Za-z0-9_-]+\\/[A-Za-z0-9_-]+\\/?$/.test(t.pathname))return null;
   if(!['mid','goto','erid','sub_id'].every(k=>q.getAll(k).length===1&&q.get(k))||q.get('mid')!==cfg[3]||q.get('goto')!==canonical||q.get('sub_id')!=='pclo'||!/^[A-Za-z0-9_-]+$/.test(q.get('erid')))return null;
   return {url:link,brand:cfg[0],merchant:host,erid:q.get('erid'),advertiserUrl:'https://'+host+'/'};
  }`);
}
const counts=JSON.parse(fs.readFileSync(path.join(root,'catalog-counts.json')));counts.counts[host]=snapshot.products.length;
fs.mkdirSync(path.join(out,'catalogs'),{recursive:true});fs.writeFileSync(path.join(out,'catalogs',host+'.json'),JSON.stringify(snapshot));fs.writeFileSync(path.join(out,'affiliate-links.js'),affiliate);fs.writeFileSync(path.join(out,'catalog-counts.json'),JSON.stringify(counts));
const api=require(path.resolve(out,'affiliate-links.js')),now=Date.parse(data.generatedAt)+1000;for(const p of products){assert.equal(api.resolve(p.url,now)?.url,links[p.url]);assert.equal(api.resolve(p.url,now+73*3600000),null)}assert.equal(api.resolve('https://'+host+'/catalog/product/unknown/',now),null);assert.equal(new Set(snapshot.products.map(p=>p.url)).size,snapshot.products.length);
console.log(JSON.stringify({validated:products.length,categories,overlap,newProducts:products.length-overlap,total:snapshot.products.length,oldTotal:old.products.length}));
