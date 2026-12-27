/* Account data storage. Catalog caches deliberately remain separate. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FinderSync=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const spec={
 'favoriteItems-v1':{table:'favorite_items',column:'product',key:r=>r.product.url,value:r=>r.product,from:r=>({product:r.product,createdAt:Date.parse(r.created_at)||0})},
 savedLooks:{table:'saved_looks',column:'payload',key:r=>JSON.stringify(r.items.map(p=>p.url).sort()),value:r=>r,from:r=>r.payload},
 'savedCapsules-v1':{table:'saved_capsules',column:'payload',key:r=>JSON.stringify(r.items.map(p=>p.url).sort()),value:r=>r,from:r=>r.payload},
 'outfit-preferences-v1':{table:'user_preferences',column:'preferences',single:true},
 'outfit-taste-v1':{table:'user_taste',column:'taste',single:true}
};
const keys=Object.keys(spec), clone=x=>JSON.parse(JSON.stringify(x)), obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x), same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const empty=k=>spec[k].single?null:[];
const validProduct=p=>obj(p)&&typeof p.url==='string'&&/^https?:\/\//i.test(p.url)&&p.url.length<=4096&&typeof p.name==='string'&&Number.isFinite(p.price)&&p.price>=0;
const validLook=x=>obj(x)&&Array.isArray(x.items)&&x.items.length>=1&&x.items.length<=20&&x.items.every(validProduct)&&Number.isFinite(x.total);
const validCapsule=x=>obj(x)&&x.schema===1&&typeof x.id==='string'&&Array.isArray(x.items)&&x.items.length>=6&&x.items.length<=20&&x.items.every(validProduct)&&obj(x.filters)&&Array.isArray(x.stores)&&x.stores.length>=1&&x.stores.length<=3&&x.stores.every(u=>typeof u==='string'&&/^https?:\/\//i.test(u))&&Number.isFinite(x.total)&&Number.isFinite(x.lookCount)&&(!x.hosts||Array.isArray(x.hosts));
function validate(k,v){
 if(v===null&&spec[k].single)return v;
 if(k==='outfit-preferences-v1'){if(!obj(v)||!Array.isArray(v.preferred)||!Array.isArray(v.excluded))throw Error('Некорректные предпочтения.');return v}
 if(k==='outfit-taste-v1'){if(!obj(v)||!Array.isArray(v.events)||v.events.length>240)throw Error('Некорректная история вкуса.');return v}
 const check=k==='favoriteItems-v1'?x=>obj(x)&&validProduct(x.product):k==='savedLooks'?validLook:validCapsule;
 if(!Array.isArray(v)||!v.every(check))throw Error('Некорректные данные: '+k);
 return [...new Map(v.map(r=>[spec[k].key(r),r])).values()];
}
function entries(k,v){const d=spec[k];return d.single?new Map(v==null?[]:[['@',v]]):new Map((v||[]).map(r=>[d.key(r),r]))}
function fromEntries(k,m){return spec[k].single?(m.get('@')??null):[...m.values()]}
function changes(k,before,after){const a=entries(k,before),b=entries(k,after),out=[];for(const [id,value] of b)if(!a.has(id)||!same(a.get(id),value))out.push({id,value});for(const id of a.keys())if(!b.has(id))out.push({id,value:null});return out}
function overlay(k,v,ops){const m=entries(k,v);for(const op of ops||[]){if(op.value===null)m.delete(op.id);else m.set(op.id,op.value)}return fromEntries(k,m)}
function merge(k,base,incoming){
 if(incoming==null)return base;
 if(spec[k].single){
  if(base==null)return incoming;
  if(k==='outfit-taste-v1'){const m=new Map((base.events||[]).map(e=>[e.id,e]));for(const e of incoming.events||[])if(e&&typeof e.id==='string'&&(!m.has(e.id)||Number(e.at)>Number(m.get(e.id).at)))m.set(e.id,e);return {enabled:base.enabled!==false,events:[...m.values()].sort((a,b)=>a.at-b.at).slice(-240)}}
  return base;
 }
 const m=entries(k,base);
 for(const [id,r] of entries(k,incoming)){const old=m.get(id);if(!old||(k==='savedCapsules-v1'&&Number(r.updatedAt)>Number(old.updatedAt)))m.set(id,r)}
 return fromEntries(k,m);
}
function create(storage,options={}){
 const hash=options.hash|| (async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(x))),n=>n.toString(16).padStart(2,'0')).join(''));
 let scope=null,client=null,view={},running=false,epoch=0,timer=null,ready=false,blocked=false,pulled=false;
 const status=options.status||(()=>{}),refresh=options.refresh||(()=>{}),canRefresh=options.canRefresh||(()=>true);
 const prefix='finder-account-v1:',makeRev=()=>globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random();
 function load(uid){const raw=storage.getItem(prefix+uid);if(!raw)return {data:{},ops:{}};const x=JSON.parse(raw);if(!obj(x.data)||!obj(x.ops))throw Error('Кэш аккаунта повреждён');return x}
 function save(uid,x){storage.setItem(prefix+uid,JSON.stringify(x))}
 const invalidGuest=new Set();
 function guest(){const out={};for(const k of keys){try{const raw=storage.getItem(k);out[k]=raw===null?empty(k):validate(k,JSON.parse(raw));invalidGuest.delete(k)}catch{invalidGuest.add(k);out[k]=empty(k)}}return out}
 function readData(uid){const data=uid?load(uid).data:guest();return Object.fromEntries(keys.map(k=>[k,data[k]??empty(k)]))}
 function read(k){if(!keys.includes(k))throw Error('Unknown storage key');const v=view[k]??empty(k);return v===null?null:JSON.stringify(v)}
 function write(k,raw){
  if(blocked)throw Error('Аккаунт переключается');
  if(!keys.includes(k))throw Error('Unknown storage key');
  const next=validate(k,JSON.parse(raw)),before=view[k]??empty(k);
  if(!scope){if(invalidGuest.has(k))throw Error('Сохранённые данные повреждены. Исходная копия не изменена.');storage.setItem(k,JSON.stringify(next));view[k]=next;return}
  const cache=load(scope),delta=changes(k,before,next);
  if(!delta.length){view[k]=next;return}
  cache.data[k]=overlay(k,cache.data[k]??empty(k),delta);
  const ops=new Map((cache.ops[k]||[]).map(x=>[x.id,x]));
  for(const d of delta)ops.set(d.id,{...d,rev:makeRev()});
  cache.ops[k]=[...ops.values()];save(scope,cache);view[k]=next;
  status('Изменения сохранены на устройстве. Синхронизация…');schedule();
 }
 function snapshot(){return clone(Object.fromEntries(keys.map(k=>[k,view[k]??empty(k)])))}
 function importData(data){
  if(blocked||scope&&!pulled)throw Error('Сначала дождись первой успешной синхронизации аккаунта.');
  if(!obj(data)||keys.some(k=>!Object.prototype.hasOwnProperty.call(data,k)))throw Error('Неверный формат резервной копии.');
  const checked=Object.fromEntries(keys.map(k=>[k,validate(k,data[k])]));
  const next=Object.fromEntries(keys.map(k=>[k,merge(k,view[k]??empty(k),checked[k])]));
  if(scope){
   const cache=load(scope);
   for(const k of keys){const delta=changes(k,view[k]??empty(k),next[k]),ops=new Map((cache.ops[k]||[]).map(x=>[x.id,x]));cache.data[k]=overlay(k,cache.data[k]??empty(k),delta);for(const d of delta)ops.set(d.id,{...d,rev:makeRev()});cache.ops[k]=[...ops.values()]}
   save(scope,cache);view=readData(scope);schedule();
  }else{if(invalidGuest.size)throw Error('Локальные данные повреждены. Сначала сохрани исходную копию.');for(const k of keys)if(next[k]!==null)storage.setItem(k,JSON.stringify(next[k]));view=next}
  refresh(snapshot(),false);return snapshot();
 }
 function hasGuest(){try{if(scope&&load(scope).guestImported)return false;const d=guest();return keys.some(k=>spec[k].single?d[k]!=null:d[k].length>0)}catch{return false}}
 function importGuest(){if(!scope)throw Error('Сначала войди в аккаунт');const data=guest();importData(data);const cache=load(scope);cache.guestImported=true;save(scope,cache);refresh(snapshot(),false);return true}
 function schedule(delay=600){clearTimeout(timer);if(scope&&ready)timer=setTimeout(()=>void sync(),delay)}
 function activate(c,uid){
  if(scope===uid&&ready&&!blocked)return;
  blocked=true;epoch++;clearTimeout(timer);scope=uid||null;client=c||null;running=false;ready=false;pulled=false;
  try{view=readData(scope);ready=true;refresh(snapshot(),true);status(scope?'Загрузка данных аккаунта…':'Данные хранятся на этом устройстве.');if(scope)schedule(0)}
  catch(e){view=Object.fromEntries(keys.map(k=>[k,empty(k)]));refresh(snapshot(),true);status('Не удалось прочитать локальный кэш. Восстанови его из резервной копии.');throw e}
  finally{blocked=false}
 }
 function lock(){blocked=true;epoch++;clearTimeout(timer);running=false;ready=false;pulled=false}
 async function sync(){
  if(!scope||!client||!ready||blocked||running)return false;
  const uid=scope,c=client,token=epoch;running=true;
  const check=()=>{if(token!==epoch||uid!==scope||blocked)throw Error('Account changed')};
  const query=async q=>{check();const {data,error}=await q;check();if(error)throw error;return data};
  try{
   const pending=load(uid).ops;
   for(const k of keys){
    const d=spec[k],ops=pending[k]||[];
    for(let i=0;i<ops.length;i+=40){
     const chunk=ops.slice(i,i+40),up=[],del=[];
     for(const op of chunk){const key=d.single?null:await hash(op.id);check();if(op.value===null){del.push(key);continue}const row={user_id:uid,[d.column]:d.single?op.value:d.value(op.value)};if(!d.single)row.item_key=key;if(k==='favoriteItems-v1'&&Number.isFinite(op.value.createdAt)&&Math.abs(op.value.createdAt)<8.64e15)row.created_at=new Date(op.value.createdAt).toISOString();up.push(row)}
     if(up.length)await query(c.from(d.table).upsert(up,{onConflict:d.single?'user_id':'user_id,item_key'}));
     if(del.length){let q=c.from(d.table).delete().eq('user_id',uid);if(!d.single)q=q.in('item_key',del);await query(q)}
     const cache=load(uid),done=new Map(chunk.map(o=>[o.id,o.rev]));cache.ops[k]=(cache.ops[k]||[]).filter(o=>done.get(o.id)!==o.rev);save(uid,cache);
    }
   }
   const remote={};
   for(const k of keys){
    const d=spec[k],rows=[];
    for(let start=0;;start+=200){
     let q=c.from(d.table).select(d.single?d.column:'item_key,'+d.column+(k==='favoriteItems-v1'?',created_at':'')).eq('user_id',uid);
     if(!d.single)q=q.order('item_key').range(start,start+199);else q=q.limit(1);
     const page=await query(q);rows.push(...(page||[]));if(d.single||!page||page.length<200)break;
    }
    let val=d.single?(rows[0]?.[d.column]??null):rows.map(d.from);
    if(k==='favoriteItems-v1')val.sort((a,b)=>b.createdAt-a.createdAt);
    if(k==='savedCapsules-v1')val.sort((a,b)=>Number(b.updatedAt)-Number(a.updatedAt));
    remote[k]=validate(k,val);
   }
   check();
   const cache=load(uid);for(const k of keys)cache.data[k]=overlay(k,remote[k],cache.ops[k]||[]);save(uid,cache);pulled=true;
   if(canRefresh()){const next=readData(uid);if(!same(next,view)){view=next;refresh(snapshot(),false)}}
   const hasOps=keys.some(k=>(cache.ops[k]||[]).length);status(hasOps?'Есть изменения для синхронизации…':'Синхронизировано с аккаунтом.');
   if(hasOps||!canRefresh())schedule(2000);return true;
  }catch(e){if(token===epoch){status('Облачная синхронизация не завершена. Данные сохранены на устройстве. Повтори при подключении.');schedule(30000)}return false}
  finally{if(token===epoch)running=false}
 }
 function init(){try{view=readData(null)}catch{view=Object.fromEntries(keys.map(k=>[k,empty(k)]))}}
 init();
 return {read,write,snapshot,importData,importGuest,hasGuest,activate,lock,sync,schedule,scope:()=>scope,ready:()=>ready,cloudReady:()=>pulled};
}
return {create,keys,validate,changes,overlay,merge};
});
