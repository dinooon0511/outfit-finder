import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import worker from './server/index.js'
import assert from 'node:assert/strict'
const d=new DatabaseSync(':memory:'),b=new Map(),jobs=[];
d.exec(readFileSync('drizzle/0000_cool_raza.sql','utf8'))
const DB={prepare(sql){const s=d.prepare(sql);return {bind:(...args)=>({run:()=>({meta:s.run(...args)}),first:()=>s.get(...args),all:()=>({results:s.all(...args)})})}},batch:l=>l.map(a=>a.run())}
const BUCKET={put:(k,v)=>b.set(k,v),get:k=>({json:()=>JSON.parse(b.get(k))}),delete:keys=>keys.forEach(k=>b.delete(k))}
async function call(id,action='state',a,status=200){
 const req=new Request('https://qa.test/api/'+action,{headers:{Origin:'https://qa.test','X-Pclo':'1',...(id?{'oai-authenticated-user-id':id}:{})},method:a?'POST':'GET',body:JSON.stringify(a)})
 const r=await worker.fetch(req,{DB,BUCKET},{waitUntil:p=>jobs.push(p)});await Promise.all(jobs);assert.equal(r.status,status,action);return r.json()
}
assert.equal((await call()).signed,false);await call('','start',{},401);
const a=await call('a'),other=await call('b'),m=await call('a','start',a)
assert.equal(m.until-m.serverTime,7*86400000);assert.equal((await call('a','start',m)).until,m.until)
const data={...m,items:[{image:'test'}],settings:{},history:[],looks:[]}
await call('b','save',data,409)
const s=await call('a','save',data);assert.deepEqual((await call('a')).data.items,data.items)
assert.equal((await call('b')).data,undefined);await call('a','save',data,409)
const age=n=>d.prepare('UPDATE members SET until=?').run(Date.now()-n*86400000)
age(1);await call('a','save',{...data,rev:s.rev},403);assert.ok((await call('a')).data)
const r=await call('a','renew',{...s,key:crypto.randomUUID()});assert.ok(r.until>Date.now()&&r.data&&!r.trial)
age(15);await worker.scheduled({},{DB,BUCKET});assert.equal(b.size,0);assert.equal((await call('a')).data,undefined);assert.equal((await call('a','start',a)).trial,false)
console.log('Cloud tests passed')
