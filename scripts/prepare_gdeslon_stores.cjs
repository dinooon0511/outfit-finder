/* Validate public rows, preserve previous data on failed feeds, publish through one git commit. */
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const [privateDir,rootArg]=process.argv.slice(2),root=path.resolve(rootArg||'.'),read=f=>fs.readFileSync(path.join(root,f),'utf8'),write=(f,v)=>fs.writeFileSync(path.join(root,f),v),json=f=>JSON.parse(read(f)),E=require(path.join(root,'engine.js'));
const stores={BAON:['baon.ru','BAON','111158',30],SNOW:['snowqueen.ru','Снежная Королева','115770',100],STOCKMANN:['stockmann.ru','СТОКМАНН','112667',300]};
const configFile='gdeslon-stores.js',prefix='window.PCLO_GDESLON_STORES = ';
const registry=fs.existsSync(path.join(root,configFile))?JSON.parse(read(configFile).trim().slice(prefix.length,-1)):{};
let affiliate=read('affiliate-links.js'),match=affiliate.match(/const feeds=(\{[^\n]*\});\nconst config=(\{[^\n]*\});/);assert(match,'affiliate file format');
const feeds=JSON.parse(match[1]),config=JSON.parse(match[2]),counts=json('catalog-counts.json'),reports={};
const load=id=>JSON.parse(fs.readFileSync(path.join(privateDir,id+'.json')));
function eligible(data,preview=false){
 const rows=[],links={},categories={},brands=Object.create(null),seen=new Set();
 for(const p of data.products){
  const c=E.classify(p);if(!c||!c.color_family||c.color_family==='unknown'||seen.has(p.url))continue;
  const url=new URL(p.url),l=data.links[p.url];
  assert(url.hostname===data.host&&url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&!url.hash,'invalid direct link');
  if(preview){assert(data.host==='snowqueen.ru'&&url.pathname.startsWith('/product/'),'invalid preview link');}
  else {
  const t=new URL(l),q=t.searchParams;
  assert(url.hostname===data.host&&url.protocol==='https:'&&t.protocol==='https:'&&['xf.gdeslon.ru','f.gdeslon.ru'].includes(t.hostname)&&!t.username&&!t.password&&!t.port&&!t.hash&&/^\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\/?$/.test(t.pathname)&&['mid','goto','erid','sub_id'].every(k=>q.getAll(k).length===1&&q.get(k))&&q.get('mid')===data.mid&&q.get('goto')===p.url&&q.get('sub_id')==='pclo'&&/^[A-Za-z0-9_-]+$/.test(q.get('erid')),'invalid link');
  }
  seen.add(p.url);rows.push({...p,category:c.category,subtype:c.subtype,color_family:c.color_family,colors:c.colors});if(!preview)links[p.url]=l;categories[c.category]=(categories[c.category]||0)+1;brands[p.manufacturer]=(brands[p.manufacturer]||0)+1;
 }
 return {rows,links,categories,brands};
}
try{
 const d=load('SELA'),r=eligible(d),old=json('catalogs/www.sela.ru.json').products,model=p=>{const x=[p.url,p.sku].join(' ').match(/\b(?:SL|SE)[A-Z0-9]{6,}(?:[_-][A-Z0-9]+)?\b/i);return x?.[0].toLowerCase()||''},name=p=>p.name.toLowerCase().replace(/ё/g,'е').replace(/[^а-яa-z0-9]/g,'');
 const ids=new Set(old.map(model).filter(Boolean)),names=new Set(old.map(name)),urls=new Set(old.map(p=>p.url));
 reports.SELA={oldRows:old.length,oldKnownColor:old.filter(p=>{const c=E.classify(p);return c&&c.color_family!=='unknown'}).length,newValidated:r.rows.length,exactUrlOverlap:r.rows.filter(p=>urls.has(p.url)).length,modelOverlap:r.rows.filter(p=>model(p)&&ids.has(model(p))).length,nameOverlap:r.rows.filter(p=>names.has(name(p))).length,categories:r.categories,decision:'keep_admitad'};
}catch{reports.SELA={status:'comparison_unavailable'}}
let changed=0;
for(const [id,[host,name,mid,min]] of Object.entries(stores)){
 try{
  const d=load(id);assert(d.host===host&&d.mid===mid&&d.name===name);
  const age=Date.now()-Date.parse(d.generatedAt);assert(Number.isFinite(age)&&age>=0&&age<=72*3600000);
  const previewOnly=id==='SNOW'&&d.products.some(p=>!d.links[p.url]);
  const {rows,links,categories,brands}=eligible(d,previewOnly);
  assert(rows.length>=min&&categories.top&&categories.bottom&&categories.outer,'assortment incomplete');
  const file='catalogs/'+host+'.json',previous=fs.existsSync(path.join(root,file))?json(file):null;
  if(previous&&previous.previewOnly===false&&previewOnly)throw Error('Previously verified store will not be downgraded');
  if(previous){assert(rows.length>=(previous.count||previous.products.length)*.7&&Date.parse(d.generatedAt)>=Date.parse(previous.generatedAt),'unexpected reduction or old export')}
  const multibrand=id==='STOCKMANN',snapshot={schema:1,host,generatedAt:d.generatedAt,source:'gdeslon-yml-private',publicationApproved:true,previewOnly,blocked:false,partial:true,count:rows.length};
  if(multibrand){
   const parts=[],chunk=500;for(let i=0;i<rows.length;i+=chunk)parts.push(host+'.part-'+String(parts.length+1).padStart(2,'0')+'.json');
   assert(parts.length<=32,'too many chunks');
   for(let i=0;i<parts.length;i++)write('catalogs/'+parts[i],JSON.stringify({host,generatedAt:d.generatedAt,products:rows.slice(i*chunk,(i+1)*chunk)}));
   for(const old of previous?.parts||[])if(!parts.includes(old)&&old.startsWith(host+'.part-'))fs.unlinkSync(path.join(root,'catalogs',old));
   snapshot.parts=parts;snapshot.brands=brands;
  }else snapshot.products=rows;
  write(file,JSON.stringify(snapshot));
  registry[host]={name:previewOnly?name+' (тест)':name,publicationApproved:true,previewOnly,multibrand,brands:multibrand?brands:{},count:rows.length};
  if(previewOnly){delete feeds[host];delete config[host];}else{feeds[host]={provider:'gdeslon',generatedAt:d.generatedAt,links};config[host]=[name,'xf.gdeslon.ru',null,mid];}counts.counts[host]=rows.length;
  reports[id]={validated:rows.length,previewOnly,affiliateLinks:Object.keys(links).length,categories,manufacturers:Object.keys(brands).length,unknownOrUnclassified:d.products.length-rows.length,previous:previous?.count||previous?.products?.length||0};changed++;
 }catch(err){reports[id]={status:'kept_previous',reason:err.name};}
}
console.log(JSON.stringify(reports));
if(!changed){process.exitCode=1;return;}
write(configFile,prefix+JSON.stringify(registry)+';\n');
write('affiliate-links.js',affiliate.replace(match[0],'const feeds='+JSON.stringify(feeds)+';\nconst config='+JSON.stringify(config)+';'));
write('catalog-counts.json',JSON.stringify(counts));
const api=require(path.join(root,'affiliate-links.js'));
if(reports.SNOW?.previewOnly){const s=json('catalogs/snowqueen.ru.json');assert(s.previewOnly);for(const p of s.products)assert.equal(api.resolve(p.url,Date.parse(s.generatedAt)+1000),null);}
for(const [id,[host]] of Object.entries(stores))if(reports[id].validated&&!reports[id].previewOnly){const f=feeds[host],now=Date.parse(f.generatedAt)+1000;for(const [url,link] of Object.entries(f.links)){assert.equal(api.resolve(url,now)?.url,link);assert.equal(api.resolve(url,now+73*3600000),null)}}
function change(file,transform){const original=read(file),next=transform(original);if(next!==original)write(file,next)}
function replace(s,a,b){assert(s.includes(a),'unexpected application structure');return s.replace(a,b)}
change('index.html',s=>{
 if(s.includes('PCLO_GDESLON_STORES'))return s;
 s=replace(s,'<script src="./multibrand-config.js?v=superstep-1"></script>','<script src="./gdeslon-stores.js?v=1"></script><script src="./multibrand-config.js?v=superstep-1"></script>');
 s=replace(s,'./multibrand.js?v=superstep-1','./multibrand.js?v=gdeslon-stores-1');
 s=replace(s,'./affiliate-links.js?v=gdeslon-1','./affiliate-links.js?v=gdeslon-stores-1');
 s=replace(s,'./personal.js?v=superstep-1','./personal.js?v=gdeslon-stores-1');
 s=replace(s,'for(const host of Object.keys(PCLOMultiBrand.stores))PREPARED_HOSTS.add(host);','for(const host of Object.keys(PCLOMultiBrand.stores))PREPARED_HOSTS.add(host);\nconst GDESLON_STORES=Object.fromEntries(Object.entries(window.PCLO_GDESLON_STORES||{}).filter(([host,v])=>v.publicationApproved===true));\nfor(const host of Object.keys(GDESLON_STORES))PREPARED_HOSTS.add(host);');
 s=replace(s,'||Object.hasOwn(PCLOMultiBrand.stores,host)}','||Object.hasOwn(PCLOMultiBrand.stores,host)||Object.hasOwn(GDESLON_STORES,host)}');
 s=replace(s,"if(officialFeedHost(host)&&(snapshot.source!=='admitad-yml-private'||snapshot.publicationApproved!==true))continue;","if(officialFeedHost(host)&&(snapshot.source!==(GDESLON_STORES[host]?'gdeslon-yml-private':'admitad-yml-private')||snapshot.publicationApproved!==true))continue;");
 s=replace(s,'if(Object.hasOwn(PCLOMultiBrand.stores,host)&&age>72*3600000)continue;','if((Object.hasOwn(PCLOMultiBrand.stores,host)||GDESLON_STORES[host])&&age>72*3600000)continue;');
 s=replace(s,'const brandNames=new Map(BRAND_DIRECTORY);','for(const [host,v] of Object.entries(GDESLON_STORES))if(!PCLOMultiBrand.stores[host])BRAND_DIRECTORY.push([host,v.name]);\nconst brandNames=new Map(BRAND_DIRECTORY);');
 s=replace(s,'for(const [host,v] of Object.entries(PCLOMultiBrand.stores)) brandCounts.set(host,Object.values(v.brands).reduce((a,b)=>a+Number(b||0),0));','for(const [host,v] of Object.entries(PCLOMultiBrand.stores)) brandCounts.set(host,Object.values(v.brands).reduce((a,b)=>a+Number(b||0),0));\nfor(const [host,v] of Object.entries(GDESLON_STORES))brandCounts.set(host,v.count);');
 return s;
});
// Preview catalog is opt-in via URL. This is a UI gate, not access control.
change('index.html',s=>{
 const old="const GDESLON_STORES=Object.fromEntries(Object.entries(window.PCLO_GDESLON_STORES||{}).filter(([host,v])=>v.publicationApproved===true));";
 const next="const GDESLON_STORES=Object.fromEntries(Object.entries(window.PCLO_GDESLON_STORES||{}).filter(([host,v])=>v.publicationApproved===true&&(!v.previewOnly||new URLSearchParams(location.search).get('preview')==='snowqueen'&&host==='snowqueen.ru')));";
 if(s.includes(old))s=replace(s,old,next);
 if(!s.includes("window.PCLO_GDESLON_STORES?.[candidateHost]?.previewOnly"))s=replace(s,"async function preparedCatalog(u,allowStale=false){","async function preparedCatalog(u,allowStale=false){\n  const candidateHost=u.hostname.replace(/^www\\./,'');if(window.PCLO_GDESLON_STORES?.[candidateHost]?.previewOnly&&!GDESLON_STORES[candidateHost])return null;");
 return s.replace('./gdeslon-stores.js?v=1','./gdeslon-stores.js?v=preview-2').replace('./affiliate-links.js?v=gdeslon-stores-1','./affiliate-links.js?v=gdeslon-preview-2');
});
change('personal.js',s=>s.includes('GDESLON_STORES[host]')?s:replace(s,"if(PCLOMultiBrand.stores[host]&&(data.publicationApproved!==true||data.source!=='admitad-yml-private'","if((PCLOMultiBrand.stores[host]||GDESLON_STORES[host])&&(data.publicationApproved!==true||data.source!==(GDESLON_STORES[host]?'gdeslon-yml-private':'admitad-yml-private')"));
change('multibrand.js',s=>s.includes('PCLO_GDESLON_STORES')?s:replace(s,'const config=root.PCLO_MULTIBRAND_CONFIG||{};','const config={...(root.PCLO_MULTIBRAND_CONFIG||{}),...Object.fromEntries(Object.entries(root.PCLO_GDESLON_STORES||{}).filter(([h,v])=>v.multibrand===true))};'));
change('scripts/build_pages.py',s=>s.includes("'gdeslon-stores.js'")?s:replace(s,"'multibrand-config.js', 'multibrand.js'","'multibrand-config.js', 'gdeslon-stores.js', 'multibrand.js'"));

// Catch regressions from repeated application transforms before any publication.
for(const m of read('index.html').matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){if(!/\bsrc\s*=|\btype\s*=\s*["'](?:application\/json|application\/ld\+json)["']/i.test(m[1]))new (require('node:vm').Script)(m[2]);}
