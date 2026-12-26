/* P:CLO Image Engine 1.0 — direct merchant-origin delivery, no image proxy. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.PCLOImageEngine=api.create(root)})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
const validUrl=u=>typeof u==='string'&&/^https:\/\//i.test(u)&&u.length<=4096;
function connectionProfile(c={},width=1024){
 const slow=!!c.saveData||['slow-2g','2g','3g'].includes(c.effectiveType)||(Number.isFinite(c.downlink)&&c.downlink<1.5);
 return {slow,limit:slow?2:width<=680?3:4,margin:slow?100:350,timeout:slow?26000:18000,dprCap:slow?1:2};
}
function sources(p,frameWidth,dpr,profile){
 const all=[...new Set([p.preferredNoPerson,p.image,p.originalImage,...(Array.isArray(p.imageAlternatives)?p.imageAlternatives:[])].filter(validUrl))];
 // Known detail shots are not packshots. Prefer the actual garment, including model photos.
 const key=u=>{try{const x=new URL(u);return x.hostname==='imgcdn.befree.ru'?x.origin+x.pathname.replace(/(\/rest\/V1\/images\/)\d+\//,'$1SIZE/'):u}catch{return u}};
 const rejected=new Set(['https://imgcdn.befree.ru/rest/V1/images/320/product/images/BF2633101025/BF2633101025_37_7.jpg','https://imgcdn.befree.ru/rest/V1/images/320/product/images/BF2713101006/BF2713101006_99_101.jpg'].map(key));
 const evidence=new Map(Object.entries(p.photoQuality||{}).map(([u,q])=>[key(u),q]));
 const quality=u=>{const q=evidence.get(key(u));return rejected.has(key(u))||['detail','lining','placeholder'].includes(q)?-100:q==='full-product'?5:q==='full-model'?4:q==='detail-unknown'?-1:0};
 const usable=all.filter(u=>quality(u)>-100);
 const primary=usable.length?usable.sort((a,b)=>quality(b)-quality(a)):all;
 // Only use explicitly supplied, same-photo variants. Never guess merchant resizing URLs.
 const info=p.imageVariants,variants=info?.source===primary[0]&&Array.isArray(info.variants)?info.variants.filter(v=>validUrl(v?.url)&&quality(v.url)>-100&&Number.isFinite(v.width)&&v.width>0).sort((a,b)=>a.width-b.width):[];
 const target=Math.max(100,Math.ceil((frameWidth||240)*Math.min(dpr||1,profile.dprCap)));
 const variant=variants.find(v=>v.width>=target)||variants.at(-1);
 return [...new Set([variant?.url,...primary].filter(validUrl))];
}
function create(w){
 const d=w.document,connection=w.navigator?.connection,profile=()=>connectionProfile(connection,w.innerWidth);
 const tasks=new Map(),successes=new Map(),origins=new Set();
 const metrics={started:0,loaded:0,failed:0,attempts:0,timeouts:0,cancelled:0,reused:0,peakActive:0,loadMs:0};
 let active=0,scheduled=false,observer=null,margin=-1;
 const now=()=>w.performance?.now?.()??Date.now();
 const raf=fn=>w.requestAnimationFrame?w.requestAnimationFrame(fn):w.setTimeout(fn,16);
 function schedule(){if(!scheduled){scheduled=true;raf(()=>{scheduled=false;pump()})}}
 function preconnect(url){try{const origin=new URL(url).origin;if(origins.has(origin)||origins.size>=4||profile().slow)return;origins.add(origin);const a=d.createElement('link');a.rel='preconnect';a.href=origin;d.head.append(a)}catch{}}
 function configureObserver(){const m=profile().margin;if(!w.IntersectionObserver||m===margin)return;observer?.disconnect();margin=m;observer=new w.IntersectionObserver(entries=>{for(const entry of entries){const t=tasks.get(entry.target);if(t){t.near=entry.isIntersecting;if(t.near)schedule()}}},{rootMargin:m+'px 0px',threshold:0});for(const t of tasks.values())if(t.state==='queued')observer.observe(t.frame)}
 function cleanup(t){w.clearTimeout(t.timer);t.im.onload=t.im.onerror=null}
 function release(t){if(t.state==='active')active--;cleanup(t);observer?.unobserve(t.frame);tasks.delete(t.frame);t.state='done';schedule()}
 function cancel(t){if(t.state==='active'){cleanup(t);t.im.removeAttribute('src');metrics.cancelled++}release(t)}
 function pause(t){cleanup(t);t.request++;t.im.removeAttribute('src');active--;t.state='queued';t.near=false;observer?.observe(t.frame);metrics.cancelled++}
 function paint(t,state){const {placeholder,im}=t;im.hidden=state!=='loaded';if(!placeholder)return;placeholder.hidden=state==='loaded';placeholder.classList.toggle('photo-loading',state==='loading');placeholder.classList.toggle('photo-failed',state==='failed');placeholder.setAttribute('aria-label',state==='loading'?'Загружаем фото':state==='loaded'?'Фото загружено':'Фото недоступно');const caption=placeholder.querySelector('span');if(caption)caption.textContent=state==='loading'?'Загружаем фото…':'Нет фото';let retry=placeholder.querySelector('button');if(retry)retry.remove();if(state==='failed'&&t.urls?.length){retry=d.createElement('button');retry.type='button';retry.className='photo-retry';retry.textContent='Повторить';retry.addEventListener('click',ev=>{ev.preventDefault();ev.stopPropagation();attach(im,t.product,{...t.options,resumeAt:t.nextOffset||0})});placeholder.append(retry)}}
 function remember(key,value){if(successes.size>=600)successes.delete(successes.keys().next().value);successes.set(key,value)}
 function attempt(t){
  if(t.state!=='active')return;
  if(!t.frame.isConnected){cancel(t);return}
  if(t.index>=t.plan.length||t.index>=t.startIndex+(profile().slow?3:5)){t.nextOffset=t.index<t.plan.length?t.index:0;metrics.failed++;paint(t,'failed');release(t);return}
  const choice=t.plan[t.index++],id=++t.request;
  metrics.attempts++;preconnect(choice.url);
  const fail=reason=>{if(t.state!=='active'||id!==t.request)return;cleanup(t);t.im.removeAttribute('src');if(reason==='timeout')metrics.timeouts++;if(t.options.onError)t.options.onError(choice.url,reason);attempt(t)};
  t.im.referrerPolicy=choice.policy;t.im.fetchPriority=t.visible?'high':'low';t.im.loading='eager';t.im.decoding='async';
  t.im.onload=()=>{if(t.state!=='active'||id!==t.request)return;const min=t.options.repaired?100:3;if(t.im.naturalWidth<min||t.im.naturalHeight<min){fail('placeholder');return}if(!t.frame.isConnected){cancel(t);return}remember(t.key,choice);metrics.loaded++;metrics.loadMs+=Math.max(0,now()-t.started);paint(t,'loaded');if(t.options.onLoad)t.options.onLoad(choice.url);release(t)};
  t.im.onerror=()=>fail('load-error');
  t.timer=w.setTimeout(()=>fail('timeout'),profile().timeout);
  t.im.src=choice.url;
 }
 function start(t){
  t.state='active';observer?.unobserve(t.frame);active++;metrics.started++;metrics.peakActive=Math.max(metrics.peakActive,active);t.started=now();
  t.urls=sources(t.product,t.frame.clientWidth,w.devicePixelRatio,profile());t.key=JSON.stringify(t.urls);
  const plan=t.urls.flatMap(url=>[{url,policy:'no-referrer'},...(t.options.repaired?[{url,policy:'strict-origin-when-cross-origin'}]:[])]);
  const remembered=successes.get(t.key);if(remembered){const i=plan.findIndex(x=>x.url===remembered.url&&x.policy===remembered.policy);if(i>0)plan.unshift(...plan.splice(i,1));metrics.reused++}
  t.plan=plan;t.index=Math.min(t.options.resumeAt||0,Math.max(0,plan.length-1));t.startIndex=t.index;if(!plan.length){paint(t,'failed');release(t);return}attempt(t)
 }
 function pump(){
  configureObserver();
  const p=profile(),h=w.innerHeight||800,eligible=[];
  for(const t of tasks.values()){
   if(!t.frame.isConnected){if(t.connected||t.state==='active'||now()-t.created>1000)cancel(t);continue}
   t.connected=true;const r=t.frame.getBoundingClientRect();if(!r.width||!r.height||!t.frame.getClientRects().length)continue;
   t.visible=r.bottom>0&&r.top<h;t.distance=t.visible?0:Math.min(Math.abs(r.bottom),Math.abs(r.top-h));
   if(t.state!=='queued')continue;
   // Observer handles overflow containers; rectangle check prioritizes viewport and is the fallback.
   if(observer?!t.near:!(r.bottom>=-p.margin&&r.top<=h+p.margin))continue;
   eligible.push(t)
  }
  eligible.sort((a,b)=>Number(b.visible)-Number(a.visible)||a.distance-b.distance||a.order-b.order);
  // If a user scrolls past prefetches, give the newly visible cards their slots.
  const visibleWaiting=eligible.filter(t=>t.visible).length;
  if(visibleWaiting&&active>=p.limit){const obsolete=[...tasks.values()].filter(t=>t.state==='active'&&!t.visible&&t.distance>0).sort((a,b)=>b.distance-a.distance);for(let i=0;i<Math.min(visibleWaiting,obsolete.length);i++)pause(obsolete[i])}
  for(const t of eligible){if(active>=p.limit)break;start(t)}
 }
 let order=0;
 function attach(im,product,options={}){
  const frame=im.parentElement;if(!frame)return;
  const previous=tasks.get(frame);if(previous)cancel(previous);
  const t={frame,im,product,options,placeholder:frame.querySelector('.photo-placeholder'),state:'queued',created:now(),connected:frame.isConnected,near:false,order:++order,request:0,urls:sources(product,240,1,profile())};
  im.alt=product.name||'Фото товара';im.hidden=true;paint(t,'loading');
  if(!t.urls.length){paint(t,'failed');return}
  tasks.set(frame,t);configureObserver();observer?.observe(frame);schedule();
 }
 w.addEventListener('scroll',schedule,{passive:true,capture:true});w.addEventListener('resize',schedule,{passive:true});connection?.addEventListener?.('change',schedule);
 if(w.MutationObserver){const mo=new w.MutationObserver(()=>{if(tasks.size)schedule()});mo.observe(d.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','open']})}
 return {attach,stats:()=>({...metrics,active,queued:[...tasks.values()].filter(t=>t.state==='queued').length,averageLoadMs:metrics.loaded?Math.round(metrics.loadMs/metrics.loaded):0,profile:profile()})};
}
return {create,sources,connectionProfile};
});
