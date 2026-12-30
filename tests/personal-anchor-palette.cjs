const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('node:assert/strict');
const E=require('../engine.js');
const src=fs.readFileSync(path.join(__dirname,'../personal.js'),'utf8'),html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),worker=fs.readFileSync(path.join(__dirname,'../personal-worker.js'),'utf8');
const context=vm.createContext({classify:E.classify,privateRows:new WeakSet(),types:{jacket:'Куртка',coat:'Пальто',knit:'Свитер',trousers:'Брюки',tee:'Футболка',boots:'Ботинки'}});
vm.runInContext(src.slice(src.indexOf('function personalRow('),src.indexOf('const lookOccasions='))+src.slice(src.indexOf('function normalizeLookPins('),src.indexOf('const personalItems=')),context);
const seed=[
 ['shearling','jacket','Дублёнка коричневая','brown'],
 ['puffer','jacket','Пуховик серый','gray'],
 ['knit','knit','Свитер белый','white'],
 ['trousers','trousers','Брюки прямые черные','black'],
 ['tee','tee','Футболка белая','white'],
 ['boots','boots','Ботинки черные','black']
].map(([id,kind,title,color_family])=>({url:'https://personal.example/'+id,kind,title,color_family,name:title,currency:'RUB',available:true}));
const [a,b,k,t,tee,boots]=seed.map(p=>p.url),by=new Map(seed.map(p=>[p.url,context.personalRow(p)]));
assert.equal(by.get(a).category,'outer');assert.equal(by.get(b).category,'outer');
assert.equal(JSON.stringify(context.normalizeLookPins(seed,[a,k,b,t])),JSON.stringify([a,k,t]));
// Even older calls with an obsolete true argument must no longer allow duplicates.
assert.equal(JSON.stringify(context.normalizeLookPins(seed,[a,k,b],true)),JSON.stringify([a,k]));
let next=context.toggleLookPin([a,k,t,tee],b,by);assert.equal(next.replaced,'outer');assert.equal(JSON.stringify(next.urls),JSON.stringify([b,k,t,tee]));
assert.equal(context.toggleLookPin(next.urls,boots,by).full,true);
assert.equal(JSON.stringify(context.toggleLookPin(next.urls,b,by).urls),JSON.stringify([k,t,tee]));
assert(!src.includes('allowCategoryDuplicates'));assert(!src.includes('previous=!capsule'));
const actual=[by.get(a),by.get(b),by.get(t),by.get(tee)];
assert.equal(E.evaluate(actual,'auto','any',20000,{}),null);
// Worker rejects duplicate fresh anchor requests while permitting multiple locks
// in the editing path of an existing capsule.
let result,generated=0;
const workerContext=vm.createContext({
 self:{postMessage:r=>result=r},importScripts(){},setStylistProfile(){},privateRows:new WeakSet(),classify:p=>p,
 CapsuleEngine:{generateCapsules(pool,opts){generated++;return {capsules:[{items:pool}],fallback:null}}}
});
vm.runInContext(worker,workerContext);
const mine=[...by.values()];
workerContext.self.onmessage({data:{mine,locks:[a,b],caps:true,task:'generate'}});
assert.match(result.error,/по одной вещи/);assert.equal(generated,0);
workerContext.self.onmessage({data:{mine,locks:[a,b],caps:true,task:'generate',outfit:{items:mine}}});
assert.equal(generated,1);assert.equal(result.options.length,1);
workerContext.self.onmessage({data:{mine,locks:[a,k],caps:true,task:'generate'}});
assert.equal(generated,2);assert.equal(result.options.length,1);
const css=html.split('</head>')[0];
for(const hex of ['#eeece8','#e9e6e2','#f0ede9','#faf8f5','#efedea','#e6e2de'])assert(!css.includes(hex),hex+' warm UI color still exists');
assert(css.includes('.direct-replacement-option{background:var(--soft)'));
assert(css.includes('.direct-replacement-controls{background:var(--soft)'));
console.log('Personal anchor constraints and neutral UI palette PASS');
