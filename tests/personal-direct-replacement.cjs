const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),path=require('path');
const source=fs.readFileSync(path.join(__dirname,'../personal.js'),'utf8'),html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
class Node {
 constructor(text='',cls=''){this.textContent=text||'';this.className=cls;this.children=[];this.isConnected=true;this.disabled=false;this.classList={add(){}}}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 setAttribute(){}
 querySelectorAll(){return this.children.flatMap(n=>[n,...(n.querySelectorAll?.()||[])])}
}
const e=(tag,t,cls)=>new Node(t,cls),box=cls=>new Node('',cls),btn=(t,fn,cls)=>Object.assign(new Node(t,cls),{onclick:fn}),select=(d,v)=>Object.assign(new Node(),{value:v||Object.keys(d)[0]}),field=(t,n)=>{const f=new Node(t);f.append(n);return f};
const old={url:'https://a.test/old',name:'old',price:0},fixed={url:'https://a.test/fixed',name:'fixed',price:0},next={url:'https://a.test/new',name:'new',price:0},extra={url:'https://a.test/extra',name:'extra',price:0};
const o={capsule:true,items:[old,fixed],locked:[fixed.url],config:{cap:1,period:'mid',occasion:'everyday'}};
const dlg={open:false,classList:{add(){}},close(){this.open=false}};
let modalTitle,body,queries=[],applied,flashes=[];
const context={active:()=>true,has:()=>true,state:{settings:{}},costOf:()=>0,shops:()=>({'a.test':'A'}),publishedHost:x=>x,shopLabel:()=> 'a.test',select,input:()=>new Node(),box,e,btn,field,photo:()=>new Node(),productTitle:p=>p.name,productPrice:p=>String(p.price),dlg,modal:(title,n)=>{modalTitle=title;body=n;dlg.open=true},productSheetHeader(){},flash:t=>flashes.push(t),hydrate:p=>p,personalItems:()=>[old,fixed,next],catalog:async()=>[],PCLOMultiBrand:{allowed:()=>true},profileDirection:()=> 'auto',prefsSnapshot:()=>({includeShoes:false}),window:{},workerRun:async args=>{queries.push(args);return {options:[{items:[next,fixed],lookCount:7,config:o.config},{items:[next,extra],lookCount:7},{items:[old,fixed],lookCount:7}]}}};
vm.createContext(context);vm.runInContext(source.slice(source.indexOf('function openPersonalReplacement('),source.indexOf('function editPersonalLook(')),context);
(async()=>{
 context.openPersonalReplacement(o,0,async n=>{applied=n;return true});
 assert.equal(modalTitle,'Заменить вещь');assert.equal(queries.length,0);
 await new Promise(r=>setImmediate(r));
 assert.equal(queries.length,1);assert.equal(queries[0].task,'replace');assert.equal(queries[0].index,0);assert.equal(queries[0].locks[0],fixed.url);
 const options=body.querySelectorAll().filter(x=>x.className==='product-sheet-primary direct-replacement-choose');assert.equal(options.length,1);
 await options[0].onclick();assert.equal(applied.items[0].url,next.url);assert.equal(applied.items[1].url,fixed.url);assert.equal(applied.locked[0],fixed.url);assert.equal(dlg.open,false);assert.equal(flashes[0],'Вещь заменена');
 context.openPersonalReplacement(o,1,()=>{throw Error('locked')});assert.equal(queries.length,1);
 assert(source.includes('replace:active()?()=>directSwap(i):null'));
 assert(source.includes("if(isFavorite(p))toggleFavoriteItem(p)"));
 assert(source.includes("if(!personalIsSaved(o)||remove.disabled)return"));
 assert(html.includes("if(isSavedLook(o))toggleSavedLook(o)"));
 assert(html.includes("favoriteRemoveButton(()=>removeSavedCapsule(rec))"));
 const groupContext=vm.createContext({hydrate:p=>p,inspectProduct:()=>({type:null})});
 vm.runInContext(source.slice(source.indexOf("function personalCapsuleGroups("),source.indexOf("function lookView(")),groupContext);
 const original=[{category:"bottom"},{category:"top"},{category:"shoe"},{category:"bottom"},{category:"layer"},{category:"outer"},{category:"top"},{name:"unknown"}];
 const groups=groupContext.personalCapsuleGroups(original);
 assert.equal(JSON.stringify(groups.map(g=>[g.key,g.entries.map(x=>x.index)])),JSON.stringify([["top",[1,6]],["layer",[4]],["bottom",[0,3]],["outer",[5]],["shoe",[2]],["other",[7]]]));
 assert.equal(original[0].category,"bottom");
 assert(source.includes("items.append(itemCard(p,index))"));
 assert(html.includes("outfitControlIcon('trash')"));
 assert(html.includes("favoriteCardActions(open,remove)"));
 console.log('Personal direct replacement and favorites regression PASS');
})().catch(err=>{console.error(err);process.exitCode=1});
