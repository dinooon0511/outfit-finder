const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const E=require('../engine.js'),A=require('../auto-brands.js');
const rows=[
 {name:'Белая футболка',description:'Хлопок, прямой крой',price:1800},
 {name:'Черные прямые брюки',description:'Прямой крой',price:3000},
 {name:'Черные дерби',description:'Кожа',price:5500},
 {name:'Серый джемпер',description:'Шерсть',price:4000},
 {name:'Бежевое пальто',description:'Шерсть',price:6500}
];
const snapshots=Array.from({length:6},(_,i)=>({host:'store'+i+'.example',products:rows.map((p,j)=>({...p,price:p.price+i*100,url:'https://store'+i+'.example/p/'+j,currency:'RUB'}))}));
(async()=>{
 const options={mode:'looks',season:'any',budget:25000,preferences:{}};
 const progress=[],expected=A.rank(snapshots,options);
 assert(expected.length>0);
 assert.deepEqual(A.rank(snapshots,{...options,maxResults:3}),expected.slice(0,3));
 const actual=await A.rankAsync(snapshots,options,p=>progress.push(p));
 assert.deepEqual(actual,expected);
 assert(progress.length>10&&progress.at(-1).fraction===1);
 assert(progress.every((p,i)=>!i||p.fraction>=progress[i-1].fraction));
 const raw=snapshots.flatMap(s=>s.products);
 const cache=new WeakMap();
 assert.equal(E.minimumOutfitPrice(raw,'any',{}),E.minimumOutfitPrice(raw,'any',{},cache));
 assert.equal(E.minimumOutfitPrice(raw,'any',{},cache),E.minimumOutfitPrice(raw,'any',{}));
 const args=['auto',25000,'any',[],[],0,{},{}];
 const generated=E.generate(raw,...args);
 const updates=[];
 assert.deepEqual(E.generate(raw,...args,p=>updates.push(p)),generated);
 assert(updates.length>0&&generated.length>0);
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 // Exercise the real client transport with synthetic worker startup, transfer and progress.
 const code=html.slice(html.indexOf('function catalogCompute('),html.indexOf(' async function showMinimumPrice'));
 let worker,terminated=0,timerId=0,timers=new Set(),fallbacks=0;
 class FakeWorker{constructor(){worker=this}terminate(){terminated++}postMessage(){if(this.fail)throw Error('clone')}}
 const ctx=vm.createContext({Worker:FakeWorker,window:{PC:{fit:()=>({})}},traceScan(){},setTimeout(){const id=++timerId;timers.add(id);return id},clearTimeout(id){timers.delete(id)}});
 vm.runInContext(code,ctx);
 const seen=[],promise=ctx.catalogCompute('rank',{},()=>{fallbacks++;return []},p=>seen.push(p));
 worker.onmessage({data:{progress:{fraction:.3}}});
 assert.equal(terminated,0);assert.equal(seen.length,1);assert.equal(timers.size,2);
 worker.onmessage({data:{result:expected}});
 assert.deepEqual(await promise,expected);assert.equal(terminated,1);assert.equal(timers.size,0);
 worker.onmessage({data:{result:[]}});assert.equal(terminated,1);
 const fallback=ctx.catalogCompute('rank',{},()=>{fallbacks++;return expected});
 worker.onmessageerror();assert.deepEqual(await fallback,expected);assert.equal(fallbacks,1);
 assert.equal(timers.size,0);
 const merchant={price:790,currency:'RUB',category:'top',url:'https://chingate.store/product/test',available:true};
 assert.equal(E.classify({...merchant,name:'IBD SLIM TEE (WOMEN) BLACK'}),null);
 assert.equal(E.classify({...merchant,name:'Футболка',productCategory:'Женская одежда'}),null);
 assert(E.classify({...merchant,name:'Unisex T-shirt (women and men)'}));
 assert(E.classify({...merchant,name:'Мужская футболка',image:'https://example.com/model.jpg'}));
 assert(html.includes('grid-template-rows:auto minmax(0,1fr) auto'));
 assert(html.includes('.capsule-current-product .current-thumb{position:relative;isolation:isolate;overflow:hidden'));
 assert(html.includes("'capsule-product item look-piece capsule-piece'"));
 const candidateContext=vm.createContext({JSON,Array});
 vm.runInContext(html.slice(html.indexOf('let autoPreparedResult=null;'),html.indexOf('async function enrichAutoRows')),candidateContext);
 const f={mode:'looks',style:'auto',minBudget:0,budget:20000};
 candidateContext.f=f;vm.runInContext('autoPreparedResult={filters:f,result:[{total:12000}]}',candidateContext);
 assert(vm.runInContext('sameAutoCriteria({...f,minBudget:2000})',candidateContext));
 assert(!vm.runInContext('sameAutoCriteria({...f,minBudget:15000})',candidateContext));
 assert(!vm.runInContext('sameAutoCriteria({...f,budget:19000})',candidateContext));
 // Keep personal picker, direct replacement and palette regressions in the existing CI entry point.
 for(const test of ['audit-regression.cjs','personal-anchor-palette.cjs','personal-direct-replacement.cjs','capsule-anchors.cjs','capsule-editorial.cjs'])require('node:child_process').execFileSync(process.execPath,[path.join(__dirname,test)],{stdio:'inherit'});
 console.log('Mobile selection regression PASS');
})().catch(err=>{console.error(err);process.exitCode=1});
