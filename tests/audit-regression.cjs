const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('personal.js','utf8'),html=fs.readFileSync('index.html','utf8');
const read=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const ctx=vm.createContext({});
vm.runInContext(read('function encodeCapsule','async function cloud'),ctx);
const items=Array.from({length:15},(_,i)=>({url:'https://example.com/'+i,name:'Джемпер '+i,details:'Ш'.repeat(1600)}));
const looks=Array.from({length:240},(_,i)=>({total:1111,items:[items[i%5],items[5+i%3],items[8+i%7]]}));
const legacy={capsule:true,items,looks,locked:[items[0].url],lookCount:looks.length};
const clean=x=>JSON.parse(JSON.stringify(x));
assert.equal(ctx.decodeCapsule(legacy),legacy);
const packed=clean(ctx.encodeCapsule(legacy));
assert(Buffer.byteLength(JSON.stringify(legacy))>2097152);
assert(Buffer.byteLength(JSON.stringify(packed))<100000);
assert.deepEqual(clean(ctx.decodeCapsule(packed)),legacy);
packed.items.reverse();
assert.deepEqual(clean(ctx.decodeCapsule(packed)).looks,looks);
delete packed.itemRefs.i0;
assert.throws(()=>ctx.decodeCapsule(packed),/capsule_refs/);
const E=require('../engine.js');
const make=(name,i,price)=>({name,price,currency:'RUB',url:'https://example.com/'+i});
const tops=Array.from({length:520},(_,i)=>make('Белая футболка',i,1000+i));
const trousers=make('Чёрные прямые брюки',900,2500);
assert.equal(E.minimumOutfitPrice([...tops,trousers],'summer',{includeShoes:false}),3500);
const personal=E.classify({...tops.at(-1),personal:true});
const owned=E.generate([...tops.slice(0,40),personal,...Array.from({length:90},(_,i)=>make('Чёрные прямые брюки',900+i,2500))],'auto',9000,'summer',[],[],0,{includeShoes:false,requirePersonal:true});
assert(owned.length&&owned.every(x=>x.items.some(p=>p.url===personal.url)));
assert(!html.includes("if(Number($('budget').value)<minimumLookFloor)"));
assert(!html.includes('sku.disabled=!o.items.some(productArticle)'));
for(const [,script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(script);
console.log('Capsule storage, personal constraints, budget and list regression PASS');
(async()=>{
 const ref='pclo-photo:'+'a'.repeat(64)+'.png';
 let output,fail=false,warning='';
 Object.assign(ctx,{state:{owner:'test',items:[{image:ref}],looks:[],history:[],settings:{}},photoGeneration:0,expired:()=>false,photoBucket:'private',
 photoRef:/^pclo-photo:([a-f0-9]{64}\.png)$/,inlinePhoto:/^data:image\/png;base64,/,
 sb:{storage:{from:()=>({download:async path=>{assert.equal(path,'test/'+ref.slice(11));return fail?{error:'failed'}:{data:new Blob(['ok'])}}})}},
 FileReader:class{readAsDataURL(){this.result='data:image/png;base64,b2s=';this.onload()}},e:()=>({click(){}}),Blob,
 URL:{createObjectURL(blob){output=blob;return 'blob:test'}},setTimeout(){},flash:m=>{warning=m}});
 vm.runInContext(read('async function exportPersonalData','function accountMenu'),ctx);
 await ctx.exportPersonalData();
 assert(output,warning);
 const json=JSON.parse(await output.text());
 assert.equal(json.photos[json.items[0].image],'data:image/png;base64,b2s=');
 output=null;fail=true;await ctx.exportPersonalData();assert(!output&&warning);
 console.log('Offline photo export and failed download PASS');
})().catch(err=>{console.error(err);process.exitCode=1});
