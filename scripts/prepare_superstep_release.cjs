/* Generate release files into a separate directory; no network or publication.
 * Usage only after written merchant approval and manual photo/color review.
 * Review format: {approved:true,approvedUrls:[...],photos: {url:{image:"https://superstep.ru/...",color_family:"black",colors:["black"]}}}
 */
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const [snapshotFile,linksFile,reviewFile,out]=process.argv.slice(2);
if(!out||!reviewFile)throw Error('Usage: node scripts/prepare_superstep_release.cjs snapshot links review output');
const s=JSON.parse(fs.readFileSync(snapshotFile)),l=JSON.parse(fs.readFileSync(linksFile)),review=JSON.parse(fs.readFileSync(reviewFile));
const E=require('../engine.js'),host='superstep.ru';
if(s.host!==host||l.generatedAt!==s.generatedAt||review.approved!==true||!Array.isArray(review.approvedUrls)||!review.approvedUrls.length||!review.photos)throw Error('Approval and reviewed item list required');
const age=Date.now()-Date.parse(s.generatedAt);if(!Number.isFinite(age)||age<0||age>72*3600000)throw Error('Refresh feed first');
const allowed=new Set(review.approvedUrls),brands={},links={},products=[];
for(const p of s.products){
 if(!allowed.has(p.url)||!E.classify(p)||!p.manufacturer)continue;
 const photo=review.photos[p.url];if(!photo||!p.imageAlternatives.includes(photo.image))continue;
 const t=new URL(l.links[p.url]),dest=new URL(t.searchParams.get('ulp'));
 if(t.protocol!=='https:'||t.hostname!=='sgkaa.com'||t.username||t.password||t.port||t.hash||!/^\/g\/[a-z0-9]+\/?$/i.test(t.pathname)||!['erid','f_id','ulp'].every(k=>t.searchParams.getAll(k).length===1&&t.searchParams.get(k))||t.searchParams.get('f_id')!=='26470'||dest.href!==p.url||dest.hostname!==host||dest.protocol!=='https:'||dest.username||dest.password||dest.port||dest.hash)throw Error('Invalid link in approved row');
 const families=new Set(['black','white','gray','brown','beige','navy','blue','olive','green','red','yellow','pink','purple','orange']);
 const color=photo.color_family||p.color_family;if(!families.has(color))continue;
 const colors=Array.isArray(photo.colors)&&photo.colors.length&&photo.colors.every(c=>families.has(c))?photo.colors:[color];
 const product={...p,color_family:color,colors,image:photo.image};products.push(product);links[p.url]=t.href;brands[p.manufacturer]=(brands[p.manufacturer]||0)+1;
}
assert(products.length,'No approved and reviewed products');
const groups=new Set(products.map(p=>E.classify(p)?.category));assert(groups.has('bottom')&&groups.has('top')&&groups.has('shoe'),'Insufficient assortment for launch');
const ROOT=path.resolve(__dirname,'..');fs.mkdirSync(path.join(out,'catalogs'),{recursive:true});
fs.writeFileSync(path.join(out,'catalogs',host+'.json'),JSON.stringify({...s,publicationApproved:true,products}));
fs.writeFileSync(path.join(out,'multibrand-config.js'),'window.PCLO_MULTIBRAND_CONFIG = '+JSON.stringify({[host]:{publicationApproved:true,name:'SuperStep',brands}})+';\n');
let affiliate=fs.readFileSync(path.join(ROOT,'affiliate-links.js'),'utf8');
if(!affiliate.includes('const feeds=')||!affiliate.includes('const config='))throw Error('Unexpected affiliate file');
affiliate=affiliate.replace('const feeds={','const feeds={'+JSON.stringify(host)+':'+JSON.stringify({generatedAt:s.generatedAt,links})+',').replace('const config={','const config={'+JSON.stringify(host)+':["SuperStep","sgkaa.com",null],');
fs.writeFileSync(path.join(out,'affiliate-links.js'),affiliate);
console.log('Prepared approved release:',products.length,'items;',Object.keys(brands).length,'brands. Not published.');
