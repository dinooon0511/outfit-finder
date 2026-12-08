import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import worker from '../worker/index.mjs';

const stored=new Map();
globalThis.caches={default:{
  async match(key){return stored.get(String(key))?.clone()},
  async put(key,value){stored.set(String(key),value.clone())}
}};
const host='shop.fixture.com';
const pages=new Map([
  ['/', '<title>Menswear</title><a href="/menswear">Мужской каталог</a>'],
  ['/menswear', '<a href="/product/tee">Tee</a><link rel="next" href="/menswear?page=2">'],
  ['/menswear?page=2', '<a href="/product/trousers">Trousers</a>']
]);
function product(name,offers){
  return '<script type="application/ld+json">'+JSON.stringify({
    '@type':'Product',name,offers,image:['https://cdn.fixture.com/photo.webp']
  })+'</script>';
}
const offer=(price,availability)=>({price,priceCurrency:'RUB',availability});
pages.set('/product/tee',product('Black tee',[offer(5000,'InStock'),offer(4000,'OutOfStock')]));
pages.set('/product/trousers',product('Blue trousers',[offer(7000,'InStock')]));
globalThis.fetch=async target=>{
  const url=new URL(target);
  if(url.hostname==='cloudflare-dns.com'){
    return Response.json({Status:0,Answer:url.searchParams.get('type')==='A'?[{type:1,data:'203.40.10.10'}]:[]});
  }
  assert.equal(url.hostname,host);
  if(url.pathname==='/robots.txt')return new Response('User-agent: *\nAllow: /');
  const page=pages.get(url.pathname+url.search);
  return page?new Response(page):new Response('',{status:404});
};

const env={UNIVERSAL_BETA:'1',SCAN_LIMITER:{limit:async()=>({success:true})}};
const scanId=randomUUID();
async function scan(params){
  const query=new URLSearchParams({url:'https://'+host+'/',staged:'1',scanId,...params});
  const response=await worker.fetch(new Request('https://worker.fixture.com/scan?'+query,{
    headers:{Origin:'https://dinooon0511.github.io'}
  }),env);
  assert.equal(response.status,200);
  return response.json();
}
let data=await scan({step:'0'});
assert.equal(data.phase,'http-next');
while(data.phase==='http-next')data=await scan({step:data.nextStep});
assert.equal(data.phase,'discovery');
assert.equal(data.discovered,2);
assert.match(data.snapshot,/^\d{13}$/);
const snapshot=data.snapshot;
const first=await scan({offset:'0',size:'1',snapshot});
const second=await scan({offset:'1',size:'1',snapshot});
assert.equal(first.nextOffset,1);
assert.equal(second.nextOffset,null);
const rows=[...first.products,...second.products];
assert.deepEqual(rows.map(p=>p.name).sort(),['Black tee','Blue trousers']);
assert.equal(rows.find(p=>p.name==='Black tee').price,5000);
assert.ok(rows.every(p=>p.available===true&&p.image));
for(const key of stored.keys())if(key.includes('http-snapshot-'))stored.delete(key);
assert.equal((await scan({offset:'1',size:'1',snapshot})).phase,'http-restart');
console.log('Pagination, offer availability, scan offsets and cache loss passed');
