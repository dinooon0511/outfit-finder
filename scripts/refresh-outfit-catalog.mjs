import fs from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
const {classify}=require('../engine.js');
const hosts=new Set("chernimcherno.com chingate.store limestore.com frht.ru all-onlineshop.ru naipache.com bayzshop.ru www.gate31.ru mere.moscow thepuh.ru kanzler-style.ru befree.ru outlaw.ru calledagarment.com rogovshop.ru www.sela.ru fablestore.ru shuclothes.com grungejohn.com novayawear.com hommeplusless.com stichmoscow.com theorlinesorg.com noconcept.ru zarina.ru humanist.clothing www.ymkashix.ru www.kuzma.moscow ru.krakatauwear.com".split(' '));
const host=process.argv[2];
if(!hosts.has(host))throw Error('Unknown store');
const api=process.env.OUTFIT_API||'https://outfit-finder.pleskunindimooon.workers.dev';
const shop='https://'+host+'/';
const origin='https://dinooon0511.github.io';
const file='catalogs/'+host+'.json';
const delay=ms=>new Promise(r=>setTimeout(r,ms));

async function get(params){
  let error;
  for(let attempt=0;attempt<3;attempt++){
    try{
      const url=new URL('/scan',api);
      url.search=new URLSearchParams({url:shop,...params});
      const response=await fetch(url,{headers:{Origin:origin},signal:AbortSignal.timeout(45000)});
      const data=await response.json().catch(()=>null);
      if(response.status===429&&data?.code==='WORKER_RATE_LIMIT'&&attempt<2){
        await delay(Math.min(60,Math.max(1,Number(data.retryAfter)||60))*1000);
        continue;
      }
      if(!response.ok||!data){
        const e=Error(data?.error||'HTTP '+response.status);
        e.permanent=!response.ok&&response.status<500;
        throw e;
      }
      return data;
    }catch(e){
      if(e.permanent)throw e;
      error=e;
      if(attempt<2)await delay(1000*(attempt+1));
    }
  }
  throw error;
}

let scanId=randomUUID(),offset=0,step=0,mode='http',stage=0,snapshot='',refresh=true;
let completed=false,stoppedByAccess=false,discovered=0,failed=0,scanned=0,waits=0,restarts=0,discoveryRounds=0;
let size=['www.sela.ru','zarina.ru'].includes(host)?1:8;
const products=new Map();
try{
  const probe=await get({probe:'1'});
  let browserTried=false, emptyBatches=0;
  for(let n=0;n<360;n++){
    const params={
      offset:String(offset),size:String(mode==='browser'?1:size),scanId,
      ...(mode==='browser'?{mode,stage:String(stage)}:{staged:'1',step:String(step)}),
      ...(snapshot?{snapshot}:{}),...(refresh?{refresh:'1'}:{})
    };
    let data;
    try{data=await get(params)}catch(e){
      if(mode!=='http'||size===1||e.permanent)throw e;
      size=Math.max(1,size/2);
      continue;
    }
    for(const p of data.products||[]){
      try{
        if(new URL(p.url).hostname===host&&p.available!==false&&p.currency==='RUB'&&classify(p)){
          products.set(p.url,{...p,audienceStatus:'store-confirmed'});
        }
      }catch{}
    }
    discovered=Math.max(discovered,Number(data.discovered)||0);
    if(data.phase==='http-next'){
      if(data.nextStep!==step+1||data.nextStep>16)throw Error('Invalid discovery step');
      step=data.nextStep;
      continue;
    }
    if(data.phase==='http-restart'){
      if(++restarts>2)throw Error('HTTP snapshot lost');
      scanId=randomUUID();
      mode='http';
      step=offset=stage=scanned=failed=discoveryRounds=0;
      snapshot='';
      continue;
    }
    if(data.phase==='browser-next'){stage=data.nextStage;continue}
    if(data.phase==='browser-wait'){
      if(++waits>3||data.retryAfter>60)throw Error('Browser quota');
      await delay(Math.max(1,data.retryAfter)*1000);
      continue;
    }
    if(data.phase==='discovery'){
      if(++discoveryRounds>2)throw Error('Discovery snapshot unavailable');
      snapshot=data.snapshot||'';
      refresh=false;
      continue;
    }
    if(data.phase==='batch'&&!products.size&&data.scanned)emptyBatches++;
    else emptyBatches=0;
    if(data.phase==='browser-required'||emptyBatches>=3&&probe.diagnostics?.browserAllowed&&!browserTried){
      if(browserTried||!probe.diagnostics?.browserAllowed)throw Error('Browser unavailable');
      browserTried=true;
      mode='browser';
      stage=offset=scanned=failed=discoveryRounds=0;
      snapshot='';
      continue;
    }
    if(data.phase!=='batch')throw Error('Unexpected phase '+data.phase);
    refresh=false;
    discoveryRounds=0;
    scanned+=Number(data.scanned)||0;
    failed+=Number(data.failed)||0;
    snapshot=data.snapshot||snapshot;
    if(data.nextOffset==null){completed=true;break}
    if(!Number.isSafeInteger(data.nextOffset)||data.nextOffset<=offset)throw Error('Invalid offset');
    offset=data.nextOffset;
    if(offset>=640){completed=true;break}
    await delay(420);
  }
}catch(error){
  stoppedByAccess=/robots|запрещ|ограничивает|HTTP (?:401|403|429)/i.test(error.message);
  console.warn(host,error.message);
}finally{
  if(mode==='browser')try{await get({mode:'browser',stage:'0',scanId,close:'1'})}catch{}
}

function coverage(rows){
  const counts={top:0,bottom:0,layer:0,outer:0,shoe:0};
  for(const p of rows){
    const item=classify(p);
    if(item)counts[item.category]++;
  }
  return counts;
}
const rows=[...products.values()];
let previous=[];
try{previous=JSON.parse(await fs.readFile(file,'utf8')).products.filter(p=>classify(p))}catch{}
const current=coverage(rows),old=coverage(previous);
const acceptableFailures=failed<=Math.max(2,Math.floor((scanned+failed)*0.12));
const goodCoverage=rows.length>=previous.length*.8&&Object.keys(old).every(k=>current[k]>=Math.ceil(old[k]*.65));
const hasFoundation=current.bottom>0&&current.top+current.layer>0;
const partial=!completed||!acceptableFailures;
const usableFirstSnapshot=previous.length===0&&hasFoundation&&rows.length>=5&&!stoppedByAccess;
if(!hasFoundation||!goodCoverage||partial&&!usableFirstSnapshot){
  console.warn('Keeping previous snapshot',host,{completed,failed,scanned,current,old});
  process.exitCode=2;
}else{
  const output={schema:1,host,generatedAt:new Date().toISOString(),blocked:false,source:'scheduled-worker',discovered,scanned,failed,partial,coverage:current,products:rows};
  await fs.mkdir('catalogs',{recursive:true});
  await fs.writeFile(file+'.tmp',JSON.stringify(output,null,2)+'\n');
  await fs.rename(file+'.tmp',file);
  console.log(host,rows.length,'products',current);
}
