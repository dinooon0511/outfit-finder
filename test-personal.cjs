const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const ctx=vm.createContext({URL,console,window:{},assert,shop:require('./catalogs/befree.ru.json').products});
for(let p of ['engine.js','capsule-engine.js','templates.js'])vm.runInContext(fs.readFileSync(p,'utf8'),ctx)
let js=fs.readFileSync('personal.js','utf8');
vm.runInContext(js.slice(js.indexOf('const types='),js.indexOf('const colors='))+js.slice(js.indexOf('function personalRow'),js.indexOf('function lookView'))+`
let own=window.PCLO_BASE.map(p=>personalRow({kind:p.type,currency:'RUB',personal:true,color_family:p.color,name:types[p.type],url:'https://wardrobe.invalid/'+p.file}));
console.log('missing',window.PCLO_BASE.filter((x,i)=>!own[i]).map(x=>x.name));
let test=own.filter(Boolean), a=generate(test,'auto',1,'any');assert(a.length);assert(a.every(x=>x.total===0));
let tee=test.find(p=>p.kind==='tee'),bottom=test.find(p=>p.kind==='jeans');
let mixed=generate([tee,...shop],'auto',20000,'any',[],[tee.url]);
assert(mixed.length);assert(mixed.every(o=>o.items.some(p=>p.url===tee.url)&&o.total===o.items.filter(p=>!p.personal).reduce((s,p)=>s+p.price,0)));
let r=CapsuleEngine.generateCapsules(test,{count:6,budget:1,season:'summer',maxMs:1200});
console.log('own',a.length,'mix',mixed.length,'caps',r.status,r.reason,r.diagnostics);
assert.equal(test.length,148);assert.equal(r.total,0);assert.equal(r.status,'ok');
`,ctx)