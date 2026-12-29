import assert from 'node:assert/strict';
import worker from '../worker/index.mjs';
const request=(path,method='GET',body)=>new Request('https://worker.example.com'+path,{method,headers:{Origin:'https://pclo.pages.dev','CF-Connecting-IP':'203.0.113.1','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
let reads=0,writes=0,db=0;
const env={SCAN_LIMITER:{limit:async()=>({success:false})},WRITE_LIMITER:{limit:async()=>({success:false})},SHARED_LOOKS:{get:async()=>{reads++},put:async()=>{writes++}},MARKETING_DB:{batch:async()=>{db++}},UNIVERSAL_BETA:'1'};
for(const [path,method,body] of [['/share/abcdef1234567890','GET'],['/share','POST',{token:'u12345678901'}],['/marketing/event','POST',{event:'visit'}],['/scan?url=https://shop.example.com','GET']]){
 const r=await worker.fetch(request(path,method,body),env);
 assert.equal(r.status,429,path);assert.equal(r.headers.get('Retry-After'),'60');assert.equal(r.headers.get('X-Content-Type-Options'),'nosniff')
}
assert.equal(reads+writes+db,0,'quota denied before I/O');
globalThis.caches={default:{match:async()=>null,put:async()=>{}}};
let outgoing=0;globalThis.fetch=async()=>{outgoing++;throw Error('unexpected network')};
const limited={...env,SCAN_LIMITER:{limit:async()=>({success:true})},EXPENSIVE_LIMITER:{limit:async()=>({success:false})}};
const r=await worker.fetch(request('/scan?url=https://shop.fixture.com'),limited);
assert.equal(r.status,429);assert.equal(outgoing,0,'scan blocked before upstream DNS');
console.log('Public endpoint and costly scanner limits: PASS');
