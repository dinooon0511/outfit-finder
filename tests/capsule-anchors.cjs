const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('node:assert/strict');
const dir=path.join(__dirname,'..'),ctx=vm.createContext({URL,console,Date,self:{postMessage:r=>ctx.result=r},importScripts(){}});
for(const f of ['engine.js','capsule-engine.js'])vm.runInContext(fs.readFileSync(path.join(dir,f),'utf8'),ctx);
const personal=fs.readFileSync(path.join(dir,'personal.js'),'utf8');
vm.runInContext("const types={jacket:'Куртка',trousers:'Брюки',knit:'Свитер'};"+personal.slice(personal.indexOf('function personalRow('),personal.indexOf('const lookOccasions=')),ctx);
ctx.raw=[
 {kind:'jacket',name:'Куртка',title:'Дублёнка',color_family:'brown',url:'https://wardrobe.invalid/shearling',personal:true,price:0},
 {kind:'trousers',name:'Брюки',title:'Черные брюки',color_family:'black',url:'https://wardrobe.invalid/black-pants',personal:true,price:0}
];
vm.runInContext('var mine=raw.map(personalRow)',ctx);
assert(ctx.mine.every(p=>p.currency==='RUB'&&p.price===0&&p.personal));
assert(vm.runInContext("facts26(mine[0]).warm&&seasonAllows(mine[0],'winter',{temperature:-12})",ctx));
assert(!vm.runInContext("seasonAllows(mine[0],'summer')",ctx));
// A generic uninsulated light jacket does not get the same cold-weather exemption.
assert(!vm.runInContext("facts26(classify({name:'Куртка без утепления',price:1000,currency:'RUB',url:'https://shop.test/jacket'})).warm",ctx));
const demo=require('../demo.json');
ctx.rows=demo.map(p=>({...p,price:Math.round(p.price*.6)})).concat([
 {name:'Черные зимние ботинки',category:'shoe',currency:'RUB',price:3500,url:'https://shop.test/winter-boots'},
 {name:'Белый лонгслив из хлопка',category:'top',currency:'RUB',price:1300,url:'https://shop.test/longsleeve'},
 {name:'Темно-синий шерстяной свитер',category:'layer',currency:'RUB',price:2200,url:'https://shop.test/wool'}
]);
vm.runInContext(fs.readFileSync(path.join(dir,'personal-worker.js'),'utf8'),ctx);
const locks=ctx.mine.map(p=>p.url);
const run=(period,temp,extra={})=>{ctx.self.onmessage({data:{mine:ctx.mine,rows:ctx.rows,locks,period,cap:30000,caps:true,count:10,preferences:{direction:'auto',includeShoes:true,temperature:temp},...extra}});return ctx.result};
let result=run('winter',-12);assert(!result.error,result.error);assert(result.options.length,'winter anchor capsule missing');
const c=result.options[0];assert.equal(c.items.length,10);assert(c.total<=30000);assert(locks.every(u=>c.items.some(p=>p.url===u)&&c.usageByUrl[u]>=2));assert(c.looks.every(l=>new Set(l.items.map(p=>p.category)).size===l.items.length));assert(c.minUsage>=2&&c.reach>=.65);
result=run('summer',25);assert.equal(result.options.length,0);assert.equal(result.diagnostics.reason,'locked_conflict');assert(result.diagnostics.lockedIssues.some(x=>x.url===locks[0]&&x.reason==='season'));
result=run('mid',8,{preferences:{direction:'auto',includeShoes:false,temperature:8}});assert(result.options.length);assert(locks.every(u=>result.options[0].items.some(p=>p.url===u)));
// No selected anchors: do not silently force the first wardrobe item (winter coat in summer).
result=run('summer',25,{locks:[],count:6,preferences:{direction:'auto',includeShoes:false,temperature:25}});
assert(result.options.length,'auto mode should pick an eligible owned garment instead of forcing the winter coat');
assert(result.options[0].items.some(p=>p.url===locks[1]));assert(!result.options[0].items.some(p=>p.url===locks[0]));
console.log('Pinned personal capsules: winter, mid-season, hard constraints and actionable diagnostics PASS');
