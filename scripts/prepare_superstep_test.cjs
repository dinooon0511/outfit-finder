/* Generate an owner-authorized test catalog from a fresh feed, no external writes.
 * Merchant terms confirmation remains pending; do not imply advertiser approval.
 * Usage: node scripts/prepare_superstep_test.cjs SNAPSHOT LINKS OUT [PHOTO_OVERRIDES]
 */
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const [snapshotFile,linksFile,out,overridesFile]=process.argv.slice(2);
if(!out)throw Error('Snapshot, links and output directory required');
const s=JSON.parse(fs.readFileSync(snapshotFile)),l=JSON.parse(fs.readFileSync(linksFile)),E=require('../engine.js'),host='superstep.ru';
const overrides=overridesFile?JSON.parse(fs.readFileSync(overridesFile)):{};
if(s.host!==host||l.generatedAt!==s.generatedAt)throw Error('Feed mismatch');
const age=Date.now()-Date.parse(s.generatedAt);if(!Number.isFinite(age)||age<0||age>72*3600000)throw Error('Refresh feed first');
const products=[],brands=Object.create(null),paths=[],seen=new Set();let prefix=null;
for(const p of s.products){
 const x=E.classify(p);if(!x||!p.manufacturer||p.color_family==='unknown'||!p.color_family||seen.has(p.url))continue;
 const t=new URL(l.links[p.url]);const c=new URL(p.url);const dest=t.searchParams.get('ulp');
 if(t.protocol!=='https:'||t.hostname!=='sgkaa.com'||t.username||t.password||t.port||t.hash||!/^\/g\/[a-z0-9]+\/?$/i.test(t.pathname)||!['erid','f_id','ulp'].every(k=>t.searchParams.getAll(k).length===1&&t.searchParams.get(k))||t.searchParams.get('f_id')!=='26470'||dest!==p.url||c.href!==p.url||c.hostname!==host||c.protocol!=='https:'||c.username||c.password||c.port||c.hash||c.search)throw Error('Invalid official link');
 const base=l.links[p.url].split('&ulp=')[0]+'&ulp=';
 if(base+encodeURIComponent(p.url)!==l.links[p.url]||prefix&&prefix!==base)throw Error('Link cannot be represented losslessly');
 prefix=base;seen.add(p.url);paths.push(c.pathname);
 const image=p.imageAlternatives.includes(overrides[p.url])?overrides[p.url]:p.image;
 // Keep original product media; use manually reviewed alternative for checked sample where available.
 const row={...p,image,manufacturer:p.manufacturer,brand:p.manufacturer,photoSelection:overrides[p.url]===image?'reviewed-original':'merchant-original'};
 // Preserve a small gallery and text evidence for mobile loading; complete raw collection stays private.
 row.imageAlternatives=[...new Set([image,...p.imageAlternatives])].slice(0,5);
 row.description=(p.description||'').slice(0,1300);
 products.push(row);brands[p.manufacturer]=(brands[p.manufacturer]||0)+1;
}
assert(products.length>=100,'Insufficient test assortment');const categories=Object.fromEntries(['top','bottom','layer','outer','shoe'].map(c=>[c,products.filter(p=>p.category===c).length]));assert(categories.top&&categories.bottom&&categories.shoe);
fs.mkdirSync(path.join(out,'catalogs'),{recursive:true});
const parts=[],chunk=250;
for(let i=0;i<products.length;i+=chunk){const name=host+'.part-'+String(parts.length+1).padStart(2,'0')+'.json';parts.push(name);fs.writeFileSync(path.join(out,'catalogs',name),JSON.stringify({host,generatedAt:s.generatedAt,products:products.slice(i,i+chunk)}))}
const {products:unused,...meta}=s;
fs.writeFileSync(path.join(out,'catalogs',host+'.json'),JSON.stringify({...meta,publicationApproved:true,partnerReview:'pending',releaseMode:'owner-authorized-test',count:products.length,parts,brands}));
fs.writeFileSync(path.join(out,'multibrand-config.js'),'window.PCLO_MULTIBRAND_CONFIG = '+JSON.stringify({[host]:{publicationApproved:true,partnerReview:'pending',name:'SuperStep',brands}})+';\n');
const ROOT=path.resolve(__dirname,'..');
let affiliate=fs.readFileSync(path.join(ROOT,'affiliate-links.js'),'utf8');
const feedMatch=affiliate.match(/const feeds=(\{[^\n]*\});\nconst config=(\{[^\n]*\});/);
if(!feedMatch)throw Error('Unexpected affiliate file');
const existingFeeds=JSON.parse(feedMatch[1]),existingConfig=JSON.parse(feedMatch[2]);
existingFeeds[host]={generatedAt:s.generatedAt,linkPrefix:prefix,paths};existingConfig[host]=["SuperStep","sgkaa.com",null];
affiliate=affiliate.replace(feedMatch[0],'const feeds='+JSON.stringify(existingFeeds)+';\nconst config='+JSON.stringify(existingConfig)+';');
if(!affiliate.includes('const pathSets='))affiliate=affiliate.replace('function resolve(canonical,now=Date.now()){','const pathSets=Object.fromEntries(Object.entries(feeds).filter(([h,f])=>Array.isArray(f.paths)).map(([h,f])=>[h,new Set(f.paths)]));\nfunction resolve(canonical,now=Date.now()){').replace("if(!Object.prototype.hasOwnProperty.call(feed.links,canonical))return null;\n  const link=feed.links[canonical],t=new URL(link),q=t.searchParams;", "let link;if(feed.links&&Object.prototype.hasOwnProperty.call(feed.links,canonical))link=feed.links[canonical];else if(feed.linkPrefix&&pathSets[host]?.has(c.pathname)&&!c.search&&canonical===c.href)link=feed.linkPrefix+encodeURIComponent(canonical);else return null;\n  const t=new URL(link),q=t.searchParams;");
if(!affiliate.includes("host==='superstep.ru'&&typeof window"))affiliate=affiliate.replace("  if(!feed||!cfg||c.protocol", "  if(host==='superstep.ru'&&typeof window!=='undefined'&&!root.PCLO_MULTIBRAND_CONFIG?.[host]?.publicationApproved)return null;\n  if(!feed||!cfg||c.protocol");
fs.writeFileSync(path.join(out,'affiliate-links.js'),affiliate);
const count=JSON.parse(fs.readFileSync(path.join(ROOT,'catalog-counts.json')));count.counts[host]=products.length;fs.writeFileSync(path.join(out,'catalog-counts.json'),JSON.stringify(count));
console.log(JSON.stringify({products:products.length,brands:Object.keys(brands).length,categories,parts:parts.length,unknownDeferred:s.products.length-products.length,merchantApproval:'pending'}));
