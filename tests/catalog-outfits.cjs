// Real catalog end-to-end report. Fail on violated invariants, not on honest shortage.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {classify,generate,evaluate,outfitKey}=require('../engine.js');
const hosts=['all-onlineshop.ru','stichmoscow.com','hommeplusless.com','theorlinesorg.com'];
const results=[];
for(const host of hosts){
 const doc=JSON.parse(fs.readFileSync('catalogs/'+host+'.json','utf8'));
 const rows=doc.blocked?[]:doc.products.filter(p=>p.color&&['confirmed','store-confirmed'].includes(p.audienceStatus)&&p.available!==false&&p.currency==='RUB');
 const usable=rows.filter(p=>classify(p));const counts={};
 for(const p of usable){const x=classify(p);counts[x.category]=(counts[x.category]||0)+1}
 const cases=[];
 for(const [style,season,budget] of [['minimal','any',40000],['minimal','mid',60000],['winter_layered','winter',80000]]){
   const outfits=generate(usable,style,budget,season);
   assert.ok(outfits.length<=5);assert.equal(new Set(outfits.map(o=>outfitKey(o.items))).size,outfits.length);
   for(const o of outfits){
      assert.ok(o.total<=budget);assert.equal(Math.round(o.total*100),o.items.reduce((s,p)=>s+Math.round(p.price*100),0));
      assert.equal(new Set(o.items.map(p=>p.category)).size,o.items.length);
      assert.ok(new Set(o.items.flatMap(p=>p.colors)).size<=3);
      assert.ok(o.items.some(p=>p.category==='bottom'));assert.ok(o.items.some(p=>['top','layer'].includes(p.category)));
      assert.ok(o.items.every(p=>usable.some(x=>x.url===p.url)));
      assert.ok(evaluate(o.items,style,season,budget));
   }
   cases.push({style,season,budget,generated:outfits.length,complete:outfits.filter(o=>o.complete).length,goalReached:outfits.length===5,examples:outfits.map(o=>({total:o.total,complete:o.complete,missing:o.missing,items:o.items.map(p=>({name:p.name,color:p.color_family,category:p.category,price:p.price,url:p.url}))}))});
 }
 const result={host,received:doc.products.length,verifiedColors:rows.length,usable:usable.length,categories:counts,cases};
 results.push(result);console.log(JSON.stringify({...result,cases:cases.map(({examples,...c})=>c)}));
}
fs.writeFileSync('outfit-e2e.json',JSON.stringify(results,null,2));
