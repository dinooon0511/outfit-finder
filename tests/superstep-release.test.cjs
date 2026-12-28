const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('node:assert/strict');
const [out,privateLinks]=process.argv.slice(2);if(!out||!privateLinks)throw Error('Usage: node tests/superstep-release.test.cjs RELEASE_DIR PRIVATE_LINKS');
const config=vm.createContext({window:{},URL});vm.runInContext(fs.readFileSync(path.join(out,'multibrand-config.js'),'utf8'),config);vm.runInContext(fs.readFileSync('multibrand.js','utf8'),config);
const m=config.window.PCLOMultiBrand;const meta=JSON.parse(fs.readFileSync(path.join(out,'catalogs/superstep.ru.json'))),links=JSON.parse(fs.readFileSync(privateLinks)).links;
(async()=>{
 const s=await m.expand(meta,name=>JSON.parse(fs.readFileSync(path.join(out,'catalogs',name))));
 assert.equal(s.products.length,meta.count);assert.equal(new Set(s.products.map(p=>p.url)).size,meta.count);
 const affiliate=require(path.resolve(out,'affiliate-links.js')),now=Date.parse(s.generatedAt)+3600000;
 const engine=require('../engine.js');let categories=new Set();
 for(const p of s.products){assert.equal(affiliate.resolve(p.url,now)?.url,links[p.url]);assert.equal(affiliate.resolve(p.url,now)?.brand,'SuperStep');assert.equal(p.merchantHost,'superstep.ru');assert(p.manufacturer);assert.notEqual(p.color_family,'unknown');const c=engine.classify(p);assert(c);categories.add(c.category)}
 assert.equal(categories.size,5);assert.equal(affiliate.resolve('https://superstep.ru/product/random-not-in-feed/',now),null);assert.equal(affiliate.resolve(s.products[0].url,now+73*3600000),null);
 assert.equal(Object.values(meta.brands).reduce((a,b)=>a+b,0),meta.count);assert.equal(meta.partnerReview,'approved');assert.equal(meta.releaseMode,'production');
 await assert.rejects(m.expand({...meta,parts:['../bad.json']},()=>{}));
 await assert.rejects(m.expand(meta,()=>({host:'superstep.ru',generatedAt:'old',products:[]})));
 const filtered=s.products.filter(p=>m.allowed(p,m.clean({'superstep.ru':['Lacoste','Dickies']})));
 assert(filtered.length&&filtered.every(p=>['Lacoste','Dickies'].includes(p.manufacturer)));
 const looks=engine.generate(filtered,'auto',45000,'any',[],[],0,{includeShoes:true});
 assert(looks.length>0&&looks.every(o=>o.items.every(p=>['Lacoste','Dickies'].includes(p.manufacturer))));
 console.log('PASS',s.products.length,'exact affiliate links, all 5 categories, manifest validation, expired links,',looks.length,'filtered actual outfits');
})().catch(e=>{console.error(e);process.exit(1)});
