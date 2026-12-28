const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
function run(mine,anchor,period='any',prefs={}){
 let out;const self={postMessage:d=>out=d};const ctx=vm.createContext({URL,console,self});
 ctx.importScripts=(...paths)=>paths.forEach(p=>vm.runInContext(fs.readFileSync(p.split('?')[0],'utf8'),ctx));
 vm.runInContext(fs.readFileSync('personal-worker.js','utf8'),ctx);
 ctx.raw=mine;const rows=vm.runInContext('raw.map(p=>({...classify(p),personal:true,price:0}))',ctx);
 self.onmessage({data:{task:'recommend',anchor,mine:rows,cap:anchor.price,period,preferences:prefs}});
 assert.ok(!out.error,out.error);return out;
}
const item=(name,color,url,extra={})=>({name,color_family:color,url:'https://test.example/'+url,price:799,currency:'RUB',available:true,...extra});
const tee=item('Белая футболка','white','tee'), jeans=item('Синие джинсы','blue','jeans'),trousers=item('Чёрные брюки','black','pants'),sweater=item('Чёрный джемпер','black','jumper'),coat=item('Зимняя куртка','black','coat'),shoe=item('Чёрные ботинки','black','shoe'),duplicate=item('Белая футболка','white','duplicate');
let r=run([jeans,trousers,duplicate],tee);
console.log('no shoes',JSON.stringify({count:r.count,score:r.score,similar:r.similar,partners:r.partners}));
assert.equal(r.count,2);assert.equal(r.score,100);assert.equal(r.includeShoes,false);assert.equal(r.similar.length,1);assert.ok(r.options.every(o=>o.items.some(p=>p.url===tee.url)));
r=run([jeans,trousers,sweater,coat,shoe],tee,'winter');console.log('winter',r.count,r.partialCount,r.score);assert.ok(r.count>0);
r=run([jeans],tee,'winter');console.log('partial',r.count,r.partialCount);assert.equal(r.count,0);assert.ok(r.partialCount>0);assert.ok(r.options.every(o=>!o.complete));
r=run([duplicate],tee);assert.equal(r.count,0);assert.equal(r.score,0);assert.equal(r.options.length,0);
r=run([jeans,trousers],tee,'any',{includeShoes:false});assert.equal(r.count,2);
r=run([jeans,duplicate],shoe);assert.equal(r.count,1);assert.ok(r.options[0].items.find(p=>p.url===shoe.url));
console.log('PASS matching no shoes, shoes anchor, winter full/partial, duplicate, no results');
