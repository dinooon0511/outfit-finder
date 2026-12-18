const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const ctx=vm.createContext({URL,console,window:{},assert,shop:require('./catalogs/befree.ru.json').products,other:require('./catalogs/limestore.com.json').products});
for(const p of ['engine.js','capsule-engine.js','templates.js'])vm.runInContext(fs.readFileSync(p,'utf8'),ctx);
const src=fs.readFileSync('personal.js','utf8');
vm.runInContext(src.slice(src.indexOf('const types='),src.indexOf('const colors='))+src.slice(src.indexOf('function personalRow'),src.indexOf('const styleFor='))+`
const own=window.PCLO_BASE.map(p=>personalRow({kind:p.type,currency:'RUB',personal:true,color_family:p.color,name:types[p.type],url:'https://wardrobe.invalid/'+p.file}));
const washed=shop.map(classify).filter(Boolean);
const t=washed.find(p=>p.category==='top'&&p.price<4000);
const samples=own.filter(Boolean);
`,ctx);
ctx.self={postMessage:r=>ctx.response=r};ctx.importScripts=()=>{};
vm.runInContext(fs.readFileSync('personal-worker.js','utf8'),ctx);
vm.runInContext(`
function run(data){self.onmessage({data});assert(!response.error,response.error);return response}
let d=run({rows:washed,locks:[t.url],cap:20000,period:'any'});
assert(d.options.length);assert(d.options.every(o=>o.items.some(p=>p.url===t.url)&&o.total<=20000));
let a=d.options[0],ix=a.items.findIndex(p=>p.url!==t.url);
let r=run({task:'replace',rows:washed,outfit:a,index:ix,cap:20000,locks:[t.url]});
assert(r.options.length);assert(r.options.every(o=>o.items.some(p=>p.url===t.url)&&o.total<=20000&&o.items[ix].url!==a.items[ix].url));
let o=run({mine:samples,rows:washed,cap:10000,locks:[samples[0].url]});
assert(o.options.length);assert(o.options.every(o=>o.items.some(p=>p.url===samples[0].url)&&o.total===o.items.reduce((v,p)=>v+p.price,0)));
let capsule=run({mine:samples,caps:true,count:8,cap:1,period:'summer'});
assert(capsule.options.length);assert(capsule.options[0].items.length===8);assert(capsule.options[0].looks.length>0);
let rec=run({mine:samples,anchor:t,cap:t.price,task:'recommend'});
assert(rec.count>0);assert(rec.count>=rec.options.length);assert(rec.options.every(o=>o.items.some(p=>p.url===t.url)&&o.total===t.price));
let pair=a.items.filter(p=>p.category!=='shoe'),partial={items:pair,total:pair.reduce((n,p)=>n+p.price,0),missing:['shoe']};
let c=run({task:'complete',outfit:partial,rows:other,cap:partial.total+15000});
assert(c.options.length);assert(c.options.every(o=>pair.every(p=>o.items.some(x=>x.url===p.url))&&o.items.some(p=>p.category==='shoe')&&o.total<=partial.total+15000));
console.log('Stage 2:',d.options.length,'anchored;',r.options.length,'replacements;',o.options.length,'personal;',capsule.options[0].lookCount,'capsule looks;',rec.count,'recommendations;',c.options.length,'completion choices');
`,ctx);
