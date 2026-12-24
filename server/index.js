const day=86400000, grace=14*day;
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
function month(t){
 const d=new Date(t),n=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+1);
 const end=new Date(d);end.setUTCMonth(end.getUTCMonth()+1,0);d.setUTCDate(Math.min(n,end.getUTCDate()));return +d
}
async function sweep(env,t){
 const {DB,BUCKET}=env, q=(sql,...args)=>DB.prepare(sql).bind(...args);
 await DB.batch([
  q('INSERT OR IGNORE INTO garbage SELECT obj, ? FROM members WHERE until<=? AND obj IS NOT NULL LIMIT 32',t,t-grace),
  q('UPDATE members SET obj=NULL,rev=rev+1 WHERE until<=? AND obj IN (SELECT obj FROM garbage)',t-grace)
 ]);
 const rows=(await q('SELECT obj FROM garbage WHERE due<=? AND NOT EXISTS (SELECT 1 FROM members WHERE members.obj=garbage.obj) LIMIT 64',t).all()).results;
 if(rows.length){await BUCKET.delete(rows.map(x=>x.obj));await DB.batch(rows.map(x=>q('DELETE FROM garbage WHERE obj=?',x.obj)))}
}
async function handle(req,env,ctx){
 const u=new URL(req.url),t=Date.now(),action=u.pathname.slice(5);
 if(!u.pathname.startsWith('/api/')){
  const asset=env.ASSETS?await env.ASSETS.fetch(req):new Response('Not found',{status:404});
  if(['/','/index.html','/personal.js'].includes(u.pathname)||asset.headers.get('content-type')?.includes('text/html')){
   const headers=new Headers(asset.headers);headers.set('Cache-Control','no-store, max-age=0, must-revalidate');
   return new Response(asset.body,{status:asset.status,statusText:asset.statusText,headers});
  }
  return asset;
 }
 const {DB,BUCKET}=env,q=(sql,...args)=>DB.prepare(sql).bind(...args);
 if(action==='maintenance'&&req.method==='POST'&&req.headers.get('X-Pclo')==='1'){
  const lock=await q('INSERT INTO maintenance VALUES (1,?,0) ON CONFLICT(id) DO UPDATE SET started=excluded.started WHERE started<?',t,t-300000).run();
  if(lock.meta.changes){
   const key='maintenance-probe';
   await BUCKET.put(key,String(t));
   if(await (await BUCKET.get(key)).text()!==String(t))throw Error();
   await BUCKET.delete([key]);
   await sweep(env,t);
   await q('UPDATE maintenance SET completed=? WHERE id=1 AND started=?',t,t).run()
  }
  const row=await DB.prepare('SELECT started,completed FROM maintenance WHERE id=1').first();
  return row.completed===row.started?reply({completed:row.completed}):reply({},503)
 }
 const id=req.headers.get('oai-authenticated-user-id');
 const owner=id?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('pclo:'+id)))).join('-'):'';
 const write=req.method==='POST';
 if(!id)return action==='state'&&!write?reply({signed:false}):reply({},401);
 if(write&&(req.headers.get('Origin')!==u.origin||req.headers.get('X-Pclo')!=='1'))return reply({},403);
 if(!write&&!(req.method==='GET'&&action==='state'))return reply({},405);
 const read=()=>q('SELECT * FROM members WHERE id=?',id).first();
 let m=await read();
 if(m?.obj&&m.until+grace<=t){await sweep(env,t);m=await read()}
 if(write){
  if(Number(req.headers.get('Content-Length')||0)>12582912)return reply({},413);
  const a=await req.json().catch(()=>null);
  if(!a||!Number.isInteger(a.rev))return reply({},400);
  if(a.owner!==owner)return reply({},409);if(action==='start'){
   await q('INSERT OR IGNORE INTO members (id,until,trial,rev) VALUES (?,?,1,1)',id,t+7*day).run()
  }else{
   if(!m)return reply({},403);
   if(m.rev!==a.rev)return reply({},409);
   const change=(sql,...args)=>q(sql,...args,id,m.rev);
   if(action==='renew'){
    if(typeof a.key!=='string'||!/^[-a-f0-9]{36}$/.test(a.key)||m.last===a.key)return reply({},409);
    const expired=m.until+grace<=t;
    await DB.batch([
     q('INSERT OR IGNORE INTO garbage SELECT obj,? FROM members WHERE id=? AND rev=? AND until<=? AND obj IS NOT NULL',t,id,m.rev,t-grace),
     change('UPDATE members SET until=?,trial=0,last=?,obj=?,rev=rev+1 WHERE id=? AND rev=?',month(Math.max(t,m.until)),a.key,expired?null:m.obj)
    ]);if((await read()).last!==a.key)return reply({},409);
   }else if(action==='save'||action==='clear'){
    let key=null;
    if(action==='save'){
     if(m.until<=t)return reply({},403);
     const {items,looks,settings,history,today}=a;
     if(!Array.isArray(items)||items.length>300||!Array.isArray(looks)||!Array.isArray(history)||!settings||typeof settings!=='object')return reply({},400);
     const data=JSON.stringify({items,looks,settings,history,today});
     if(new TextEncoder().encode(data).length>12000000)return reply({},413);
     key=crypto.randomUUID();
     await q('INSERT INTO garbage VALUES (?,?)',key,t+3600000).run();
     await BUCKET.put(key,data,{httpMetadata:{contentType:'application/json'}})
    }
    const result=await DB.batch([
     q('INSERT OR IGNORE INTO garbage SELECT obj,? FROM members WHERE id=? AND rev=? AND obj IS NOT NULL',t,id,m.rev),
     change('UPDATE members SET obj=?,rev=rev+1 WHERE id=? AND rev=?',key),
     q('DELETE FROM garbage WHERE obj=? AND EXISTS (SELECT 1 FROM members WHERE id=? AND obj=?)',key,id,key)
    ]);
    if(!result[1].meta.changes)return reply({},409);
   }else return reply({},404)
  }
  m=await read()
 }
 if(write||Math.random()<0.03)ctx.waitUntil(sweep(env,t).catch(()=>{}));
 const info={owner,signed:true,registered:!!m,until:m?.until||0,trial:!!m?.trial,rev:m?.rev||0,serverTime:t};
 if(!m?.obj||m.until+grace<=t||(!write&&req.headers.get('X-Profile')===owner&&String(m.rev)===u.searchParams.get('rev')))return reply(info);
 const object=await BUCKET.get(m.obj);if(!object)return reply({},503);
 return reply({...info,data:await object.json()})
}
export default {async fetch(req,env,ctx){try{return await handle(req,env,ctx)}catch{return reply({},503)}},async scheduled(event,env){await sweep(env,Date.now())}};
