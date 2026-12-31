(async function(){
'use strict';
const root=$('closet-page'), plan=$('pc-plan'), day=86400000;
const types={tee:'Футболка',shirt:'Рубашка',polo:'Поло',knit:'Свитер',hoodie:'Худи',jeans:'Джинсы',trousers:'Брюки',chinos:'Чиносы',shorts:'Шорты',sneakers:'Кеды',boots:'Ботинки',derby:'Туфли дерби',loafers:'Лоферы',jacket:'Куртка',coat:'Пальто',blazer:'Пиджак',overshirt:'Рубашка верхняя'};
const colors={white:'Белый',black:'Чёрный',gray:'Серый',navy:'Тёмно-синий',blue:'Синий',beige:'Бежевый',olive:'Оливковый',brown:'Коричневый',burgundy:'Бордовый',red:'Красный',green:'Зелёный',yellow:'Жёлтый',orange:'Оранжевый',pink:'Розовый',purple:'Фиолетовый'};
const box=(cls='pcrow')=>e('div',null,cls),label=t=>e('p',t,'pcnote');
function btn(t,fn,cls='pcbtn'){const b=e('button',t,cls);b.type='button';b.onclick=fn;return b}
function select(dict,val){const s=e('select');for(const [k,v] of Object.entries(dict))s.add(new Option(v,k));if(val)s.value=val;return s}
function field(t,input){const l=e('label',t);l.append(input);return l}
function input(ph,type='text'){let a=e('input');a.type=type;a.placeholder=ph;return a}
const dlg=e('dialog',null,'pcmodal');document.body.append(dlg);
function modal(title,...nodes){dlg.classList.remove('pc-product-sheet','pc-buy-sheet','pc-capsule-sheet','pc-shop-sheet','pc-wardrobe-sheet','pc-catalog-sheet','pc-compat-sheet','pc-garment-editor','pc-base-catalog','pc-direct-replacement');dlg.removeAttribute('aria-labelledby');if(dlg.contains(accountTools)){accountTools.hidden=true;$('account-page').append(accountTools)}let head=box();head.append(e('h2',title),btn('Закрыть',()=>dlg.close(),'pclink'));dlg.replaceChildren(head,...nodes);if(!dlg.open)dlg.showModal();dlg.scrollTop=0}
const toast=e('div',null,'pctoast');toast.role='status';document.body.append(toast);
function flash(t){toast.textContent=t;clearTimeout(flash.timer);flash.timer=setTimeout(()=>toast.textContent='',3200)}
const initial=()=>({today:null,until:0,items:[],looks:[],history:[],settings:{},shift:0});
let last=false,state=initial(),rev=0,mode='mine',picks=[],found=[],session=0;
const now=()=>Date.now()+state.shift;
const date=t=>new Date(t).toLocaleString('ru-RU',{dateStyle:'long',timeStyle:'short'});
const active=()=>state.until>now(),grace=()=>state.until>0&&!active()&&now()<state.until+14*day;
const expired=()=>state.until>0&&now()>=state.until+14*day;
const has=p=>state.items.some(i=>i.url===p.url);
let pending=false,online=false;
const authArrival=new URL(location.href);
const signupArrival=!authArrival.searchParams.has('recovery')&&authArrival.searchParams.has('code');
let stopSignupWait=()=>{};
const sb=window.supabase.createClient('https://maqhxkhltckttfwhyoqn.supabase.co','sb_publishable_PI-la72WM_8vQClRljs1NQ__O4I4FRp',{auth:{storageKey:'pclo-qa-session',flowType:'pkce'}});
let identity=null;
// A reference is account-relative, never a public URL or a bearer token.
const photoBucket='pclo-photos';
const photoRef=/^pclo-photo:([a-f0-9]{64}\.(?:webp|jpeg|png))$/;
const inlinePhoto=/^data:image\/(webp|jpeg|png);base64,/;
const photoUrls=new Map();
let photoOwner=null,photoGeneration=0,photoMigrateAt=0,photoMigrateScheduled=false;
function resetPhotoCache(owner=null){
 if(photoOwner===owner)return;
 photoOwner=owner;photoGeneration++;
 for(const rec of photoUrls.values())if(rec.url)URL.revokeObjectURL(rec.url);
 photoUrls.clear();
}
const photoObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
 for(const entry of entries)if(entry.isIntersecting){photoObserver.unobserve(entry.target);entry.target._pcloLoadPhoto?.();delete entry.target._pcloLoadPhoto}
},{rootMargin:'200px'}):null;
function displayPhoto(img,value,onError=()=>{},eager=false){
 if(!eager&&photoObserver&&img.loading==='lazy'&&photoRef.test(value||'')){
  const owner=state.owner,gen=photoGeneration;
  img._pcloLoadPhoto=()=>{if(state.owner===owner&&photoGeneration===gen)displayPhoto(img,value,onError,true)};
  photoObserver.observe(img);return
 }
 if(!photoRef.test(value||'')){if(value)img.src=value;return}
 const owner=state.owner,gen=photoGeneration;
 if(!owner||owner!==photoOwner){onError();return}
 const file=photoRef.exec(value)[1];
 let rec=photoUrls.get(file);
 if(!rec){
  rec={url:null,promise:null};
  rec.promise=(async()=>{
   const {data,error}=await sb.storage.from(photoBucket).download(owner+'/'+file);
   if(error||!data||photoOwner!==owner||photoGeneration!==gen)throw Error('photo unavailable');
   rec.url=URL.createObjectURL(data);return rec.url
  })().catch(err=>{if(photoUrls.get(file)===rec)photoUrls.delete(file);throw err});
  photoUrls.set(file,rec)
 }
 rec.promise.then(url=>{if(photoOwner===owner&&photoGeneration===gen&&img.dataset.pcPhoto===value)img.src=url},()=>{if(img.dataset.pcPhoto===value)onError()});
 img.dataset.pcPhoto=value;
}
function hasInlinePhotos(v){
 if(typeof v==='string')return inlinePhoto.test(v);
 return !!v&&typeof v==='object'&&Object.values(v).some(hasInlinePhotos);
}
async function storagePayload(payload,owner){
 const uploads=new Map();
 async function convert(v){
  if(typeof v==='string'&&inlinePhoto.test(v)){
   if(!uploads.has(v)){
    const mime=inlinePhoto.exec(v)[1],raw=atob(v.slice(v.indexOf(',')+1)),buf=Uint8Array.from(raw,x=>x.charCodeAt(0));
    if(buf.length>1048576)throw Error('photo_too_large');
    const file=hex(await crypto.subtle.digest('SHA-256',buf))+'.'+mime;
    uploads.set(v,(async()=>{
     const blob=new Blob([buf],{type:'image/'+mime}),path=owner+'/'+file;
     const {error}=await sb.storage.from(photoBucket).upload(path,blob,{contentType:blob.type,upsert:false,cacheControl:'60'});
     if(error){
      // A retry may find an immutable file already uploaded. Verify bytes before replacing the old value.
      if(!['409','Duplicate','ResourceAlreadyExists'].includes(String(error.statusCode||error.code)))throw Error('photo_upload_failed');
      const {data,error:readError}=await sb.storage.from(photoBucket).download(path);
      if(readError||!data||hex(await crypto.subtle.digest('SHA-256',await data.arrayBuffer()))!==file.split('.')[0])throw Error('photo_upload_failed')
     }
     return 'pclo-photo:'+file
    })())
   }
   return uploads.get(v)
  }
  if(Array.isArray(v)){const arr=[];for(const x of v)arr.push(await convert(x));return arr}
  if(v&&typeof v==='object'){const entries=[];for(const [k,x] of Object.entries(v))entries.push([k,await convert(x)]);return Object.fromEntries(entries)}
  return v
 }
 return convert(payload)
}
function schedulePhotoMigration(){
 if(photoMigrateScheduled||!active()||!state.signed||!hasInlinePhotos(state)||Date.now()-photoMigrateAt<300000)return;
 photoMigrateScheduled=true;const owner=state.owner;
 setTimeout(()=>{photoMigrateScheduled=false;void enqueueRequest(async()=>{
  if(state.owner!==owner||!active()||!online||!hasInlinePhotos(state))return;
  photoMigrateAt=Date.now();await requestNow('save',structuredClone(state),true,true)
 })},1500)
}

const pairKey='pclo-registration-device-v1';
document.documentElement.dataset.pcloAuthVersion='20261218-2';
const hex=b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('');
const pack=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
const unpack=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
const bytes=s=>new TextEncoder().encode(s);
function readPair(){
 try{
 const p=JSON.parse(localStorage.getItem(pairKey)||'null');
 if(p&&p.deadline>Date.now()&&p.secret&&p.key)return p;
 if(p)localStorage.removeItem(pairKey)
 }catch{}
 return null
}
function forgetPair(secret){
 try{if(readPair()?.secret===secret)localStorage.removeItem(pairKey)}catch{}
}
async function createPair(address){
 const secret=hex(crypto.getRandomValues(new Uint8Array(32)));
 const hash=hex(await crypto.subtle.digest('SHA-256',bytes(secret)));
 const keys=await crypto.subtle.generateKey({name:'RSA-OAEP',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['encrypt','decrypt']);
 const key=await crypto.subtle.exportKey('jwk',keys.privateKey);
 const publicKey=await crypto.subtle.exportKey('jwk',keys.publicKey);
 const p={secret,key,address:address.toLowerCase(),deadline:Date.now()+86400000};
 localStorage.setItem(pairKey,JSON.stringify(p));
 if(readPair()?.secret!==secret)throw new Error('registration_storage_unavailable');
 return {p,meta:{hash,publicKey}}
}
async function sealSession(verifier,session,user){
 const pair=user.user_metadata?.pclo_pair;
 if(!pair?.hash||!pair?.publicKey||!session)return false;
 const rsa=await crypto.subtle.importKey('jwk',pair.publicKey,{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt']);
 const aes=await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt']);
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const wrapped=await crypto.subtle.encrypt({name:'RSA-OAEP'},rsa,await crypto.subtle.exportKey('raw',aes));
 const payload=await crypto.subtle.encrypt({name:'AES-GCM',iv},aes,bytes(JSON.stringify({access_token:session.access_token,refresh_token:session.refresh_token})));
 const {error}=await verifier.rpc('pclo_confirm_publish',{h:pair.hash,payload:{wrapped:pack(wrapped),iv:pack(iv),body:pack(payload)}});
 if(error)throw error;
 return true
}
let claiming=false;
async function claimConfirmed(){
 if(claiming||document.hidden||signupArrival||authArrival.searchParams.has('pclo_confirm')||authArrival.searchParams.has('recovery'))return false;
 const p=readPair();if(!p)return false;
 claiming=true;
 try{
 const claim=async()=>{
 const fresh=readPair();if(fresh?.secret!==p.secret)return false;
 const {data:{session:current}}=await sb.auth.getSession();
 if(current){
 if(current.user.email?.toLowerCase()===p.address&&current.user.email_confirmed_at){forgetPair(p.secret);stopSignupWait();dlg.close();await check();navigatePage('account');return true}
 return false
 }
 const {data:env,error}=await sb.rpc('pclo_confirm_claim',{secret:p.secret,consume:false}).abortSignal(AbortSignal.timeout(12000));
 if(error||!env)return false;
 const rsa=await crypto.subtle.importKey('jwk',p.key,{name:'RSA-OAEP',hash:'SHA-256'},false,['decrypt']);
 const aes=await crypto.subtle.importKey('raw',await crypto.subtle.decrypt({name:'RSA-OAEP'},rsa,unpack(env.wrapped)),{name:'AES-GCM'},false,['decrypt']);
 const payload=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unpack(env.iv)},aes,unpack(env.body))));
 if(readPair()?.secret!==p.secret)return false;
 const {data:verified,error:verifyError}=await sb.auth.getUser(payload.access_token);
 if(verifyError||verified.user?.email?.toLowerCase()!==p.address||!verified.user.email_confirmed_at)return false;
 const {data,error:sessionError}=await sb.auth.setSession(payload);
 if(sessionError||!data.session)return false;
 forgetPair(p.secret);
 try{await sb.rpc('pclo_confirm_claim',{secret:p.secret,consume:true}).abortSignal(AbortSignal.timeout(5000))}catch{}
 stopSignupWait();dlg.close();await check();navigatePage('account');
 if(!state.signed)setTimeout(check,500);
 flash('Почта подтверждена. Добро пожаловать!');return true
 };
 return navigator.locks?await navigator.locks.request('pclo-registration-claim',claim):await claim()
 }catch{return false}finally{claiming=false}
}

if(signupArrival||authArrival.searchParams.has('pclo_confirm')){
 const screen=document.createElement('main');screen.className='confirm-screen';
 screen.style.cssText='position:fixed;inset:0;z-index:2147483647;background:#fff;color:#111;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:32px;font-family:IBM Plex Mono,monospace;gap:18px';

 const heading=document.createElement('h2');heading.textContent='Проверяем подтверждение…';
 const note=document.createElement('p');note.style.maxWidth='420px';
 screen.append(brandLogo(),heading,note);document.body.append(screen);
 let confirmed=false,transferred=false;
 try{
 const hash=authArrival.searchParams.get('token_hash');
 if(hash&&authArrival.searchParams.has('pclo_confirm')){
 const verifier=window.supabase.createClient('https://maqhxkhltckttfwhyoqn.supabase.co','sb_publishable_PI-la72WM_8vQClRljs1NQ__O4I4FRp',{auth:{storageKey:'pclo-confirm-only',persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 history.replaceState(null,'',location.pathname);
 const {data,error}=await verifier.auth.verifyOtp({token_hash:hash,type:'email'});
 confirmed=!error&&!!data.user?.email_confirmed_at;
 if(confirmed&&data.session){
 try{transferred=await sealSession(verifier,data.session,data.user)}catch(err){console.warn('P:CLO confirmation transfer:',err?.code||err?.name||'failed')}
 if(!transferred){
 // Older registrations have no device ticket. Keep the existing browser session.
 await sb.auth.setSession({access_token:data.session.access_token,refresh_token:data.session.refresh_token});
 }
 }
 }else{
 const {data}=await sb.auth.getSession();confirmed=!!data.session?.user?.email_confirmed_at;
 }
 }catch{}
 history.replaceState(null,'',location.pathname);
 heading.textContent=confirmed?'Почта подтверждена':signupArrival?'Вернись в приложение':'Не удалось подтвердить почту';
 note.textContent=confirmed?(transferred?'Вернись в исходную вкладку P:CLO. Вход завершится автоматически. Эту вкладку можно закрыть.':'Почта подтверждена. Вернись в приложение. Если вход не завершился автоматически, открой профиль или войди один раз.'):signupArrival?'Вернись в исходную вкладку P:CLO, чтобы проверить подтверждение и завершить вход.':'Ссылка недействительна или уже использована. Вернись в приложение и при необходимости запроси новое письмо.';
 return;
}
// Persist each capsule item once. Resolve references by URL, even after reordering.
function encodeCapsule(record){
 if(!record?.capsule||!record.looks?.length)return record;
 const ids=new Map(record.items.map((p,i)=>[p.url,'i'+i]));
 if(ids.size!==record.items.length||[...ids.keys()].some(u=>!u))throw Error('capsule_refs');
 const itemRefs=Object.fromEntries([...ids].map(([url,id])=>[id,url]));
 const combinations=record.looks.map(({items,...fields})=>{
  const refs=items.map(p=>ids.get(p.url));
  if(refs.some(id=>!id))throw Error('capsule_refs');
  return {...fields,refs}
 });
 const {looks,...rest}=record;
 return {...rest,capsuleFormat:2,itemRefs,combinations}
}
function decodeCapsule(record){
 if(record?.capsuleFormat!==2)return record;
 const {capsuleFormat,itemRefs,combinations,...rest}=record;
 const byUrl=new Map(rest.items.map(p=>[p.url,p]));
 const looks=combinations.map(({refs,...fields})=>{
  const items=refs.map(id=>byUrl.get(itemRefs[id]));
  if(items.some(p=>!p))throw Error('capsule_refs');
  return {...fields,items}
 });
 return {...rest,looks}
}
async function cloud(action,next){
 const {data:{session:current},error}=await sb.auth.getSession();
 if(error)throw error;
 identity=current?.user||null;
 if(!identity)return action==='state'?Response.json({signed:false}):new Response(null,{status:401});
 const {items,looks,settings,history,today}=next||{};
 let payload=next?{items,looks,settings,history,today}:null;
 if(action==='save'){if(state.owner!==identity.id)return new Response(null,{status:403});payload=await storagePayload({...payload,looks:payload.looks.map(encodeCapsule)},identity.id);if(new TextEncoder().encode(JSON.stringify(payload)).length>2097152)return new Response(null,{status:413})}
 const {data,error:err,status}=await sb.rpc('pclo_personal',{a:action==='state'&&!state.registered?'start':action,v:state.owner===identity.id?rev:0,owner_id:action==='state'?identity.id:state.owner,body:action==='renew'?{period:next?.period||'month'}:payload,nonce:crypto.randomUUID()}).abortSignal(AbortSignal.timeout(25000));
 if(err)return new Response(null,{status:status>=400?status:503});
 return Response.json(data)
}
let requestQueue=Promise.resolve();
function enqueueRequest(task){const job=requestQueue.then(task,task);requestQueue=job.catch(()=>false);return job}
function request(action='state',next){return enqueueRequest(()=>requestNow(action,next))}
async function requestNow(action='state',next,quietConflict=false,migrating=false){
 pending=true;
 const write=action!=='state';
 try{
  const r=await cloud(action,next);
  if(!r.ok){
   if(r.status===413){if(!migrating)flash('Не сохранено в облаке. Превышен лимит гардероба. Освободи место и повтори сохранение.');return false}
   if(r.status===429){if(!migrating)flash('Слишком много сохранений. Попробуй через минуту.');return false}
   if(write&&[401,403,409].includes(r.status)){if(!quietConflict||r.status!==409)flash('Доступ или данные изменились. Обновляю гардероб.');pending=false;await requestNow();return r.status===409&&quietConflict?'conflict':false}
   throw Error()
  }
  const {data,...info}=await r.json();
  if(Array.isArray(data?.looks))data.looks=data.looks.map(decodeCapsule);
  if(typeof info.signed!=='boolean')throw Error();
  const changed=state.owner!==info.owner||rev!==(info.rev||0);
  const redraw=changed||write||!online||last!==active()||expired()&&state.items.length;
  if(changed&&!write||action==='clear'||expired()){if(dailyDialog.open)dailyDialog.close();dlg.close();dlg.replaceChildren();found=[];votes=[];picks=[];pos=0;root.replaceChildren()}
  state={...initial(),...(data||(!write&&!changed&&!expired()?state:{})),...info,shift:info.serverTime?info.serverTime-Date.now():0};
  if(action==='clear')resetPhotoCache();resetPhotoCache(info.signed&&!expired()?info.owner:null);
  rev=info.rev||0;online=true;if(redraw)refresh();if(!write)schedulePhotoMigration();return true
 }catch(err){
  if(err?.message==='capsule_refs'){if(!migrating)flash('Не удалось проверить состав капсулы. Обнови гардероб перед повтором.');return false}
  if(err?.message==='photo_upload_failed'||err?.message==='photo_too_large'){if(!migrating)flash('Не удалось загрузить фото. Старые данные не изменились. Попробуй снова.');return false}
  online=false;profile();if(write&&!migrating)flash('Не удалось подтвердить сохранение. Проверь соединение и обнови профиль.');return false
 }finally{pending=false}
}
const check=()=>request();
async function save(change,{retry=true}={}){
 const owner=state.owner;
 return enqueueRequest(async()=>{
  if(!owner||state.owner!==owner)return false;
  if(!online)await requestNow();
  if(!active()||!online||state.owner!==owner){flash('Проверь подключение и доступ PRO');return false}
  for(let attempt=0;attempt<2;attempt++){
   const next=structuredClone(state);change(next);
   const result=await requestNow('save',next,attempt===0);
   if(result!=='conflict')return result;
   if(!retry){flash('Гардероб изменился на другом устройстве. Загружена актуальная версия, повтори правку.');return false}
   if(state.owner!==owner||!active()||!online)return false;
  }
  return false
 })
}
function localFit(){
 if(!active())return {};
 const {height,weight,top,bottom,shoes}=person();return {height,weight,top,bottom,shoes}
}
function profileDirection(){return active()&&Object.hasOwn(styleDirections,state.settings?.direction)?state.settings.direction:'auto'}
function refresh(){
 setStylistProfile(localFit());renderStyleFields();
 session++;last=active();picks=normalizeLookPins(state.items,picks);
 if(!active()){found=[];votes=[];pos=0;if(dailyDialog.open)dailyDialog.close()};
 if(!root.hidden)closet();profile();updateFavoriteCounts();if(currentPage==='favorites')renderFavorites();
 document.querySelectorAll('[data-mine]').forEach(b=>b.textContent=has({url:b.dataset.mine})?'В гардеробе':'+ В гардероб');
 document.querySelectorAll('[data-balance]').forEach(b=>b.update?.())
}
const notice='Тестовая версия · используй только тестовые фото. Реальных списаний нет.';
// Turnstile is activated only after an administrator configures the public site
// key and enables server-side CAPTCHA in Supabase Auth. No test keys in production.
let turnstileScript=null,activeCaptcha=null;
function disposeCaptcha(){if(activeCaptcha){activeCaptcha.remove();activeCaptcha=null}}
function captchaControl(){
 const key=window.PCLO_TURNSTILE_SITE_KEY||'';
 if(!key)return {node:null,token:()=>undefined,reset:()=>{},mount:()=>{},remove:()=>{}};
 const node=e('div'),status=label('Проверка безопасности…');node.append(status);let widget=null,token=null,disposed=false;
 function reset(){token=null;if(widget!==null)try{window.turnstile.reset(widget)}catch{}}
 function mount(){
  if(!turnstileScript)turnstileScript=new Promise((resolve,reject)=>{
   if(window.turnstile)return resolve();const script=e('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;script.onload=resolve;script.onerror=reject;document.head.append(script)
  }).catch(err=>{turnstileScript=null;throw err});
  turnstileScript.then(()=>{if(disposed||!node.isConnected)return;status.remove();widget=window.turnstile.render(node,{sitekey:key,theme:'auto',callback:t=>{token=t},'expired-callback':()=>{token=null},'error-callback':()=>{token=null}})},()=>{status.textContent='Не удалось загрузить проверку. Обнови страницу.'})
 }
 return {node,mount,token:()=>{if(!token)throw Error('captcha_required');return token},reset,remove:()=>{disposed=true;token=null;if(widget!==null)try{window.turnstile.remove(widget)}catch{}}}
}
dlg.addEventListener('close',()=>{if(!dlg.open)disposeCaptcha()});
function authForm(kind='login',next=()=>navigatePage('closet'),address=''){
 stopSignupWait();disposeCaptcha();
 const signup=kind==='signup',reset=kind==='reset',update=kind==='update';
 const f=e('form',null,'email-form'),email=input('name@example.com','email'),pass=input(signup?'Минимум 8 символов':'Пароль','password');
 email.required=pass.required=true;email.autocomplete='email';email.name='email';email.value=address;pass.name='password';pass.autocomplete=signup||update?'new-password':'current-password';pass.minLength=signup||update?8:1;
 const message=label('');message.role='status';
 const submit=btn(signup?'Создать аккаунт':reset?'Отправить письмо':update?'Сохранить пароль':'Войти',null,'pcbtn dark');submit.type='submit';
 if(!update)f.append(field('Электронная почта',email));
 if(!reset){
 const wrap=field(update?'Новый пароль':'Пароль',pass);
 const show=btn('Показать',()=>{pass.type=pass.type==='password'?'text':'password';show.textContent=pass.type==='text'?'Скрыть':'Показать'},'pclink reveal');wrap.append(show);f.append(wrap)
 }
 if(signup)f.append(label('7 дней бесплатно без карты. Тестовое продление без списания. Через 14 дней без продления удалим данные PRO. Аккаунт останется.'));
 const captcha=update?{node:null,token:()=>undefined,reset:()=>{},mount:()=>{},remove:()=>{}}:captchaControl();activeCaptcha=captcha;
 if(captcha.node)f.append(captcha.node);f.append(message,submit);
 const change=k=>authForm(k,next,email.value);
 if(!update)f.append(btn(signup||reset?'Уже есть аккаунт? Войти':'Создать аккаунт',()=>change(signup||reset?'login':'signup'),'pclink'));
 if(kind==='login'||signup)f.append(btn('Забыли пароль?',()=>change('reset'),'pclink'));
 if(kind==='login'||signup){
 const resend=btn('Отправить подтверждение повторно',async()=>{
 if(!email.reportValidity())return;
 resend.disabled=true;submit.disabled=true;message.textContent='Подождите…';
 try{
 const {error}=await sb.auth.resend({type:'signup',email:email.value.trim(),options:{emailRedirectTo:location.origin+'/',captchaToken:captcha.token()}});
 if(error)throw error;
 message.textContent='Если адрес ожидает подтверждения, письмо будет отправлено. Если аккаунт уже подтверждён, войди или восстанови пароль.';
 }catch(err){message.textContent=err.status===429||err.code==='over_email_send_rate_limit'?'Слишком много запросов. Попробуй позже.':'Не удалось запросить письмо. Проверь адрес и попробуй позже.'}
 finally{captcha.reset();resend.disabled=false;submit.disabled=false}
 },'pclink');f.append(resend);
 }
 f.onsubmit=async ev=>{
 ev.preventDefault();submit.disabled=true;message.textContent='Подождите…';
 const credentials={email:email.value.trim(),password:pass.value},url=location.origin+'/';
 try{
 const captchaToken=captcha.token();const pairing=signup?await createPair(credentials.email):null;
 const result=signup?await sb.auth.signUp({...credentials,options:{emailRedirectTo:url,captchaToken,data:{pclo_pair:pairing.meta}}}):reset?await sb.auth.resetPasswordForEmail(credentials.email,{redirectTo:url+'?recovery=1',captchaToken}):update?await sb.auth.updateUser({password:pass.value}):await sb.auth.signInWithPassword({...credentials,options:{captchaToken}});
 if(result.error)throw result.error;
 if(signup&&!result.data.session&&result.data.user?.identities?.length){
 pass.value='';credentials.password='';
 if(result.data.user.user_metadata?.pclo_pair?.hash!==pairing.meta.hash){forgetPair(pairing.p.secret);message.textContent='Письмо отправлено, но не удалось привязать это устройство для автоматического входа. Подтверди почту, затем войди вручную.';return}
 awaitSignup(credentials.email,next);return;
 }
 if(pairing)forgetPair(pairing.p.secret);
 if(reset||signup&&!result.data.session){pass.value='';message.textContent=reset?'Если аккаунт существует, письмо со ссылкой придёт на почту.':Array.isArray(result.data.user?.identities)&&result.data.user.identities.length===0?'Если ты уже регистрировался, войди или восстанови пароль. Если почта не подтверждена, запроси письмо повторно.':'Если адрес новый, проверь почту и спам. Если аккаунт уже есть, войди или восстанови пароль. При необходимости запроси подтверждение повторно.';return}
 if(!signup&&!reset&&!update){const p=readPair();if(p)forgetPair(p.secret)}
 dlg.close();await check();if(active())next();else navigatePage('account')
 }catch(err){
 message.textContent=err.message==='captcha_required'||err.code==='captcha_failed'?'Пройди проверку безопасности и попробуй снова.':err.message==='registration_storage_unavailable'?'Разреши сохранение данных сайта в браузере и попробуй снова.':err.status===429?'Слишком много попыток. Попробуй позже.':err.code==='invalid_credentials'?'Проверь почту и пароль.':err.code==='email_not_confirmed'?'Подтверди почту по ссылке из письма или нажми «Отправить подтверждение повторно».':err.code==='user_already_exists'?'Если аккаунт уже есть, войди или восстанови пароль.':err.code==='weak_password'?'Придумай более сложный пароль.':'Не удалось выполнить запрос. Проверь почту и подключение.'
 }finally{captcha.reset();submit.disabled=false}
 };
 modal(signup?'Регистрация':reset?'Восстановление пароля':update?'Новый пароль':'Вход в P:CLO',f,label(notice));captcha.mount()
}
function awaitSignup(address,next){
 disposeCaptcha();const captcha=captchaControl();activeCaptcha=captcha;
 const status=label('Ожидаем подтверждения почты…');status.role='status';
 const retry=btn('Я подтвердил почту',async()=>{if(!await claimConfirmed())status.textContent='Подтверждение ещё не получено. Проверь письмо.'},'pcbtn dark');
 const resend=btn('Отправить письмо повторно',async()=>{
 resend.disabled=true;
 try{const {error}=await sb.auth.resend({type:'signup',email:address,options:{emailRedirectTo:location.origin+'/',captchaToken:captcha.token()}});if(error)throw error;status.textContent='Запрос отправлен. Проверь почту и спам.'}
 catch{status.textContent='Не удалось отправить письмо. Попробуй позже.'}
 finally{captcha.reset();setTimeout(()=>{resend.disabled=false},60000)}
 },'pclink');
 stopSignupWait=()=>{};
 modal('Подтверди почту',label('Отправили письмо на '+address+'. Перейди по ссылке и вернись в приложение. Вход произойдёт автоматически, даже если ты открыл письмо в другом браузере.'),status,retry,...(captcha.node?[captcha.node]:[]),resend,btn('Изменить почту',()=>authForm('signup',next,address),'pclink'),btn('Войти вручную',()=>authForm('login',next,address),'pclink'));captcha.mount();
}
function authLink(){
 return btn('Выйти из аккаунта',async()=>{
 const pair=readPair();if(pair)forgetPair(pair.secret);
 const {error}=await sb.auth.signOut({scope:'local'});if(error)return flash('Не удалось выйти. Повтори попытку.');location.replace(location.pathname)
 },'pclink')
}
function gate(next){
 if(!online)return modal('Нет связи с PRO',btn('Повторить',async()=>{if(await check()){dlg.close();gate(next)}}));
 if(active())return next();
 if(state.signed){navigatePage('account');return}
 authForm('signup',next)
}
async function legacy(panel){
 try{
 if(!(await indexedDB.databases()).some(x=>x.name==='pclo-personal-qa'))return;
 const r=indexedDB.open('pclo-personal-qa');
 r.onsuccess=()=>{const db=r.result;if(!db.objectStoreNames.contains('profile'))return db.close();
 const q=db.transaction('profile').objectStore('profile').get(1);db.close();
 q.onsuccess=()=>{const x=q.result;
 if(x?.items?.length&&x.until+14*day>now()+(x.shift||0))panel.append(btn('Перенести вещи с устройства ('+x.items.length+')',()=>{
 if(!state.items.length&&!state.looks.length&&confirm('Загрузить местный гардероб, фото, историю и настройки в этот облачный аккаунт? Копия на устройстве останется.'))save(s=>{for(const k of ['items','looks','today','history','settings'])s[k]=x[k]??s[k]})
 }))}}
 }catch{}
}
let planView=false,period='year';
const accountTools=document.querySelector('.account-panel');accountTools.hidden=true;
const person=()=>state.settings?.profile||{};
const displayName=()=>person().name||identity?.user_metadata?.full_name||identity?.email?.split('@')[0]||'Гость';
const styleNames=styleDirections;
function asset(name,cls=''){
 const i=e('img',null,cls);i.alt='';i.src='./brand/'+name;return i
}
function avatar(small=false){
 const node=box('profile-avatar'+(small?' mini':''));
 const pic=asset(small?'mini.webp':'avatar.webp','portrait');
 if(inlinePhoto.test(person().photo||'')||photoRef.test(person().photo||''))displayPhoto(pic,person().photo);
 node.append(asset(small?'rim-mini.svg':'rim.svg','rim'),pic);return node
}
function iconButton(name,caption,fn,cls=''){
 const b=btn('',fn,'design-icon '+cls);b.setAttribute('aria-label',caption);b.append(asset(name+'.svg'));return b
}
function brandLogo(){
 const wrap=box('signature');wrap.append(asset('logo.png'));wrap.setAttribute('aria-label','P:CLO');wrap.setAttribute('role','img');return wrap
}
function showPlans(value=true){
 dlg.close();planView=value;profile();window.scrollTo({top:0,behavior:'instant'});
 plan.querySelector('h1')?.focus({preventScroll:true})
}
function invite(){
 const url=new URL(location.pathname,location.origin).href;
 const copy=async()=>{try{await navigator.clipboard.writeText(url);flash('Ссылка скопирована')}catch{const field=input('Ссылка');field.value=url;field.readOnly=true;modal('Пригласить друга',field);field.select()}};
 if(navigator.share)navigator.share({title:'P:CLO',text:'Попробуй собрать образ в P:CLO',url}).catch(err=>{if(err.name!=='AbortError')copy()});
 else copy()
}
function accessDescription(compact=false){
 if(!online)return 'Нет связи с профилем. Проверь подключение.';
 if(!state.registered)return 'Собирай образы в магазинах бесплатно. Войди, чтобы попробовать личный гардероб на 7 дней без карты.';
 if(expired())return 'Срок хранения истёк. Аккаунт и локальное избранное сохранены.';
 if(compact){
 const at=t=>new Date(t).toLocaleString('ru-RU',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
 return (active()?'Доступ до ':'Доступ истёк ')+at(state.until)+'.\nБез продления удалим данные PRO '+at(state.until+14*day)+'. Аккаунт и избранное останутся.'
 }
 return (active()?'Доступ до ':'Доступ закончился ')+date(state.until)+'.\nБез продления удалим вещи, фото, образы, историю и настройки '+date(state.until+14*day)+'. Аккаунт и локальное избранное останутся.'
}
function trialTime(){
 const seconds=Math.max(0,Math.ceil((Number(state.until)-now())/1000));
 if(!Number.isFinite(seconds))return '—';
 const d=Math.floor(seconds/86400),h=Math.floor(seconds/3600)%24,m=Math.floor(seconds/60)%60,z=seconds%60;
 const pad=n=>String(n).padStart(2,'0');
 return (d?d+' д ':'')+pad(h)+':'+pad(m)+':'+pad(z)
}
function membershipStatus(){
 if(online&&state.registered&&state.trial&&active()){
  const wrap=box('trial-wrap'),title=e('span','До конца пробного периода','trial-label'),timer=e('strong',trialTime(),'trial-timer');
  timer.setAttribute('role','timer');
  timer.setAttribute('aria-label','Оставшееся время пробного периода');
  wrap.append(title,timer,e('small','Данные хранятся ещё 14 дней после окончания.','trial-retention'));
  return wrap
 }
 return e('p',!online?accessDescription(true):!state.registered?'Собирай образы бесплатно. 7 дней PRO без карты.':active()?'Доступ до '+new Date(state.until).toLocaleDateString('ru-RU')+'. Данные хранятся ещё 14 дней после окончания.':grace()?'Данные PRO хранятся до '+date(state.until+14*day)+'.':'Срок хранения истёк. Аккаунт сохранён.','membership-copy')
}
function tickTrial(){
 const timer=plan.querySelector('.trial-timer');
 if(timer)timer.textContent=trialTime()
}
setInterval(()=>{if(!document.hidden)tickTrial()},1000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)tickTrial()});
// A private storage reference alone cannot be opened in an offline export.
async function exportPersonalData(event){
 const {owner,items,looks,settings,today,history}=state,gen=photoGeneration;
 if(!owner||expired())return;
 const control=event?.currentTarget;
 if(control)control.disabled=true;
 try{
  const snapshot={items,looks:looks.map(encodeCapsule),settings,today,history};
  const files=new Map();
  JSON.stringify(snapshot,(_,v)=>{if(typeof v==='string'&&photoRef.test(v))files.set(v,null);return v});
  const valid=()=>owner===state.owner&&gen===photoGeneration&&!expired();
  const chunks=['{"format":2,"photos":{'];
  let count=0;
  for(const ref of files.keys()){
   if(!valid())return;
   const file=photoRef.exec(ref)[1];
   const {data,error}=await sb.storage.from(photoBucket).download(owner+'/'+file);
   if(error||!data)throw Error('photo unavailable');
   const image=await new Promise((ok,fail)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=fail;reader.readAsDataURL(data)});
   if(!inlinePhoto.test(image))throw Error('invalid image');
   chunks.push(new Blob([(count++?',':'')+JSON.stringify(ref)+':'+JSON.stringify(image)]));
  }
  if(!valid())return;
  chunks.push('},'+JSON.stringify(snapshot).slice(1));
  const a=e('a');a.href=URL.createObjectURL(new Blob(chunks,{type:'application/json'}));a.download='personal.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }catch{flash('Не удалось скачать все данные и фотографии. Проверь соединение и повтори экспорт.')}
 finally{if(control)control.disabled=false}
}
function accountMenu(){
 const actions=box('profile-menu');
 if(identity)actions.append(label(identity.email));
 if(!online)actions.append(btn('Повторить подключение',check));
 if(!identity)actions.append(btn('Войти по почте',()=>authForm('login',()=>navigatePage('account')),'pcbtn dark'),btn('Создать аккаунт',()=>authForm('signup',()=>navigatePage('account'))));
 if(identity&&active())actions.append(btn('Редактировать профиль',()=>editData()));
 actions.append(btn('Подписка PRO',()=>showPlans()),btn('Пригласить друга',invite));
 if(state.registered&&!expired()){
 actions.append(btn('Скачать данные PRO',exportPersonalData));
 if(active()&&!state.items.length&&!state.looks.length)legacy(actions)
 }
 actions.append(accountTools);accountTools.hidden=false;
 if(state.registered&&!expired())actions.append(btn('Очистить данные PRO',async()=>{if(confirm('Безвозвратно удалить облачные вещи, фото, образы, историю и настройки?')&&await request('clear'))dlg.close()},'pclink danger'));
 if(identity)actions.append(authLink());
 actions.append(label(notice));modal('Настройки',actions)
}
function editData(focus='name'){
 if(!active())return state.signed?showPlans():authForm('signup',()=>navigatePage('account'));
 const user=person(),form=e('form',null,'measure-form'),avatarBox=avatar(true),file=input('','file'),err=label(''),fields={},grid=box('measure-grid');
 file.hidden=true;file.accept='image/png,image/jpeg,image/webp';
 const pick=btn('Выбрать фото',()=>file.click()),remove=btn('Убрать фото',()=>{photoData='';file.value='';delete avatarBox.lastChild.dataset.pcPhoto;avatarBox.lastChild.src='./brand/mini.webp';remove.hidden=true},'pclink');
 let photoData=user.photo||'';remove.hidden=!photoData;
 const top=box('user-photo');top.append(avatarBox,pick,remove,file);form.append(top);
 for(const [key,title,ph] of [['name','Имя','Как тебя называть?'],['gender','Пол'],['age','Возраст','25'],['height','Рост, см','190'],['weight','Вес, кг','78'],['top','Размер верха','M / 48'],['bottom','Размер низа','M / 46'],['shoes','Размер обуви','45']]){
 const x=key==='gender'?select({'':'Не указан',male:'Мужской',female:'Женский'},user[key]):input(ph,key==='age'?'number':'text');
 x.value=user[key]||'';if(key==='age'){x.min='1';x.max='120';x.step='1';x.inputMode='numeric'}else x.maxLength=key==='name'?48:10;
 if(['height','weight','shoes'].includes(key))x.inputMode='decimal';
 fields[key]=x;grid.append(field(title,x))
 }
 const submit=btn('Сохранить',null,'pcbtn dark');submit.type='submit';
 file.onchange=async()=>{if(!file.files[0])return;submit.disabled=true;pick.disabled=true;try{photoData=await compress(file.files[0]);delete avatarBox.lastChild.dataset.pcPhoto;avatarBox.lastChild.src=photoData;remove.hidden=false;err.textContent=''}catch(ex){err.textContent=ex.message}finally{submit.disabled=false;pick.disabled=false}};
 form.onsubmit=async ev=>{ev.preventDefault();submit.disabled=true;try{const profile={...user,photo:photoData};for(const [k,v] of Object.entries(fields))profile[k]=v.value.trim();
 if(await save(s=>s.settings.profile=profile)){dlg.close();flash('Профиль обновлён')}else err.textContent='Проверь соединение и свободное место.'}finally{submit.disabled=false}};
 form.append(grid,err,submit);modal('Мои данные',form);if(focus!=='none')fields[focus]?.focus()
}
function chooseStyle(){
 if(!active())return state.signed?showPlans():authForm('signup',()=>navigatePage('account'));
 const group=box('profile-menu');
 for(const [val,title] of Object.entries(styleNames))group.append(btn(title,async()=>{if(await save(s=>s.settings.direction=val)){dlg.close();found=[];preferences.direction='auto';preferences.ignoreProfile=false;savePreferences();flash('Сохранено для подбора образов')}},profileDirection()===val?'pcbtn dark':'pcbtn'));
 modal('Стиль образов',group)
}
function profile(){
 document.body.classList.toggle('show-plans',currentPage==='account'&&planView);
 if(planView)return renderPlans();
 const main=box('profile-layout'),top=box('profile-top'),actions=box('profile-actions'),pair=box('profile-pair'),card=box('membership');
 const bell=iconButton('bell','Уведомления',()=>modal('Уведомления',label(accessDescription()),btn('Посмотреть тарифы',()=>showPlans(),'pcbtn dark')),'profile-bell');
 const menu=iconButton('menu','Настройки',accountMenu,'profile-menu-icon');
 const title=e('h1',displayName());title.tabIndex=-1;
 const status=!online?'Нет связи':active()?(state.trial?'PRO · пробный период':'PRO'):grace()?'Light · только просмотр':'Light';
 const identityBlock=box('profile-identity');identityBlock.append(avatar(),title,e('p','Статус: '+status));top.append(bell,menu,identityBlock);
 actions.append(btn(!online?'Подключиться':identity?'Редактировать':'Войти',()=>!online?check():identity?editData():authForm('login',()=>navigatePage('account')),'white-action'),btn('Пригласить друга',invite,'line-action'));
 top.append(actions);
 const promote=btn(active()&&!state.trial?'Продлить PRO':'Перейти на PRO',()=>showPlans(),'membership-cta');
 promote.append(e('span','Тест без оплаты'));
 card.append(avatar(true),e('strong',displayName(),'membership-name'),membershipStatus(),promote);
 const wardrobe=btn('',()=>navigatePage('closet'),'wardrobe-peek');
 if(active()&&state.items.length){
 const grid=box('preview-grid');state.items.slice(0,6).forEach(x=>grid.append(photo(x)));wardrobe.append(grid)
 }else{
 wardrobe.append(asset('locked.webp','wardrobe-photo'),box('frost'));
 if(!active())wardrobe.append(asset('lock.svg','wardrobe-lock'))
 }
 wardrobe.append(e('span',active()&&!state.items.length?'Добавить вещи':'Твой гардероб','wardrobe-tag'));pair.append(card,wardrobe);
 const personal=box('personal-card'),choice=box('personal-choice'),data=box('data-card'),user=person();
 const style=btn(styleNames[profileDirection()],chooseStyle,'style-pick');style.append(asset('dropdown.svg'));
 choice.append(e('small','Персонализация'),e('p','Настрой свои параметры для удобного поиска'),style);
 const validAge=Number.isInteger(Number(user.age))&&Number(user.age)>=1&&Number(user.age)<=120;
 const age=btn('Возраст: '+(validAge?user.age:'не указан'),()=>editData('age'),'gender age-field');age.append(asset('down.svg'));
 const stats=box('data-fields');
 for(const [key,unit,desc] of [['height',' cm','Рост'],['top','','Размер верха'],['shoes','','Размер обуви'],['weight',' kg','Вес'],['bottom','','Размер низа']]){
 const v=user[key]?user[key]+unit:({height:'Рост',weight:'Вес',top:'Верх',bottom:'Низ',shoes:'Обувь'})[key];
 const b=btn(v,()=>editData(key),'data-field');b.setAttribute('aria-label',desc+' · '+v);stats.append(b)
 }
 stats.append(iconButton('edit','Изменить параметры',()=>editData('none'),'data-edit'));
 data.append(e('h2','Мои данные'),age,brandLogo(),stats);personal.append(choice,data);
 main.append(top,pair,personal);const beta=window.PCLOVisualBeta?.control(identity?.id||'');if(beta)main.append(beta);plan.replaceChildren(main)
}
function renderPlans(){
 const page=box('subscription-layout'),hero=box('plan-art'),title=e('h1','P:CLO PRO');
 title.tabIndex=-1;
 const back=iconButton('back','Вернуться в профиль',()=>showPlans(false),'plan-back');
 hero.append(asset('denim.webp','denim'),brandLogo(),back,e('span','Тестовый доступ','plan-badge'),title);
 const offers=e('fieldset',null,'offers');offers.append(e('legend','Тестовое продление без списания. Цены для примера.'));
 for(const annual of [true,false]){
 const row=e('label',null,'plan-row'),radio=input('','radio'),cost=box('plan-cost');
 radio.name='plan-period';radio.value=annual?'year':'month';radio.checked=period===radio.value;radio.onchange=()=>period=radio.value;
 cost.append(e('span',annual?'299 ₽ / мес':'399 ₽ / мес'));
 if(annual){cost.append(e('small','3 588 ₽ / год'));row.append(e('span','Выгода 25%','saving'))}
 row.append(radio,e('span',annual?'P:CLO PRO НА ГОД':'P:CLO PRO НА МЕСЯЦ'),cost);offers.append(row)
 }
 function confirmPlan(){
 if(!online)return modal('Нет связи',btn('Повторить',async()=>{if(await check())dlg.close()}));
 if(!identity)return authForm('signup',()=>navigatePage('account'));
 const annual=period==='year',confirmButton=btn('Подтвердить без списания',async()=>{
 confirmButton.disabled=true;
 try{if(await request('renew',{period:annual?'year':'month'})){dlg.close();showPlans(false);flash('PRO продлён на '+(annual?'год':'месяц')+'. Деньги не списаны.')}}finally{confirmButton.disabled=false}
 },'pcbtn dark');
 modal('Тестовое продление PRO',label(annual?'P:CLO PRO на год · 3 588 ₽':'P:CLO PRO на месяц · 399 ₽'),label('Реального списания и автопродления нет.'),confirmButton)
 }
 const links=box('plan-info');
 for(const [title,content] of [['Пользовательское соглашение','Это тестовая версия приложения. Для теста используй только тестовые фотографии.'],['Политика конфиденциальности','Избранное хранится в браузере. Гардероб и настройки PRO сохраняются в аккаунте. Через 14 дней после окончания доступа данные PRO удаляются.'],['Договор оферты','Тестовое оформление не списывает деньги. Автопродления нет.']]){
 links.append(btn(title,()=>modal(title,label(content),label('Полный документ пока не опубликован.')),'plan-doc'))
 }
 page.append(hero,offers,btn('Тестовое продление PRO',confirmPlan,'plan-order'),btn('Вернуться в профиль',()=>showPlans(false),'plan-later'),links);
 plan.replaceChildren(page)
}
function photo(p){
 let img=e('img');img.loading='lazy';img.alt=p.title||p.name;img.referrerPolicy='no-referrer';
 if(p.image){const fail=()=>img.replaceWith(e('span',p.name,'pcblank'));img.onerror=fail;displayPhoto(img,p.image,fail)}
 else return e('span',p.name,'pcblank');return img
}
function tile(p){
 const t=box('pctile');t.append(photo(p),e('strong',p.title||p.displayName||p.name));
 if(p.personal){t.append(label([colors[p.color_family],p.size].filter(Boolean).join(' · ')));if(has(p))t.append(label('✓ В гардеробе'))}
 else{t.append(label(productBrand(p)+' · '+money(p.price)));appendArticle(t,p)}
 return t
}
async function add(p,old,keepResults=false,keepOpen=false){
 if(!keepResults)found=[];
 if(!active())return gate(()=>add(p,old,keepResults,keepOpen));
 if(!old&&has(p)){navigatePage('closet');return}
 if(!old&&state.items.length>=300)return flash('Достигнут тестовый лимит 300 вещей');
 p={...p,personal:true,price:0,currency:'RUB',available:true};
 if(await save(s=>{
  if(old){s.items=s.items.map(x=>x.url===old.url?p:x);const update=l=>({...l,items:l.items.map(x=>x.url===old.url?stripPhoto(p):x),...(l.looks?{looks:l.looks.map(update)}:{})});s.looks=s.looks.map(update);if(s.today?.look)s.today.look=update(s.today.look)}
  else if(!s.items.some(x=>x.url===p.url))s.items.unshift(p)
 },{retry:!old})){if(!keepOpen)dlg.close();flash('Вещь сохранена в гардеробе');return true}return false
}
function offer(node,p){
 if(!/^https:\/\//.test(p.url))return;
 const b=btn(has(p)?'В гардеробе':'+ В гардероб',()=>gate(()=>has(p)?navigatePage('closet'):add(p)),'pclink');
 b.dataset.mine=p.url;node.append(b,btn('Подробнее о вещи',()=>productDetail(p),'pclink'))
}
function total(card,o){
 const t=label('');t.dataset.balance='';
 t.update=()=>{const items=o.items.filter(x=>!has(x));t.hidden=!active()||items.length===o.items.length;t.textContent='Осталось докупить · '+money(items.reduce((n,x)=>n+x.price,0))};
 t.update();card.querySelector('.lookhead').after(t)
}
async function compress(f){
 if(!/^image\/(png|jpeg|webp)$/i.test(f.type)||f.size>12*1024*1024)throw Error('Нужен JPEG, PNG или WebP до 12 МБ');
 const img=await createImageBitmap(f),k=Math.min(1,768/Math.max(img.width,img.height)),c=e('canvas');
 c.width=Math.max(1,Math.round(img.width*k));c.height=Math.max(1,Math.round(img.height*k));c.getContext('2d').drawImage(img,0,0,c.width,c.height);img.close();let result=c.toDataURL('image/webp',.8);for(const q of [.72,.62,.52]){if(result.length<=245760)break;result=c.toDataURL('image/webp',q)}return result
}
const garmentColorHex={white:'#fff',black:'#252525',gray:'#929496',navy:'#26374e',blue:'#81a4c2',beige:'#c8b69b',olive:'#82835b',brown:'#74523d',burgundy:'#743a4a',red:'#b84745',green:'#477950',yellow:'#e1bd52',orange:'#d48b4e',pink:'#ce9aaf',purple:'#917ca5'};
function garmentPalette(selectEl,{all=false}={}){
 const group=box('garment-palette');group.setAttribute('role','group');group.setAttribute('aria-label','Цвет вещи');
 const entries=all?[['','Все'],...Object.entries(colors)]:Object.entries(colors);
 for(const [key,title] of entries){
  const b=btn('',()=>{selectEl.value=key;group.sync();selectEl.dispatchEvent(new Event('change'))},'garment-color');
  b.dataset.color=key;const sw=box('garment-swatch');if(key)sw.style.backgroundColor=garmentColorHex[key];else sw.classList.add('garment-swatch-all');
  b.append(sw,e('span',title));group.append(b)
 }
 group.sync=()=>{for(const b of group.children)b.setAttribute('aria-pressed',String(b.dataset.color===selectEl.value))};
 selectEl.hidden=true;group.sync();return group
}
function editor(old){
 const name=input('Например, любимая рубашка'),size=input('Например, M'),type=select(types,old?.kind),color=select(colors,old?.color_family),file=input('','file'),err=label('');
 const uploader=box('upload-area garment-upload'),preview=e('img');preview.alt='Фото вещи';preview.hidden=!old?.image;if(old?.image)displayPhoto(preview,old.image);
 file.hidden=true;const choose=wardrobeButton('camera',old?.image?'Заменить фото':'Добавить фото',()=>file.click(),'wardrobe-upload-button');
 const uploadCopy=box('garment-upload-copy');uploadCopy.append(choose,label('JPEG, PNG или WebP · до 12 МБ'),e('small','Необязательно'));uploader.append(preview,uploadCopy,file);
 file.onchange=()=>{const f=file.files[0];if(f){if(!/^image\/(png|jpeg|webp)$/i.test(f.type)||f.size>12*1024*1024){err.textContent='Нужен JPEG, PNG или WebP до 12 МБ';file.value='';return}err.textContent='';const url=URL.createObjectURL(f);preview.onload=preview.onerror=()=>URL.revokeObjectURL(url);delete preview.dataset.pcPhoto;preview.src=url;preview.hidden=false;choose.replaceChildren(lookUIIcon('camera'),e('span','Заменить фото'))}};
 file.accept='image/jpeg,image/png,image/webp';name.maxLength=80;size.maxLength=24;name.value=old?.title||'';size.value=old?.size||'';
 const form=e('form',null,'wardrobe-editor-form garment-form'),titleField=field('Название',name);titleField.classList.add('wardrobe-wide');
 const colorSection=box('garment-color-section wardrobe-wide'),colorHead=box('garment-color-head'),chosen=e('strong',colors[color.value]);colorHead.append(e('span','Цвет'),chosen);const palette=garmentPalette(color);color.onchange=()=>{chosen.textContent=colors[color.value];palette.sync()};colorSection.append(colorHead,color,palette);
 const sizeField=field('Размер (необязательно)',size);
 form.append(titleField,field('Категория',type),sizeField,colorSection);
 const ok=btn('Сохранить вещь',null,'pcbtn dark wardrobe-modal-primary');ok.type='submit';err.setAttribute('role','status');
 form.append(err,ok);form.onsubmit=async ev=>{ev.preventDefault();if(ok.disabled)return;ok.disabled=true;err.textContent='';
  try{const image=file.files[0]?await compress(file.files[0]):old?.image;await add({name:types[type.value],title:name.value.trim()||types[type.value],kind:type.value,color_family:color.value,size:size.value.trim(),image,url:old?.url||'https://wardrobe.invalid/'+crypto.randomUUID()},old)}
  catch(ex){err.textContent=ex.message}finally{ok.disabled=false}
 };
 wardrobeModal(old?'Изменить вещь':'Добавить вещь',uploader,form);dlg.classList.add('pc-garment-editor')
}
let baseCategory='',baseQuery='';
function templates(){
 const list=box('wardrobe-grid wardrobe-catalog-grid'),query=input('Найти базовую вещь','search'),tools=box('wardrobe-catalog-tools base-catalog-tools'),status=e('p','','wardrobe-catalog-status'),tabs=box('wardrobe-categories base-catalog-categories');
 query.value=baseQuery;query.setAttribute('aria-label','Поиск базовых вещей');tabs.setAttribute('aria-label','Категории базовых вещей');
 const present=new Set(PCLO_BASE.map(x=>x.type));
 for(const [key,title] of [['','Все'],...Object.entries(types).filter(([k])=>present.has(k))]){const b=btn(title,()=>{baseCategory=key;draw();b.scrollIntoView({block:'nearest',inline:'nearest'})},'wardrobe-category');b.dataset.category=key;tabs.append(b)}
 tools.append(wardrobeSearch(query),tabs);
 function draw(){list.replaceChildren();let n=0;for(const x of PCLO_BASE){
  if(baseCategory&&baseCategory!==x.type)continue;
  if(query.value.trim()&&!([x.name,types[x.type],colors[x.color]].join(' ').toLowerCase().includes(query.value.trim().toLowerCase())))continue;
  let p={name:types[x.type],title:x.name,kind:x.type,color_family:x.color,url:'https://wardrobe.invalid/'+x.file,image:'./basics/'+x.file,personal:true};
  list.append(wardrobeCatalogCard(p,true));n++;
 }for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.category===baseCategory));status.textContent=n?n+' '+wardrobeWord(n):'Ничего не найдено. Измени поиск или категорию.'}
 query.oninput=()=>{baseQuery=query.value;draw()};draw();wardrobeModal('Базовые вещи',tools,status,list);dlg.classList.add('pc-base-catalog')
}
const caches=new Map();
async function catalog(host){
 if(host==='superstep.ru'&&!PCLOMultiBrand.stores[host])return [];
 if(!caches.has(host))caches.set(host,(async()=>{
  let data=await json('./catalogs/'+host+'.json');
  if(data.host!==host||data.blocked)return [];
  if((PCLOMultiBrand.stores[host]||GDESLON_STORES[host])&&(data.publicationApproved!==true||data.source!==(GDESLON_STORES[host]?'gdeslon-yml-private':'admitad-yml-private')||!Number.isFinite(Date.parse(data.generatedAt))||Date.now()-Date.parse(data.generatedAt)>72*3600000||Date.now()<Date.parse(data.generatedAt)))return [];
  data=await PCLOMultiBrand.expand(data,part=>json('./catalogs/'+part+'?v='+encodeURIComponent(data.generatedAt)));
  const rows=[];for(let i=0;i<data.products.length;i+=200){rows.push(...data.products.slice(i,i+200).filter(p=>{try{const u=new URL(p.url);return u.protocol==='https:'&&u.hostname===host&&['confirmed','store-confirmed'].includes(p.audienceStatus)&&p.available!==false&&p.currency==='RUB'&&p.price>0&&inspectProduct(p).type}catch{return false}}));if(i+200<data.products.length)await new Promise(r=>setTimeout(r,0));}
  return withVisualProfiles(await withVerifiedImages(rows.map(p=>({...p,catalogDate:data.generatedAt}))))
 })().catch(()=>{caches.delete(host);return []}));
 return caches.get(host)
}
const shops=()=>Object.fromEntries([...PREPARED_HOSTS].map(h=>[h,brandNames.get(h)||h]));
function storeCatalogCard(p,wardrobe,open,opts={}){
 const card=e('article',null,'store-catalog-card'),media=box('store-catalog-media'),picture=btn('',()=>open(p),'store-catalog-picture');picture.setAttribute('aria-label','Подробнее: '+productTitle(p));picture.append(opts.favorite?productMedia(p,false):photo(p));
 media.append(picture);if(!opts.favorite){const fav=productFavorite(p);fav.classList.add('store-catalog-fav');media.append(fav)}
 const info=btn('',()=>open(p),'store-catalog-info');info.append(e('small',productBrand(p)),e('strong',productTitle(p)),e('b',productPrice(p)));
 card.append(media,info);
 if(wardrobe){
  const action=wardrobeButton('plus','В гардероб',async()=>{
   if(action.disabled)return;action.disabled=true;action.replaceChildren(e('span','Добавляем…'));
   try{await add(p,undefined,false,!opts.favorite)}finally{paint()}
  },'store-catalog-action');
  function paint(){const owned=has(p);action.disabled=owned;action.replaceChildren(lookUIIcon(owned?'check':'plus'),e('span',owned?'В гардеробе':'В гардероб'));action.setAttribute('aria-label',owned?'Уже в гардеробе':('Добавить в гардероб: '+productTitle(p)))}
  paint();card.append(opts.favorite?favoriteCardActions(action,favoriteRemoveButton(()=>{if(isFavorite(p))toggleFavoriteItem(p)})):action)
 }else card.append(wardrobeButton('external','Подробнее',()=>open(p),'store-catalog-action'));
 const legal=box('store-catalog-legal');window.PCLOAffiliate?.disclose(legal,p);if(legal.childElementCount)card.append(legal);
 return card
}
function favoriteItemCard(p){return storeCatalogCard(p,true,item=>productDetail(item,undefined,{favoriteMedia:true}),{favorite:true})}
function browse(wardrobe=false){
 wardrobe=wardrobe===true;
 const categories={'':'Все',top:'Верх',bottom:'Низ',layer:'Второй слой',outer:'Верхняя одежда',shoe:'Обувь'};
 const q=input('Название или артикул','search'),shop=select({'':'Все магазины',...shops()}),color=select({'':'Все цвета',...colors}),low=input('От, ₽','number'),high=input('До, ₽','number'),sort=select({default:'По умолчанию',low:'Сначала дешевле',high:'Сначала дороже'});
 const shell=box('store-catalog-shell'),sticky=box('store-catalog-sticky'),tools=box('store-catalog-toolbar'),tabs=box('store-catalog-categories'),filterPanel=box('store-catalog-filters'),filterFields=box('store-catalog-fields'),actions=box('store-catalog-filter-actions'),appliedBar=box('store-catalog-applied'),header=box('store-catalog-results-heading'),list=box('store-catalog-grid'),count=e('strong','Загрузка…'),status=e('p','','store-catalog-status'),empty=box('store-catalog-empty'),more=btn('Показать ещё',()=>show(),'store-catalog-more');
 const clean=v=>String(v||'').toLowerCase().replace(/ё/g,'е').replace(/[^а-яa-z0-9]/gi,'');
 const indexed=new Map();let seq=0,rows=[],i=0,category='',applied={shop:'',manufacturer:'',color:'',low:'',high:''},timer=0,savedScroll=0,loading=false,filterOpen=false;const pageSize=24;
 low.min=high.min='0';low.step=high.step='1';low.inputMode=high.inputMode='numeric';
 q.setAttribute('aria-label','Название или артикул');sort.setAttribute('aria-label','Сортировка');count.setAttribute('aria-live','polite');status.setAttribute('role','status');
 const searchWrap=wardrobeSearch(q);searchWrap.classList.add('store-catalog-search');const clear=productIconButton('close','Очистить поиск',()=>{q.value='';clear.hidden=true;schedule(true)},'store-catalog-clear');clear.hidden=true;searchWrap.append(clear);
 const filterToggle=wardrobeButton('filter','Фильтры',()=>setFilterOpen(!filterOpen),'store-catalog-filter-toggle');filterToggle.setAttribute('aria-controls','store-catalog-filter-panel');
 const sortWrap=box('store-catalog-sort');sortWrap.append(lookUIIcon('sort'),sort);
 tools.append(filterToggle,sortWrap);sticky.append(searchWrap,tools);
 tabs.setAttribute('aria-label','Категории товаров');
 for(const [key,name] of Object.entries(categories)){const tab=btn(name,()=>{category=key;paintTabs();schedule(true)},'store-catalog-category');tab.dataset.category=key;tabs.append(tab)}
 function paintTabs(){for(const tab of tabs.children)tab.setAttribute('aria-pressed',String(tab.dataset.category===category))}
 paintTabs();
 const filterHeading=box('store-catalog-filter-heading');filterHeading.append(e('h3','Уточнить подборку'),btn('Сбросить',()=>{shop.value=color.value=low.value=high.value='';syncManufacturer();filterPalette.sync();err.hidden=true},'store-catalog-reset'));
 const budget=box('store-catalog-budget');budget.append(field('От',low),field('До',high));low.setAttribute('aria-label','Цена от, рублей');high.setAttribute('aria-label','Цена до, рублей');
 const budgetWrap=box('store-catalog-budget-wrap');budgetWrap.append(e('strong','Цена, ₽'),budget);
 const filterPalette=garmentPalette(color,{all:true}),colorWrap=box('store-filter-color');colorWrap.append(e('strong','Цвет'),color,filterPalette);
 const shopField=field('Магазин',shop);shopField.classList.add('store-filter-shop');
 const manufacturer=select({'':'Все бренды'}),manufacturerField=field('Бренд',manufacturer);manufacturerField.classList.add('store-filter-shop');
 function syncManufacturer(value=''){const brands=PCLOMultiBrand.stores[shop.value]?.brands;manufacturer.replaceChildren(new Option('Все бренды',''),...Object.keys(brands||{}).sort((a,b)=>a.localeCompare(b,'ru')).map(b=>new Option(b,b)));manufacturerField.hidden=!brands;manufacturer.value=Object.hasOwn(brands||{},value)?value:''}
 shop.addEventListener('change',()=>syncManufacturer());syncManufacturer();
 filterFields.append(shopField,manufacturerField,colorWrap,budgetWrap);const err=e('p','','store-catalog-error');err.setAttribute('role','alert');err.hidden=true;
 actions.append(btn('Показать товары',applyFilters,'store-catalog-apply'));filterPanel.append(filterHeading,filterFields,err,actions);filterPanel.id='store-catalog-filter-panel';filterPanel.hidden=true;
 const note=e('span','Цена и наличие уточняются в магазине.','store-catalog-note');header.append(count,note);
 shell.append(sticky,tabs,filterPanel,appliedBar,header,status,list,empty,more);empty.hidden=true;more.hidden=true;
 function syncInputs(){shop.value=applied.shop;syncManufacturer(applied.manufacturer);color.value=applied.color;low.value=applied.low;high.value=applied.high;filterPalette.sync()}
 function setFilterOpen(open){filterOpen=open;if(open){syncInputs();err.hidden=true}filterPanel.hidden=!open;filterToggle.setAttribute('aria-expanded',String(open))}
 function applyFilters(){
  const lo=Number(low.value||0),hi=Number(high.value||Infinity);
  if(low.validity?.badInput||high.validity?.badInput||lo<0||hi<lo){err.textContent='Укажи корректный диапазон цены.';err.hidden=false;return}
  applied={shop:shop.value,manufacturer:manufacturer.value,color:color.value,low:low.value,high:high.value};setFilterOpen(false);paintApplied();schedule(true)
 }
 function paintApplied(){
  const n=Number(!!applied.shop)+Number(!!applied.manufacturer)+Number(!!applied.color)+Number(!!(applied.low||applied.high));
  filterToggle.replaceChildren(lookUIIcon('filter'),e('span','Фильтры'));if(n)filterToggle.append(e('b',String(n),'store-catalog-filter-count'));filterToggle.classList.toggle('has-filters',n>0);
  appliedBar.replaceChildren();function chip(text,reset){const b=wardrobeButton('close',text,()=>{reset();syncInputs();paintApplied();schedule(true)},'store-catalog-filter-chip');b.setAttribute('aria-label','Убрать фильтр: '+text);appliedBar.append(b)}
  if(applied.shop)chip(shops()[applied.shop]||applied.shop,()=>{applied.shop='';applied.manufacturer=''});
  if(applied.manufacturer)chip(applied.manufacturer,()=>applied.manufacturer='');
  if(applied.color)chip(colors[applied.color]||applied.color,()=>applied.color='');
  if(applied.low||applied.high){const fmt=v=>Number(v).toLocaleString('ru-RU');const text=applied.low&&applied.high?fmt(applied.low)+'–'+fmt(applied.high)+' ₽':applied.low?'От '+fmt(applied.low)+' ₽':'До '+fmt(applied.high)+' ₽';chip(text,()=>{applied.low=applied.high=''})}
  appliedBar.hidden=!n
 }
 paintApplied();setFilterOpen(false);
 function schedule(now=false){clearTimeout(timer);loading=true;const ticket=++seq;const run=()=>{timer=0;return search(ticket)};timer=setTimeout(run,now?0:150)}
 async function indexHost(host){
  if(indexed.has(host))return indexed.get(host);
  const job=(async()=>{const data=await catalog(host),result=[];for(let i=0;i<data.length;i+=150){for(const p of data.slice(i,i+150)){const summary=catalogSummary(p);if(!summary)continue;const row={...p,...summary};result.push({p:row,key:clean([row.name,row.title,row.displayName,productArticle(row),shopLabel(row),PCLOMultiBrand.manufacturer(row)].filter(Boolean).join(' '))})}if(i+150<data.length)await new Promise(r=>setTimeout(r,0))}return result})();
  indexed.set(host,job);try{const result=await job;if(!result.length)indexed.delete(host);return result}catch(err){indexed.delete(host);throw err}
 }
 async function search(ticket){
  loading=true;list.setAttribute('aria-busy','true');status.textContent='Загружаем каталог…';status.hidden=false;more.hidden=true;empty.hidden=true;
  const hosts=applied.shop?[applied.shop]:[...PREPARED_HOSTS];
  try{
   const data=new Array(hosts.length);let cursor=0;async function lane(){while(cursor<hosts.length){if(ticket!==seq||!list.isConnected)return;const j=cursor++;data[j]=await indexHost(hosts[j])}}await Promise.all(Array.from({length:Math.min(4,hosts.length)},lane));if(ticket!==seq||!list.isConnected)return;
   const lo=Number(applied.low||0),hi=Number(applied.high||Infinity),query=clean(q.value);
   rows=data.flat().filter(({p,key})=>key.includes(query)&&(!applied.manufacturer||PCLOMultiBrand.manufacturer(p)===applied.manufacturer)&&(!category||p.category===category)&&(!applied.color||p.color_family===applied.color||p.colors?.includes(applied.color))&&p.price>=lo&&p.price<=hi).map(x=>x.p);
   if(sort.value!=='default')rows.sort((a,b)=>sort.value==='low'?a.price-b.price:b.price-a.price);
   i=0;count.textContent=rows.length.toLocaleString('ru-RU')+' '+(rows.length%100>=11&&rows.length%100<=14?'товаров':rows.length%10===1?'товар':rows.length%10>=2&&rows.length%10<=4?'товара':'товаров');
   const missing=data.some(a=>!a.length);status.textContent=missing?'Часть каталогов сейчас недоступна.':'';status.hidden=!missing;list.replaceChildren();show();
   empty.hidden=rows.length>0;
   if(!rows.length){empty.replaceChildren(lookUIIcon('search'),e('strong','Ничего не найдено'),e('p','Попробуй изменить запрос или фильтры.'),btn('Сбросить всё',()=>{q.value='';clear.hidden=true;category='';sort.value='default';applied={shop:'',manufacturer:'',color:'',low:'',high:''};syncInputs();setFilterOpen(false);paintApplied();paintTabs();schedule(true)},'store-catalog-apply'))}
  }catch{if(ticket===seq&&list.isConnected){status.textContent='Не удалось загрузить каталог. Попробуй ещё раз.';status.hidden=false;list.replaceChildren();count.textContent='Каталог недоступен';empty.hidden=false;empty.replaceChildren(btn('Повторить',()=>schedule(true),'store-catalog-apply'))}}
  finally{if(ticket===seq){loading=false;list.setAttribute('aria-busy','false')}}
 }
 function show(){for(const p of rows.slice(i,i+pageSize))list.append(storeCatalogCard(p,wardrobe,open));i+=pageSize;more.hidden=i>=rows.length;if(!more.hidden)more.textContent='Показать ещё · '+Math.min(pageSize,rows.length-i)}
 function open(p){savedScroll=dlg.scrollTop;++seq;clearTimeout(timer);productDetail(p,back)}
 q.oninput=()=>{clear.hidden=!q.value;schedule()};sort.onchange=()=>schedule(true);
 function back(){wardrobeModal(wardrobe?'Из магазина':'Каталог вещей',shell);dlg.classList.add('pc-catalog-sheet');dlg.scrollTop=savedScroll;if(loading||!i)schedule(true);else{const visible=rows.slice(0,i);list.replaceChildren(...visible.map(p=>storeCatalogCard(p,wardrobe,open)));dlg.scrollTop=savedScroll}}
 back()
}
function personalRow(p){
 const shorts=p.kind==='shorts',row={...p,color_family:p.color_family==='burgundy'?'red':p.color_family,description:p.color_family==='burgundy'?'бордовый':p.description,price:1,currency:'RUB',available:true};
 const typed=classify({...row,name:shorts?'Брюки':types[p.kind]||p.name});
 // Explicit wardrobe category is authoritative; the descriptive title supplies subtype, neckline and fit.
 const title=p.title||p.displayName||p.name;
 const named=!shorts&&title?classify({...row,category:typed?.category||row.category,name:title}):null;
 let x=named||typed;if(!x)return null;
 if(typed&&named&&named.subtype===named.category&&typed.subtype!==typed.category)x=classify({...row,category:typed.category,name:title,subtype:typed.subtype})||named;
 if(shorts){x.name=title;x.subtype='shorts'}
 if(x.category==='layer'&&x.subtype==='turtleneck'){x.neckline='high';x.standalone=true}
 x.price=0;x.personal=true;privateRows.add(x);return x
}
const lookOccasions={everyday:'На каждый день',office:'В офис',date:'На свидание',walk:'На прогулку',restaurant:'В ресторан',travel:'В поездку',event:'На мероприятие',university:'На учёбу',meeting:'На деловую встречу',weekend:'На выходные'};
const lookCategories={top:'Верх',layer:'Второй слой',bottom:'Низ',outer:'Верхняя одежда',shoe:'Обувь'};
function normalizeLookPins(items,urls){
 const requested=new Set(urls),byUrl=new Map(items.filter(p=>requested.has(p.url)).map(p=>[p.url,personalRow(p)])),result=[],categories=new Set();
 for(const url of requested){const p=byUrl.get(url);if(!p?.category||categories.has(p.category))continue;result.push(url);categories.add(p.category);if(result.length===4)break}
 return result
}
// The initial four anchors have one slot per category, in every selection mode.
// A finished capsule may still contain multiple alternatives of a category.
function toggleLookPin(draft,url,byUrl){
 if(draft.includes(url))return {urls:draft.filter(x=>x!==url)};
 const category=byUrl.get(url)?.category;if(!category)return {urls:draft};
 const previous=draft.find(u=>byUrl.get(u)?.category===category);
 if(previous)return {urls:draft.map(u=>u===previous?url:u),replaced:category};
 if(draft.length>=4)return {urls:draft,full:true};
 return {urls:[...draft,url]}
}
const personalItems=()=>state.items.map(personalRow).filter(Boolean);
const stripPhoto=p=>p.personal?{...p,image:undefined}:p;
const hydrate=p=>has(p)?personalRow(state.items.find(q=>q.url===p.url))||p:p;
const cleanLook=o=>({...o,items:o.items.map(stripPhoto),looks:o.looks?.map(x=>({...x,items:x.items.map(stripPhoto)}))});
function costOf(items){return [...new Map(items.map(p=>[p.url,p])).values()].reduce((v,p)=>v+(has(p)?0:p.price),0)}
function workerRun(args){
 const mine=args.mine||[],byUrl=new Map(mine.map(p=>[p.url,p]));
 function enrich(o){return {...o,items:o.items.map(p=>byUrl.get(p.url)||p),looks:o.looks?.map(enrich)}}
 return new Promise((ok,no)=>{
  const w=new Worker('./personal-worker.js?v=capsule-editorial-2'),timer=setTimeout(()=>{w.terminate();no(Error('Время подбора истекло'))},45000);
  w.onerror=ev=>{clearTimeout(timer);w.terminate();no(Error(ev.message||'Ошибка подбора'))};
  w.onmessage=ev=>{clearTimeout(timer);w.terminate();let d=ev.data;d.error?no(Error(d.error)):ok({...d,options:d.options.map(enrich)})};
  w.postMessage({...args,fitProfile:localFit(),preferences:args.preferences||{direction:profileDirection(),temperature:args.outfit?.config?.temperature??null},mine:mine.map(stripPhoto),outfit:args.outfit?cleanLook(args.outfit):undefined})
 })
}
// Dedicated product and shopping sheets share the same visual language as outfit cards.
function productTitle(p){return p.title||p.displayName||p.name||'Вещь'}
function productBrand(p){const brand=manufacturerLabel(p),store=brandNames.get(publishedHost(shopLabel(p)))||shopLabel(p);return brand===store||!store?brand:brand+' · '+store}
function productPrice(p){return new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB',minimumFractionDigits:0,maximumFractionDigits:2}).format(Number(p.price)||0)}
function productLink(p,text,cls){
 const a=e('a',text,cls);
 if(window.PCLOAffiliate)PCLOAffiliate.setLink(a,p);
 else{a.href=p.url;a.target='_blank';a.rel='noopener noreferrer'}
 return a
}
function productIconButton(kind,title,fn,cls='product-sheet-icon'){
 const b=btn('',fn,cls);b.append(lookUIIcon(kind));b.setAttribute('aria-label',title);b.title=title;return b
}
function productSheetHeader(title,back){
 const head=dlg.firstElementChild;
 head.className='product-sheet-header';
 head.replaceChildren();
 const heading=e('h2',title);heading.id='pc-product-sheet-heading';dlg.setAttribute('aria-labelledby',heading.id);
 if(back)head.append(productIconButton('chevron','Назад',back));
 head.append(heading,productIconButton('close','Закрыть',()=>dlg.close()));
}
function productFavorite(p){
 const b=productIconButton('heart','Добавить в избранное',ev=>{ev?.stopPropagation();toggleFavoriteItem(p)},'product-sheet-icon product-sheet-favorite');
 b.dataset.favoriteUrl=favoriteKey(p);paintFavoriteButton(b,isFavorite(p));return b
}
function productAction(kind,title,fn,sub){
 const b=btn('',fn,'product-sheet-action');const icon=box('product-action-icon'),copy=box('product-action-copy');
 icon.append(lookUIIcon(kind));copy.append(e('strong',title));if(sub)copy.append(e('small',sub));
 const arrow=box('product-action-arrow');arrow.append(lookUIIcon('chevron'));b.append(icon,copy,arrow);return b
}
function productDetail(p,back,opts={}){
 const owned=!!opts.owned,body=box('product-sheet-body'),hero=box('product-sheet-photo'),info=box('product-sheet-info'),headline=box('product-sheet-title'),actions=box('product-sheet-actions'),footer=box('product-sheet-footer');
 const img=opts.favoriteMedia?productMedia(p,false):photo(p);if(img.tagName==='IMG')img.loading='eager';hero.append(img);
 if(owned)headline.append(e('small','Мой гардероб','product-sheet-brand'));
 else headline.append(e('small',productBrand(p),'product-sheet-brand'));
 headline.append(e('h3',productTitle(p)));
 info.append(headline,owned?e('strong','В гардеробе','product-sheet-owned'):e('strong',productPrice(p),'product-sheet-price'));
 const spec=e('details',null,'product-sheet-spec'),summary=e('summary','Информация о вещи'),rows=box('product-sheet-spec-rows');
 function specRow(key,val){if(!val)return;const row=box('product-sheet-spec-row');row.append(e('span',key),e('strong',String(val)));rows.append(row)}
 specRow('Артикул',owned&&!opts.expandedSpec?'':productArticle(p));specRow('Цвет',colors[p.color_family]);specRow('Размер',p.size);
 if(opts.expandedSpec){specRow('Категория',types[p.kind]||({top:'Верх',bottom:'Низ',layer:'Второй слой',outer:'Верхняя одежда',shoe:'Обувь'})[personalRow(p)?.category]);if(owned&&/^https:\/\//.test(p.url)&&!p.url.startsWith('https://wardrobe.invalid/'))specRow('Бренд',productBrand(p));spec.open=true}
 if(!owned&&Number.isFinite(Date.parse(p.catalogDate)))specRow('Обновлено',date(Date.parse(p.catalogDate)));
 if(rows.childElementCount){spec.append(summary,rows)}
 if(owned){
  if(opts.replace)actions.append(productAction('swap','Заменить в образе',opts.replace));
  if(opts.edit)actions.append(productAction('edit','Изменить вещь',opts.edit));
  if(opts.remove)actions.append(productAction('trash','Удалить вещь',opts.remove));
  if(!opts.readOnly){const primary=btn('Собрать образ с вещью',()=>startOwned(p),'product-sheet-primary');primary.prepend(lookUIIcon('hanger'));footer.append(primary)}else footer.hidden=true;
 }else{
  if(opts.replace)actions.append(productAction('swap','Заменить в образе',opts.replace));
  actions.append(productAction('hanger','Собрать образ с вещью',()=>anchorForm(p)),productAction('wardrobe','Сочетать с моим гардеробом',()=>gate(()=>recommend(p))),productAction(has(p)?'check':'plus',has(p)?'В гардеробе':'Добавить в гардероб',()=>gate(()=>has(p)?(dlg.close(),navigatePage('closet')):add(p))));
  const primary=productLink(p,'Перейти в магазин','product-sheet-primary');primary.append(lookUIIcon('external'));footer.append(primary,productFavorite(p));
 }
 body.append(hero,info);if(actions.childElementCount)body.append(actions);if(rows.childElementCount)body.append(spec);
 if(!owned){const legal=box('product-sheet-legal');legal.append(e('p','Цена и наличие уточняются в магазине.'));window.PCLOAffiliate?.disclose(legal,p,{full:true});body.append(legal)}
 modal('О вещи',body,footer);dlg.classList.add('pc-product-sheet');productSheetHeader('О вещи',back);
}
function showPurchaseSheet(items,replace){
 // Recalculate missing items if the user has since added something to their wardrobe.
 const missing=items.filter(p=>!has(p)),cost=missing.reduce((n,p)=>n+(Number(p.price)||0),0),body=box('purchase-sheet-body'),summary=box('purchase-sheet-summary'),copy=box('purchase-sheet-summary-copy'),grid=box('purchase-sheet-grid');
 const count=missing.length,word=count%100>=11&&count%100<=14?'вещей':count%10===1?'вещь':count%10>=2&&count%10<=4?'вещи':'вещей';
 copy.append(e('span','Нужно докупить'),e('strong',count+' '+word));const total=box('purchase-sheet-total');total.append(e('span','Всего'),e('strong',productPrice({price:cost})));summary.append(copy,total);body.append(summary);
 function reopen(){showPurchaseSheet(items,replace)}
 for(const p of missing){
  const card=e('article',null,'purchase-item'),media=box('purchase-item-media'),open=()=>productDetail(p,reopen,{replace:replace?()=>replace(p):undefined});
  const imageButton=btn('',open,'purchase-item-photo');imageButton.setAttribute('aria-label','Подробнее: '+productTitle(p));imageButton.append(photo(p));
  media.append(imageButton,productFavorite(p));
  const details=btn('',open,'purchase-item-info');details.append(e('small',productBrand(p)),e('span',productTitle(p)),e('strong',productPrice(p)));
  const controls=box('purchase-item-actions'),store=productLink(p,'В магазин','purchase-item-store');store.append(lookUIIcon('external'));
  const addButton=productIconButton('plus','Добавить в гардероб',()=>gate(()=>has(p)?(dlg.close(),navigatePage('closet')):add(p)),'product-sheet-icon purchase-item-add');
  controls.append(store,addButton);card.append(media,details,controls);
  const disclosure=box('purchase-item-legal');window.PCLOAffiliate?.disclose(disclosure,p);if(disclosure.childElementCount)card.append(disclosure);
  grid.append(card)
 }
 if(missing.length){body.append(grid,e('p','Цена и наличие уточняются в магазине.','purchase-sheet-note'))}else body.append(e('p','Все вещи уже есть в гардеробе.','purchase-sheet-note'));
 modal('Что докупить',body);dlg.classList.add('pc-buy-sheet');productSheetHeader('Что докупить');
}

function anchorForm(p){
 const host=publishedHost(shopLabel(p)),budget=input('Общий бюджет, ₽','number'),season=select({any:'Любой сезон',summer:'Лето',mid:'Весна / осень',winter:'Зима'},$('season').value),msg=label('');budget.value=Math.max(Number($('budget').value)||20000,Math.ceil(p.price));budget.min=p.price;
 const run=btn('Подобрать в этом магазине',async()=>{
  let cap=Number(budget.value);if(!Number.isFinite(cap)||cap<p.price){msg.textContent='Бюджет должен покрывать выбранную вещь';return}
  run.disabled=true;msg.textContent='Подбираем…';
  try{const rows=await catalog(host),d=await workerRun({rows:[...rows.filter(x=>x.url!==p.url),p],cap,period:season.value,locks:[p.url],preferences:prefsSnapshot()});
   if(!d.options.length){msg.textContent='Не нашли сочетание. Попробуй изменить сезон или бюджет.';return}
   if(!dlg.open||!run.isConnected)return;
   switchSelectionMode('looks');resetResults();autoBrandMode=false;autoChosenHosts=[];selectedBrandHosts=new Set([host]);storeManufacturerFilters={};$('url').value='';$('season').value=season.value;$('min-budget').value='0';$('budget').value=String(cap);minimumLookFloor=0;minPriceManual=true;clearTimeout(minPriceTimer);++minPriceSerial;minPriceKey=priceContext();$('minimum-look-price').hidden=true;syncBudgetUI();refreshBrandSelection();
   activeFilters=currentFilters();activeCatalog=[...rows.filter(x=>x.url!==p.url),p];activeContext=filterContext();activeAnchor=[p.url];activeLooks=d.options;shownLooks=d.options.slice();activeDemo=false;dlg.close();navigatePage('selection');renderActive();$('more-wrap').hidden=false;$('results').scrollIntoView({block:'start'})
  }catch{msg.textContent='Не удалось загрузить каталог. Попробуй ещё раз.'}finally{run.disabled=false}
 },'pcbtn dark');
 modal('Образ с выбранной вещью',tile(p),field('Бюджет всего образа',budget),field('Сезон',season),msg,run)
}
async function recommend(p){
 if(!active())return;
 if(!state.items.length){modal('Сначала добавь свою вещь',label('Добавь одежду в гардероб, чтобы проверить сочетания.'),btn('Перейти в гардероб',()=>{dlg.close();navigatePage('closet')}));return}
 const body=box('compat-body'),preview=box('compat-product'),picture=box('compat-product-photo'),meta=box('compat-product-info');
 picture.append(photo(p));meta.append(e('small',productBrand(p)),e('strong',productTitle(p)),e('span',has(p)?'В гардеробе':productPrice(p)));preview.append(picture,meta);
 const season=select({any:'Любой сезон',summer:'Лето',mid:'Весна / осень',winter:'Зима'},state.settings.season||'any'),controls=box('compat-controls'),result=box('compat-results'),msg=e('p','','compat-message');msg.setAttribute('role','status');
 const go=btn('Проверить сочетания',run,'personal-look-primary');controls.append(field('Сезон',season),go);body.append(preview,controls,msg,result);
 let serial=0,painted=null;
 function open(){modal('Совместимость с гардеробом',body);dlg.classList.add('pc-compat-sheet');productSheetHeader('Совместимость с гардеробом');if(painted)paint(painted)}
 function paint(d){
  result.replaceChildren();const score=box('compat-score'),top=box('compat-score-top'),copy=box('compat-score-copy'),num=e('strong',d.score+'%','compat-score-number');
  copy.append(e('span','Совместимость'),e('small',d.truncated?'Предварительная оценка':d.score>=70?'Хорошо дополнит гардероб':d.score>=35?'Есть подходящие сочетания':d.score?'Подойдёт к части вещей':'Пока мало сочетаний'));top.append(copy,num);
  const meter=box('compat-meter'),bar=box('compat-meter-fill');bar.style.width=d.score+'%';meter.append(bar);meter.setAttribute('role','progressbar');meter.setAttribute('aria-label','Совместимость по найденным сочетаниям');meter.setAttribute('aria-valuemin','0');meter.setAttribute('aria-valuemax','100');meter.setAttribute('aria-valuenow',String(d.score));
  const stats=box('compat-stat-row'),stat=box('compat-stat'),combinations=box('compat-stat');stat.append(e('strong',d.partners.length+' из '+d.eligibleCount),e('span','Подходящие вещи'));combinations.append(e('strong',(d.truncated?'≥ ':'')+(d.count||d.partialCount||0)),e('span',d.count?'Готовые образы':'Неполные образы'));stats.append(stat,combinations);
  score.append(top,meter,stats,e('p','Оценка учитывает цвет, стиль и сочетаемость слоёв с вещами других категорий выбранного сезона.','compat-method'));
  const reasons=box('compat-reasons');
  if(d.partners.length){const matches=state.items.filter(q=>d.partners.includes(q.url)),palette=[...new Set(matches.map(q=>colors[q.color_family]).filter(Boolean))].slice(0,3);reasons.append(e('p','✓ Сочетается с '+d.partners.length+' '+(d.partners.length===1?'вещью':'вещами')+(palette.length?' · цвета: '+palette.join(', ').toLowerCase():'')+'.'))}
  if(!d.anchorSeason)reasons.append(e('p','Вещь не подходит для выбранного сезона.'));
  else if(d.eligibleCount>d.partners.length)reasons.append(e('p','Часть вещей не подходит по сочетанию слоёв, цвету или стилю.'));
  const categoryNames={top:'базовый верх',bottom:'брюки или джинсы',layer:'утепляющий слой',outer:'верхняя одежда',shoe:'обувь'};
  if(!d.count&&d.missing.length)reasons.append(e('p','Для полного образа не хватает: '+d.missing.map(k=>categoryNames[k]).join(', ')+'.'));
  if(!d.includeShoes)reasons.append(e('p','Образы рассчитаны без обуви.'));
  if(d.similar.length){const match=state.items.find(q=>q.url===d.similar[0]);reasons.append(e('p','У тебя уже есть похожая вещь'+(match?' — '+productTitle(match):'')+'.','compat-similar'))}
  result.append(score,reasons);
  if(!d.options.length){result.append(e('p',d.partners.length?'Есть подходящие вещи, но пока не хватает основы для целого образа.':'Попробуй другой сезон или добавь недостающие вещи в гардероб.','compat-empty'));return}
  const section=box('compat-looks'),header=box('compat-looks-head'),list=box('compat-look-list');
  header.append(e('h3',d.count?'Образы с этой вещью':'Возможные сочетания'),e('p','Из твоего гардероба и выбранной вещи.','compat-method'));
  if(!d.count)header.append(e('p','Показаны неполные комплекты, которые можно дополнить.','compat-method'));
  section.append(header,list);result.append(section);
  let shown=0;const more=btn('Показать ещё',addPage,'collection-secondary');
  function addPage(){for(const o of d.options.slice(shown,shown+4)){const card=lookView({...o,config:{cap:Math.max(1,p.price),period:season.value,occasion:'everyday'}},false,{back:open});if(o.complete===false){const note=publicOutfitNote(o);if(note)card.append(e('p',note,'compat-method'))}list.append(card)}shown+=4;more.hidden=shown>=d.options.length}
  section.append(more);addPage();
  if(d.options.length<(d.count||d.partialCount))section.append(e('p','Показываем до '+d.options.length+' лучших найденных вариантов.','compat-method'))
 }
 async function run(){
  const ticket=++serial;go.disabled=true;painted=null;msg.textContent='Проверяем совместимость…';result.replaceChildren();
  try{const d=await workerRun({task:'recommend',anchor:p,mine:personalItems(),cap:Math.max(1,p.price),period:season.value,preferences:{direction:'auto',includeShoes:prefsSnapshot().includeShoes}});if(ticket!==serial||!active()||!go.isConnected)return;painted=d;msg.textContent='';paint(d)}
  catch{if(ticket===serial&&go.isConnected)msg.textContent='Не удалось проверить сочетания. Попробуй ещё раз.'}
  finally{if(ticket===serial)go.disabled=false}
 }
 season.onchange=()=>run();open();run()
}
let requestedKind=null;
function startOwned(p){picks=[p.url];found=[];mode='mine';requestedKind='looks';dlg.close();navigatePage('looks')}
async function replaceCurrent(old,next,saved){
 if(!active())return;const key=outfitKey(old.items);
 next={...next,daily:old.daily,capsule:old.capsule,config:next.config||old.config,locked:next.locked||old.locked||[]};
 const matches=x=>personalFavoriteKey(x)===personalFavoriteKey(old);
 const persisted=saved||state.looks.some(matches);
 if(persisted){
  const ok=await save(s=>{s.looks=s.looks.map(x=>matches(x)?cleanLook(next):x);if(!old.capsule)updateDailySelection(s,key,next)},{retry:false});
  if(!ok)return false
 }
 const idx=found.findIndex(matches);if(idx>=0)found[idx]=next;
 dlg.close();
 if(idx>=0&&!root.hidden)closet();else if(!persisted)modal('Обновлённый образ',lookView(next));
 return true
}
function collectionWithout(o,url){
 const items=o.items.filter(p=>p.url!==url),locked=(o.locked||[]).filter(u=>u!==url);
 const next={...o,items,locked,total:costOf(items),complete:false};
 if(o.capsule){
  const keys=new Set(items.map(p=>p.url)),looks=(o.looks||[]).filter(l=>l.items.every(p=>keys.has(p.url))),usageByUrl=Object.fromEntries(items.map(p=>[p.url,0]));
  for(const l of looks)for(const p of l.items)usageByUrl[p.url]++;
  Object.assign(next,{looks,lookCount:looks.length,actualCount:items.length,requestedCount:o.requestedCount||o.items.length,usageByUrl,status:'partial',valid:false,config:{...o.config,count:items.length}});
  for(const field of ['distinctBaseCount','distinctUpperCount','distinctBottomCount','quality','dimensions','qualityMean','qualityLower','weakestItemQuality','weakLookCount','versatility','reach','score','independentUsage','partnerCounts','basePairs','coverage','minUsage','partnerCoverage','similarityPenalty','quotaPenalty','neutralShare','uniqueRoles','valuePenalty','cohesion','focus','mean','lower'])delete next[field];
 }
 return next
}
function openPersonalReplacement(o,index,apply,back){
 if(!active())return;
 const oldItem=o.items[index];if(!oldItem||(o.locked||[]).includes(oldItem.url))return;
 const cfg=o.config||{period:state.settings.season||'any',cap:Math.max(Number(state.settings.budget)||20000,costOf(o.items)),occasion:state.settings.occasion||'everyday'};
 const remaining=o.items.filter((_,i)=>i!==index),shopList=shops(),settings=state.settings||{},purchaseSource=o.items.some(p=>!has(p));
 const src=select({mine:'Только мои вещи',mix:'Мои вещи + магазин'},purchaseSource?'mix':'mine');
 const defaultHost=publishedHost(shopLabel(oldItem)),configured=(Array.isArray(settings.shops)?settings.shops:[]).filter(h=>Object.hasOwn(shopList,h));
 const initialHosts=[...new Set([...configured,...o.items.filter(p=>!has(p)).map(p=>publishedHost(shopLabel(p))).filter(h=>Object.hasOwn(shopList,h))])].slice(0,3);
 const defaultShop=Object.hasOwn(shopList,defaultHost)?defaultHost:settings.shop||Object.keys(shopList)[0];
 const shop=select({...((initialHosts.length>1)?{'selected':'Выбранные ранее магазины'}:{}),...shopList},initialHosts.length>1?'selected':initialHosts[0]||defaultShop);
 const budget=input('Бюджет','number');budget.min=1;budget.value=Math.max(1,Number(cfg.cap)||costOf(o.items));
 const body=box('direct-replacement-body'),current=box('direct-replacement-current'),thumb=box('direct-replacement-thumb'),copy=box('direct-replacement-copy');
 thumb.append(photo(oldItem));copy.append(e('small','Текущая вещь'),e('strong',productTitle(oldItem)),e('span',has(oldItem)?'В гардеробе':productPrice(oldItem)));current.append(thumb,copy);
 const controls=e('details',null,'direct-replacement-controls'),summary=e('summary','Источник и бюджет'),fields=box('direct-replacement-fields'),shopField=field('Магазин',shop),budgetField=field('Бюджет докупок, ₽',budget);
 const results=box('direct-replacement-results'),msg=e('p','','direct-replacement-status');msg.setAttribute('role','status');
 let serial=0,applying=false;
 const search=btn('Найти варианты',run,'product-sheet-primary');
 fields.append(field('Источник',src),shopField,budgetField,search);controls.append(summary,fields);
 body.append(current,controls,msg,results);
 function sync(){shopField.hidden=budgetField.hidden=src.value==='mine'}
 function live(ticket){return dlg.open&&body.isConnected&&ticket===serial&&active()}
 src.onchange=()=>{sync();run()};shop.onchange=()=>run();budget.oninput=()=>{serial++;results.replaceChildren();msg.textContent='Нажми «Найти варианты», чтобы применить бюджет.';search.disabled=false};
 async function run(){
  if(applying||!active())return;const ticket=++serial,cap=src.value==='mine'?Math.max(1,costOf(remaining)):Number(budget.value);
  results.replaceChildren();search.disabled=true;
  if(!Number.isFinite(cap)||cap<=0){msg.textContent='Укажи бюджет больше нуля.';search.disabled=false;return}
  msg.textContent='Ищем совместимые вещи…';
  try{
   const mine=personalItems(),old={...o,items:o.items.map(hydrate),total:costOf(o.items)},hosts=src.value==='mix'?(shop.value==='selected'?initialHosts:[shop.value]).filter(Boolean):[];
   const loaded=await Promise.all(hosts.map(catalog));
   if(!live(ticket))return;
   const rows=[...new Map([...loaded.flat().filter(p=>!has(p)&&p.price<=cap&&PCLOMultiBrand.allowed(p,settings.manufacturers||{})),...remaining.filter(p=>!has(p))].map(p=>[p.url,p])).values()];
   const d=await workerRun({mine,rows,period:cfg.period||'any',cap,count:o.items.length,occasion:cfg.occasion||'everyday',locks:(o.locked||[]).slice(),caps:!!o.capsule,task:'replace',outfit:old,index,preferences:{direction:cfg.direction||profileDirection(),includeShoes:o.includeShoes??prefsSnapshot().includeShoes,temperature:cfg.temperature??null}});
   if(!live(ticket))return;
   const options=d.options.filter(n=>n.items.length===o.items.length&&remaining.every(p=>n.items.some(q=>q.url===p.url))&&!n.items.some(p=>p.url===oldItem.url));
   msg.textContent=options.length?'Выбери вещь для замены.':'Не нашли совместимых вещей. Попробуй другой источник или бюджет.';
   for(const n of options.slice(0,24)){
    const item=n.items.find(p=>!remaining.some(q=>q.url===p.url));if(!item)continue;
    const card=box('direct-replacement-option'),media=box('direct-replacement-photo'),info=box('direct-replacement-info');
    media.append(photo(item));info.append(e('strong',productTitle(item)),e('span',has(item)?'В гардеробе':productPrice(item)),e('small','Покупки: '+productPrice({price:costOf(n.items)})+(o.capsule?' · '+(n.lookCount??n.looks?.length??0)+' сочетаний':'')));
    const choose=btn('Выбрать',async()=>{
     if(applying||!live(ticket))return;applying=true;for(const b of body.querySelectorAll('button,select,input'))b.disabled=true;
     try{const ok=await apply({...n,daily:o.daily,capsule:o.capsule,locked:(o.locked||[]).slice(),config:{...cfg,...n.config,cap,count:n.items.length}});
      if(ok!==false){if(body.isConnected)dlg.close();flash('Вещь заменена')}
      else if(body.isConnected){msg.textContent='Не удалось сохранить замену. Попробуй снова.'}
     }catch{if(body.isConnected)msg.textContent='Не удалось сохранить замену. Попробуй снова.'}finally{applying=false;if(body.isConnected)for(const b of body.querySelectorAll('button,select,input'))b.disabled=false}
    },'product-sheet-primary direct-replacement-choose');
    card.append(media,info,choose);if(!has(item))window.PCLOAffiliate?.disclose(card,item);results.append(card)
   }
  }catch{if(live(ticket))msg.textContent='Не удалось подобрать варианты. Попробуй ещё раз.'}
  finally{if(live(ticket))search.disabled=false}
 }
 modal('Заменить вещь',body);dlg.classList.add('pc-capsule-sheet','pc-direct-replacement');productSheetHeader('Заменить вещь',back);sync();run()
}
function editPersonalLook(o,index,saved=false){
 if(!active())return;
 let draft={...o,items:o.items.slice(),locked:[...(o.locked||[])]},running=false,serial=0;
 const cfg=o.config||{period:state.settings.season||'any',cap:Math.max(Number(state.settings.budget)||20000,costOf(o.items)),count:o.items.length,occasion:state.settings.occasion||'everyday'};
 const src=select({mine:'Только мои',mix:'Мои + магазин'},o.items.every(has)?'mine':'mix'),shop=select(shops(),state.settings.shop||'befree.ru'),budget=input('Бюджет','number'),msg=label(''),results=box('collection-editor-results');budget.value=cfg.cap;
 const cards=box('personal-look-grid collection-grid'),settings=box('collection-edit-settings'),bar=box('collection-edit-bar'),status=box('collection-editor-status');
 const saveButton=btn('Сохранить изменения',()=>replaceCurrent(o,draft,saved),'product-sheet-primary'),rebuild=btn('Пересобрать',()=>run('generate',0),'collection-secondary');
 rebuild.prepend(lookUIIcon('swap'));bar.append(rebuild,saveButton);
 const shopField=field('Магазин',shop),budgetField=field('Бюджет докупок, ₽',budget);settings.append(field('Источник',src),shopField,budgetField);
 function sync(){shopField.hidden=budgetField.hidden=src.value==='mine';status.textContent=draft.items.length+' вещей · закреплено '+draft.locked.length;rebuild.disabled=running||draft.locked.length===draft.items.length;saveButton.disabled=running;cards.replaceChildren();
  for(const [i,p] of draft.items.entries())cards.append(collectionItem(p,draft,{lock:()=>{if(running)return;draft={...draft,locked:draft.locked.includes(p.url)?draft.locked.filter(u=>u!==p.url):[...draft.locked,p.url]};results.replaceChildren();sync()},replace:()=>run('replace',i),remove:()=>{if(running||draft.locked.includes(p.url)||draft.items.length<=2)return;if(draft.capsule&&draft.items.length<=6)return flash('В капсуле должно остаться хотя бы 6 вещей. Попробуй замену.');draft=collectionWithout(draft,p.url);results.replaceChildren();sync()},editor:true,disabled:running}));
 }
 src.onchange=()=>{serial++;running=false;results.replaceChildren();msg.textContent='';sync()};
 shop.onchange=budget.oninput=()=>{serial++;running=false;results.replaceChildren();msg.textContent='';sync()};
 async function run(task,i){
  if(!active()||running)return;let cap=src.value==='mine'?1:Number(budget.value);if(!(cap>0)){msg.textContent='Укажи бюджет';return}
  if(task==='replace'&&draft.locked.includes(draft.items[i]?.url)){msg.textContent='Сначала сними закрепление этой вещи';return}
  if(task==='generate'&&draft.locked.length===draft.items.length){msg.textContent='Сними закрепление хотя бы с одной вещи';return}
  running=true;const ticket=++serial;sync();results.replaceChildren();msg.textContent='Подбираем варианты…';
  try{
   const mine=personalItems(),old={...draft,items:draft.items.map(hydrate),total:costOf(draft.items)};
   const rows=src.value==='mix'?[...(await catalog(shop.value)).filter(p=>!has(p)),...old.items.filter(p=>!has(p))]:old.items.filter(p=>!has(p)&&task==='replace');
   const uniq=[...new Map(rows.map(p=>[p.url,p])).values()];
   if(src.value==='mine'&&task==='replace'&&old.items.some((p,j)=>j!==i&&!has(p))){msg.textContent='В образе остаются покупки — выбери режим с магазином.';return}
   const d=await workerRun({mine,rows:uniq,period:cfg.period,cap,count:draft.items.length,occasion:cfg.occasion,locks:draft.locked.slice(),caps:!!draft.capsule,task,outfit:old,index:i,previous:[old]});
   if(!active()||!results.isConnected||ticket!==serial)return;
   msg.textContent=d.options.length?'Выбери вариант. Стоимость пересчитана.':'Нет подходящих вариантов. Измени бюджет, источник или закрепления.';
   for(const n of d.options.slice(0,12)){
    const c=box('collection-edit-option'),preview=box('collection-option-preview');const optionItems=task==='replace'?n.items.filter(x=>!old.items.some(y=>y.url===x.url)):n.items;
    for(const x of (optionItems.length?optionItems:n.items)) {const t=box('collection-option-item');t.append(photo(x),e('span',productTitle(x)));preview.append(t)}
    c.append(preview,e('strong','Докупить · '+productPrice({price:costOf(n.items)})),btn('Выбрать',()=>replaceCurrent(o,{...n,config:{...cfg,cap,count:n.items.length}},saved),'product-sheet-primary'));results.append(c)
   }
  }catch{if(ticket===serial)msg.textContent='Не удалось подобрать варианты'}finally{if(ticket===serial){running=false;sync()}}
 }
 const body=box('collection-editor-body');body.append(settings,status,cards,bar,msg,results);
 modal('Редактировать '+(o.capsule?'капсулу':'образ'),body);dlg.classList.add('pc-capsule-sheet');productSheetHeader(o.capsule?'Редактировать капсулу':'Редактировать образ');sync();
 if(index!=null)run('replace',index)
}

function dailySelection(s=state){return s.today?.look||s.looks.find(l=>outfitKey(l.items)===s.today?.key)||null}
function updateDailySelection(s,key,next){if(s.today?.key===key)s.today={...s.today,key:outfitKey(next.items),look:cleanLook(next)}}
function removePersonalFavorite(s,key,capsule=false){
 if(!capsule&&s.today?.key===key&&!s.today.look){const old=s.looks.find(l=>!l.capsule&&outfitKey(l.items)===key);if(old)s.today.look=cleanLook(old)}
 s.looks=s.looks.filter(l=>outfitKey(l.items)!==key||!!l.capsule!==capsule)
}
function chooseDailySelection(s,o){s.today={time:now(),key:outfitKey(o.items),look:cleanLook(o)}}
const personalFavoriteKey=o=>(o.capsule?'capsule:':'look:')+outfitKey(o.items);
const personalIsSaved=o=>state.looks.some(l=>personalFavoriteKey(l)===personalFavoriteKey(o));
const personalFavoritePending=new Set();
function paintPersonalFavorite(b,o){
 const yes=personalIsSaved(o),label=yes?'Убрать из избранного':'Сохранить '+(o.capsule?'капсулу':'образ');
 b.setAttribute('aria-pressed',String(yes));b.setAttribute('aria-label',label);b.title=label;b.classList.toggle('is-saved',yes);b.disabled=!active()||personalFavoritePending.has(personalFavoriteKey(o))
}
function refreshPersonalFavoriteButtons(){for(const b of document.querySelectorAll('[data-personal-favorite]'))b.paintPersonalFavorite?.()}
async function togglePersonalFavorite(o){
 const key=personalFavoriteKey(o);if(!active()||personalFavoritePending.has(key))return false;
 const was=personalIsSaved(o);personalFavoritePending.add(key);refreshPersonalFavoriteButtons();
 try{const ok=await save(s=>{if(was===false&&s.looks.some(l=>personalFavoriteKey(l)===key))return;if(was)removePersonalFavorite(s,outfitKey(o.items),!!o.capsule);else s.looks.unshift(cleanLook(o))});
  if(ok)flash(was?(o.capsule?'Капсула удалена из избранного':'Образ удалён из избранного'):(o.capsule?'Капсула сохранена':'Образ сохранён'));return ok
 }finally{personalFavoritePending.delete(key);refreshPersonalFavoriteButtons()}
}
function personalHeart(o,cls='personal-look-icon personal-look-save',after=()=>{},canAct=()=>true,onBusy=()=>{}){
 const heart=productIconButton('heart','Сохранить',async ev=>{ev?.stopPropagation();if(!canAct()||heart.disabled)return;onBusy(true);try{const ok=await togglePersonalFavorite(o);if(ok)after()}finally{onBusy(false);heart.paintPersonalFavorite()}},cls);
 heart.dataset.personalFavorite=personalFavoriteKey(o);heart.paintPersonalFavorite=()=>paintPersonalFavorite(heart,o);heart.paintPersonalFavorite();return heart
}
function completePublic(o,card){
 const missing=o.missing?.filter(k=>!o.items.some(p=>p.category===k))||[];
 if(!missing.length)return;
 const target=missing[0],sourceHosts=new Set(o.items.map(p=>publishedHost(shopLabel(p)))),shop=select(Object.fromEntries(Object.entries(shops()).filter(([k])=>!sourceHosts.has(k)))),budget=input('Дополнительный бюджет, ₽','number'),result=box('pcgrid'),msg=label('');budget.value=6000;budget.min=1;
 const run=btn('Найти недостающую вещь',async()=>{
  let extra=Number(budget.value);if(!(extra>0))return;run.disabled=true;msg.textContent='Ищем…';result.replaceChildren();
  try{const d=await workerRun({task:'complete',outfit:o,rows:await catalog(shop.value),period:activeFilters?.season||'any',cap:o.total+extra,preferences:activeFilters?.preferences});if(!result.isConnected)return;
   msg.textContent=d.options.length?'Выбери подходящий вариант':'Совместимой вещи в этом бюджете не найдено.';
   for(const n of d.options){const p=n.items.find(x=>!o.items.some(y=>y.url===x.url)),tileEl=tile(p);tileEl.append(label('Итого '+money(n.total)),btn('Добавить в образ',()=>{dlg.close();publicCopy({...n,locked:o.locked||[]})},'pcbtn dark'));result.append(tileEl)}
  }catch{msg.textContent='Каталог недоступен'}finally{run.disabled=false}
 },'pcbtn dark');
 modal('Дополнить комплект',label(publicOutfitNote(o)),field('Другой магазин',shop),field('Дополнительный бюджет',budget),run,msg,result,btn('Оставить как есть',()=>dlg.close()),btn('Использовать свои вещи · PRO',()=>gate(()=>ownComplete(o))))
}
async function ownComplete(o){
 if(!active())return;
 const result=box('pcgrid'),msg=label('Проверяем твой гардероб…');modal('Дополнить из гардероба',msg,result);
 try{
  const d=await workerRun({task:'complete',outfit:o,mine:personalItems(),cap:Math.max(1,o.total),period:o.season||'any'});
  if(!active()||!result.isConnected)return;msg.textContent=d.options.length?'Подходящие вещи из твоего гардероба':'В гардеробе не нашлось совместимой вещи этой категории.';
  for(const x of d.options)result.append(lookView(x))
 }catch{msg.textContent='Не удалось проверить гардероб'}
}
function publicCopy(o){const host=box();render(host,[o],false);const saveBtn=saveResultButton(o,()=>o,{label:'Сохранить копию'});saveBtn.classList.add('pcbtn','dark');modal('Обновлённый образ',host,saveBtn)}
function sharedReplace(o,i){
 const p=o.items[i],host=publishedHost(shopLabel(p)),shop=select(shops(),host),budget=input('Общий бюджет, ₽','number'),result=box('pcgrid'),msg=label('');budget.value=o.total||o.items.reduce((n,x)=>n+x.price,0);
 const run=btn('Найти аналог',async()=>{let cap=Number(budget.value);if(!(cap>0))return;run.disabled=true;msg.textContent='Ищем…';result.replaceChildren();
 try{let old={...o,items:o.items.map(classify)};if(old.items.some(x=>!x))throw Error();const rows=await catalog(shop.value),d=await workerRun({task:'replace',outfit:old,index:i,rows:[...rows,...old.items],cap,period:'any'});
 if(!result.isConnected)return;msg.textContent=d.options.length?'Выбери аналог':'Совместимых вариантов нет.';
 for(const n of d.options.slice(0,12)){const t=tile(n.items[i]);t.append(label('Итого '+money(n.total)),btn('Выбрать',()=>publicCopy(n),'pcbtn dark'));result.append(t)}
 }catch{msg.textContent='Не удалось найти аналог'}finally{run.disabled=false}
 },'pcbtn dark');modal('Заменить вещь из публикации',tile(p),field('Магазин',shop),field('Бюджет всего образа',budget),run,msg,result)
}
function collectionItem(p,o,opts={}){
 const owned=has(p),locked=(o.locked||[]).includes(p.url),wrap=box('collection-item'+(locked?' personal-look-locked':'')),picture=box('personal-look-picture'),caption=box('personal-look-caption'),t=btn('',()=>opts.editor?opts.lock?.():productDetail(p,opts.back,{owned,replace:opts.disabled||locked?undefined:opts.replace}),'personal-look-item');
 if(opts.editor)t.setAttribute('aria-label',(locked?'Открепить ':'Закрепить ')+productTitle(p));
 picture.append(photo(p));caption.append(e('span',productTitle(p)),e('strong',owned?'✓ В гардеробе':productPrice(p),owned?'owned-label':'purchase-label'));t.append(picture,caption);wrap.append(t);
 if(!owned)window.PCLOAffiliate?.disclose(wrap,p);
 if(locked){const pin=productIconButton('lock','Снять закрепление',opts.lock||(()=>{}),'collection-pin');pin.disabled=!!opts.disabled||!opts.lock;wrap.append(pin)}
 if(opts.lock||opts.replace||opts.remove){
  const details=e('details',null,'collection-item-menu'),trigger=e('summary');trigger.setAttribute('aria-label','Действия: '+productTitle(p));trigger.append(lookUIIcon('more'));
  const menu=box('collection-item-menu-list');
  const action=(icon,title,fn,disabled=false)=>{const b=productAction(icon,title,()=>{details.open=false;fn()});b.disabled=disabled||!!opts.disabled;menu.append(b)};
  if(opts.replace)action('swap','Заменить вещь',opts.replace,locked);
  if(opts.lock)action('lock',locked?'Открепить вещь':'Закрепить вещь',opts.lock);
  if(!owned&&!opts.editor){action('heart',isFavorite(p)?'Убрать из избранного':'В избранное',()=>toggleFavoriteItem(p));action('plus','Добавить в гардероб',()=>gate(()=>add(p,null,true)))}
  if(opts.remove)action('close','Удалить из '+(o.capsule?'капсулы':'образа'),opts.remove,locked||o.items.length<=2);
  details.append(trigger,menu);wrap.append(details)
 }
 return wrap
}
function showCapsuleCombinations(o,index=0,back){
 const all=o.looks||[];if(!all.length)return;
 let i=Math.max(0,Math.min(index,all.length-1));const body=box('collection-combinations'),nav=box('collection-combination-nav'),host=box('collection-combination-host');
 const prev=productIconButton('chevron','Предыдущее сочетание',()=>{i--;draw()}),next=productIconButton('chevron','Следующее сочетание',()=>{i++;draw()},'product-sheet-icon personal-next'),counter=e('span');
 nav.append(prev,counter,next);body.append(nav,host);
 function draw(){i=Math.max(0,Math.min(i,all.length-1));counter.textContent='Сочетание '+(i+1)+' из '+all.length;prev.disabled=i===0;next.disabled=i===all.length-1;host.replaceChildren(lookView({...all[i],items:all[i].items.map(hydrate),config:o.config,capsule:false},false,{back:()=>showCapsuleCombinations(o,i,back),combination:true}))}
 modal('Сочетания капсулы',body);dlg.classList.add('pc-capsule-sheet');productSheetHeader('Сочетания капсулы',back);draw()
}
// Group display only: keep the original array index for replacement and other actions.
function personalCapsuleGroups(items){
 const categories=[['top','Базовый верх'],['layer','Второй слой'],['bottom','Брюки и джинсы'],['outer','Верхняя одежда'],['shoe','Обувь'],['other','Другие вещи']];
 const groups=categories.map(([key,title])=>({key,title,entries:[]})),byKey=new Map(groups.map(g=>[g.key,g]));
 items.forEach((p,index)=>{const category=p.category||hydrate(p)?.category||inspectProduct(p)?.type;(byKey.get(category)||byKey.get('other')).entries.push({p,index})});
 return groups.filter(g=>g.entries.length)
}
function lookView(o,saved=false,opts={}){
 const card=box('personal-look-card collection-card');
 function draw(){
  card.replaceChildren();const cost=costOf(o.items),missing=o.items.filter(p=>!has(p)),key=outfitKey(o.items),already=personalIsSaved(o),head=box('personal-look-header'),copy=box('personal-look-heading'),price=box('personal-look-price'),grid=box('personal-look-grid collection-grid');
  const title=o.capsule?'Моя капсула':o.daily?'Образ дня':'Образ';
  copy.append(e('h2',title),e('small',o.items.length+' вещей · '+(o.capsule?(o.lookCount??o.looks?.length??0)+' сочетаний':'Из гардероба: '+(o.items.length-missing.length))));
  if(o.capsule&&Number.isFinite(o.distinctBaseCount))copy.append(e('small','Разных сочетаний верха и низа: '+o.distinctBaseCount));
  price.append(e('small',missing.length?'Докупить на':'Покупки'),e('strong',missing.length?productPrice({price:cost}):'Не нужны'));head.append(copy,price);card.append(head);
  async function change(next){
   const old=o,oldKey=outfitKey(old.items),ix=found.findIndex(x=>personalFavoriteKey(x)===personalFavoriteKey(old)),y=window.scrollY;
   if(personalIsSaved(old)){const ok=await save(s=>{s.looks=s.looks.map(l=>personalFavoriteKey(l)===personalFavoriteKey(old)?cleanLook(next):l);if(!old.capsule)updateDailySelection(s,oldKey,next)},{retry:false});if(!ok)return false}
   if(ix>=0)found[ix]=next;o=next;draw();
   if(ix>=0&&!root.hidden&&!card.isConnected){closet();window.scrollTo({top:y,behavior:'instant'})}
   return true
  }
  function directSwap(i){
   if(!active()||!o.items[i])return;
   const onMain=card.isConnected&&!dlg.contains(card);
   function reopen(){if(onMain){dlg.close();return}modal(o.capsule?'Моя капсула':'Мой образ',card);dlg.classList.add('pc-capsule-sheet');productSheetHeader(o.capsule?'Моя капсула':'Мой образ',opts.back)}
   openPersonalReplacement(o,i,async next=>{const ok=await change(next);if(ok&&dlg.open)reopen();return ok},onMain?undefined:reopen)
  }
  function itemCard(p,i){
   const locked=(o.locked||[]).includes(p.url);
   return collectionItem(p,o,{back:opts.back,lock:active()?()=>change({...o,locked:locked?(o.locked||[]).filter(u=>u!==p.url):[...(o.locked||[]),p.url]}):null,replace:active()?()=>directSwap(i):null,remove:active()?()=>{if(!locked&&o.capsule&&o.items.length<=6)return flash('В капсуле должно остаться хотя бы 6 вещей. Попробуй замену.');if(!locked&&o.items.length>2&&confirm('Убрать вещь из '+(o.capsule?'капсулы':'образа')+'? Из гардероба она не удалится.'))change(collectionWithout(o,p.url))}:null})
  }
  if(o.capsule){
   const grouped=box('personal-capsule-groups');
   for(const group of personalCapsuleGroups(o.items)){
    const section=e('section',null,'personal-capsule-section'),head=box('personal-capsule-section-head'),title=e('h3',group.title),count=e('span',String(group.entries.length),'personal-capsule-section-count'),items=box('personal-look-grid collection-grid');
    section.setAttribute('aria-label',group.title);count.setAttribute('aria-label',lookPlural(group.entries.length,'вещь','вещи','вещей'));head.append(title,count);
    for(const {p,index} of group.entries)items.append(itemCard(p,index));
    section.append(head,items);grouped.append(section)
   }
   card.append(grouped)
  }else{for(const [i,p] of o.items.entries())grid.append(itemCard(p,i));card.append(grid)}
  if(o.capsule&&missing.length){
   const count=o.looks?.length||0,combinations=btn('',()=>showCapsuleCombinations(o,0,opts.back),'collection-combinations-button');const left=box('collection-combinations-copy');left.append(e('strong','Смотреть сочетания'),e('span',count?count+' сочетаний'+(o.distinctBaseCount?' · разных основ: '+o.distinctBaseCount:''):'Пока нет подходящих сочетаний'));combinations.append(lookUIIcon('hanger'),left,lookUIIcon('chevron'));combinations.disabled=!count;card.append(combinations)
  }
  if(active()){
   const lockedItems=o.items.filter(p=>(o.locked||[]).includes(p.url));
   if(lockedItems.length){const rebuild=btn('',()=>editPersonalLook(o,null,saved),'collection-rebuild');const thumbs=box('collection-rebuild-thumbs');for(const p of lockedItems.slice(0,3))thumbs.append(photo(p));const text=box('collection-rebuild-copy');text.append(e('strong','Закреплено: '+lockedItems.length),e('span','Пересобрать или заменить вещи'));rebuild.append(thumbs,text,lookUIIcon('swap'));card.append(rebuild)}
   const footer=box('personal-look-actions'),primary=btn(missing.length?'Что докупить':o.capsule?'Смотреть сочетания':'Надел сегодня',missing.length?()=>showPurchaseSheet(o.items,p=>directSwap(o.items.findIndex(q=>q.url===p.url))):o.capsule?()=>showCapsuleCombinations(o,0,opts.back):async()=>{if(await save(s=>{s.history.unshift({time:now(),urls:o.items.map(x=>x.url)});s.history=s.history.slice(0,180)}))flash('Добавлено в историю')},'personal-look-primary');
   primary.prepend(lookUIIcon(missing.length?'bag':o.capsule?'hanger':'check'));if(o.capsule&&!missing.length&&!o.looks?.length)primary.disabled=true;const heart=personalHeart(o,undefined,draw);
   const more=productIconButton('edit','Редактировать '+(o.capsule?'капсулу':'образ'),()=>editPersonalLook(o,null,saved),'personal-look-icon');footer.append(primary,heart,more);card.append(footer)
  }
 }
 draw();return card
}
function personalFavoriteCount(kind){return (active()||grace())?state.looks.filter(o=>!!o.capsule===(kind==='capsules')).length:0}
function personalFavorites(kind,target){
 if(!active()&&!grace()||!['looks','capsules'].includes(kind))return;
 const arr=state.looks.filter(o=>!!o.capsule===(kind==='capsules'));if(!arr.length)return;
 target.querySelector('.favorites-empty')?.remove();
 for(const o of arr){
  const card=box('personal-favorite-card'),header=box('personal-look-header'),copy=box('personal-look-heading');
  copy.append(e('h2',o.capsule?'Моя капсула':o.daily?'Образ дня':'Мой образ'),e('small',o.items.length+' вещей'+(o.capsule?' · '+(o.lookCount??o.looks?.length??0)+' сочетаний':'')));
  const remove=favoriteRemoveButton(async()=>{if(!personalIsSaved(o)||remove.disabled)return;remove.disabled=true;try{await togglePersonalFavorite(o)}finally{if(remove.isConnected)remove.disabled=!active()}});remove.disabled=!active();header.append(copy);const preview=box('personal-favorite-preview');
  for(const p of o.items.slice(0,4))preview.append(photo(hydrate(p)));
  function open(){const current=state.looks.find(l=>personalFavoriteKey(l)===personalFavoriteKey(o))||o;const content=lookView({...current,items:current.items.map(hydrate)},personalIsSaved(current),{back:open});modal(o.capsule?'Моя капсула':'Мой образ',content);dlg.classList.add('pc-capsule-sheet');productSheetHeader(o.capsule?'Моя капсула':'Мой образ')}
  card.append(header,preview,favoriteCardActions(btn('Открыть '+(o.capsule?'капсулу':'образ'),open,'personal-look-primary'),remove));target.append(card)
 }
}

const editorialPhotos={
    img8928:'https://drive.google.com/thumbnail?id=15NsMrVR-en4h63J9EnFW3lnnsbh0f_8F&sz=w1600',
    img8929:'https://drive.google.com/thumbnail?id=1boUUHAylDzVGYqTFfOxQeuczriPhMRkK&sz=w1600',
    img8930:'https://drive.google.com/thumbnail?id=1sldZFBHdZn93arV_SYiNLaFHHCUF6Gid&sz=w1600',
    img8931:'https://drive.google.com/thumbnail?id=1CqlxQ2N6YB_oiAkQGcBP8WN1LhvhM_TP&sz=w1600',
    img8932:'https://drive.google.com/thumbnail?id=1fUmZKozn4HVMqI8n0IJA3HMmomQkoMpO&sz=w1600',
    img8933:'https://drive.google.com/thumbnail?id=1LK7FCVPIg2lIo0oRaHNtT4vx_nbPZsZv&sz=w1600',
    img8934:'https://drive.google.com/thumbnail?id=1VDs-UDGqarWq-22XJpXXRjyVIMUMPdzO&sz=w1600',
    img8935:'https://drive.google.com/thumbnail?id=1e1xmpe0n2qtk4w8gkBXHZnXSGvBQkfQX&sz=w1600',
    img8936:'https://drive.google.com/thumbnail?id=1lxCbE4Wvb8ndo4iON3ByL8f1iWKj1xDi&sz=w1600',
    img8937:'https://drive.google.com/thumbnail?id=1RUhyGQNLUREGTKm52QzbG1W1sWL39kPJ&sz=w1600',
    img8938:'https://drive.google.com/thumbnail?id=1Q6GQlQZOZBOJqWFq8C2Zr38gj_v9wBjP&sz=w1600',
    img8939:'https://drive.google.com/thumbnail?id=1_THcYl0w1AEiO3Xl7V0pP-YVGI2H9ZgZ&sz=w1600',
    img8940:'https://drive.google.com/thumbnail?id=1l-U1WEAJYR6O71Ln4gLUXlEwIJyykL5B&sz=w1600',
    img8941:'https://drive.google.com/thumbnail?id=1X7I4ziALfQ2-XtSkG2b2ttl8mKfJcql2&sz=w1600',
    img8942:'https://drive.google.com/thumbnail?id=1KCZe9mW0Kyzt-7OGQXsGte_YCtP3mmQ6&sz=w1600',
    img8943:'https://drive.google.com/thumbnail?id=10q7hi9VZI8961I13IvSoS_BeKqQ0XmPt&sz=w1600',
    img8944:'https://drive.google.com/thumbnail?id=1YBjEhD5N82QsQ_j0kYC2UnbIz0Uv1sxJ&sz=w1600'
  };
const lookPhotos={
    everyday:[editorialPhotos.img8928,editorialPhotos.img8941,editorialPhotos.img8942],
    office:[editorialPhotos.img8935,editorialPhotos.img8930,editorialPhotos.img8934],
    date:[editorialPhotos.img8943,editorialPhotos.img8931,editorialPhotos.img8938],
    restaurant:[editorialPhotos.img8936,editorialPhotos.img8940,editorialPhotos.img8933],
    travel:[editorialPhotos.img8944,editorialPhotos.img8937,editorialPhotos.img8939],
    event:[editorialPhotos.img8930,editorialPhotos.img8934,editorialPhotos.img8935],
    university:[editorialPhotos.img8933,editorialPhotos.img8929,editorialPhotos.img8941]
  };let pos=0,votes=[],autoRun=false;
function showDeck(host){
 const names=lookOccasions;
 function draw(){
  host.replaceChildren();
  if(!found.length)return;
  pos=Math.max(0,Math.min(pos,found.length-1));
  const o=found[pos],title=names[o.config?.occasion||state.settings.occasion]||names.everyday;
  const missing=o.items.filter(x=>!has(x)),cost=missing.reduce((n,x)=>n+(Number(x.price)||0),0);
  const saved=personalIsSaved(o);
  const card=box('personal-look-card'),head=box('personal-look-header'),copy=box('personal-look-heading'),price=box('personal-look-price'),list=box('personal-look-grid');
  const top=box('personal-look-top'),paging=box('personal-look-pager');
  function move(n){pos=Math.min(found.length-1,Math.max(0,pos+n));draw()}
  const prev=btn('',()=>move(-1),'personal-look-icon'),next=btn('',()=>move(1),'personal-look-icon');
  prev.append(lookUIIcon('chevron'));next.append(lookUIIcon('chevron'));next.classList.add('personal-next');
  prev.disabled=pos===0;next.disabled=pos===found.length-1;prev.setAttribute('aria-label','Предыдущий образ');next.setAttribute('aria-label','Следующий образ');
  paging.append(prev,e('span',(pos+1)+' из '+found.length),next);
  top.append(e('span','Подборка','personal-look-kicker'),paging);
  copy.append(e('h2',title),e('small',o.items.length+' '+(['вещей','вещь','вещи','вещи','вещи'][o.items.length%10]||'вещей')+' · '+(missing.length?'Из гардероба: '+(o.items.length-missing.length):'Мой гардероб')));
  price.append(e('small',missing.length?'Докупить на':'Покупки'),e('strong',missing.length?money(cost):'Не нужны'));
  head.append(copy,price);
  const palette=[...new Set(o.items.map(x=>colors[x.color_family]).filter(Boolean))];
  const reason=(o.relaxedStyle?'Предпочтения по стилю немного расширены. ':'')+(palette.length>1?'Палитра объединяет оттенки — '+palette.join(', ').toLowerCase()+'.':'Близкие оттенки создают спокойный силуэт.')+(o.items.some(x=>x.category==='layer')&&o.items.some(x=>x.category==='top')?' Второй слой можно снять в помещении.':'')+(!o.items.some(x=>x.category==='shoe')?' Обувь подбери отдельно.':'');
  function buy(){showPurchaseSheet(o.items,p=>editPersonalLook(o,o.items.indexOf(p)))}
  function details(){const g=box('pcgrid');for(const p of o.items)g.append(tile(p));modal('Почему сочетается',label(reason),g)}
  async function wore(){dlg.close();if(await save(s=>s.history.unshift({time:now(),urls:o.items.map(p=>p.url)})))flash('Добавлено в историю')}
  function actions(){const menu=box('personal-look-menu');menu.append(btn('Почему сочетается',details),btn('Редактировать образ',()=>editPersonalLook(o)));if(!missing.length)menu.append(btn('Надел сегодня',wore));modal('Действия с образом',menu)}
  for(const [i,p] of o.items.entries()){
   const owned=has(p),t=btn('',()=>{productDetail(p,null,{owned,replace:()=>editPersonalLook(o,i)})},'personal-look-item');
   const picture=box('personal-look-picture'),caption=box('personal-look-caption');picture.append(photo(p));
   if((o.locked||[]).includes(p.url)){t.classList.add('personal-look-locked');const badge=box('personal-lock-badge');badge.append(lookUIIcon('lock'));badge.setAttribute('aria-label','Закреплено');picture.append(badge)}
   caption.append(e('span',p.title||p.displayName||p.name),e('strong',owned?'✓ В гардеробе':money(p.price),owned?'owned-label':'purchase-label'));t.append(picture,caption);list.append(t)
  }
  const footer=box('personal-look-actions'),primary=btn(missing.length?'Что докупить':'Надел сегодня',missing.length?buy:wore,'personal-look-primary'),heart=personalHeart(o),more=btn('',actions,'personal-look-icon');
  primary.prepend(lookUIIcon(missing.length?'bag':'check'));more.append(lookUIIcon('more'));
  more.setAttribute('aria-label','Другие действия с образом');
  card.append(top,head,list,footer);footer.append(primary,heart,more);host.append(card);
  card.tabIndex=0;
  let start=null,dx=0;
  card.onpointerdown=ev=>{if(!ev.isPrimary||ev.button!==0||ev.target.closest('button:not(.personal-look-item)'))return;start=ev.clientX;dx=0};
  card.onpointermove=ev=>{if(start==null||!ev.isPrimary)return;dx=ev.clientX-start;if(Math.abs(dx)>12)card.style.transform='translateX('+Math.max(-24,Math.min(24,dx*.14))+'px)'};
  card.onpointercancel=()=>{start=null;card.style.transform=''};
  card.onpointerup=ev=>{if(start==null)return;card.onpointercancel();if(Math.abs(dx)>55){card.addEventListener('click',ev=>{ev.preventDefault();ev.stopImmediatePropagation()},{capture:true,once:true});move(dx<0?1:-1)}};
  card.onkeydown=ev=>{if(['ArrowLeft','ArrowRight'].includes(ev.key)){ev.preventDefault();move(ev.key==='ArrowRight'?1:-1);host.firstChild?.focus({preventScroll:true})}}
 }
 draw()
}
function lookUIIcon(kind){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(k,v);
 svg.innerHTML=({filter:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2.5" fill="white"/><circle cx="15" cy="17" r="2.5" fill="white"/>',sort:'<path d="M8 5v14m-4-4 4 4 4-4m4-10h4m-4 5h4m-4 5h4"/>',camera:'<rect x="3" y="6" width="18" height="14" rx="3"/><path d="m8 6 1.5-3h5L16 6"/><circle cx="12" cy="13" r="3.5"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',trash:'<path d="M4 6h16M9 6V3h6v3m3 0-1 15H7L6 6M10 10v7m4-7v7"/>',grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',edit:'<path d="m15 5 4 4M5 19l4-1L20 7a2.8 2.8 0 0 0-4-4L5 14l-1 5Z"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',external:'<path d="M13 5h6v6M19 5l-9 9"/><path d="M19 13v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',hanger:'<path d="M9.7 6.1a2.3 2.3 0 1 1 3.6 1.9L12 9.1v1.4M12 10.5 2.9 16a1.9 1.9 0 0 0 1 3.5h16.2a1.9 1.9 0 0 0 1-3.5L12 10.5Z"/>',wardrobe:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M12 3v18M9 10v3M15 10v3"/>',swap:'<path d="M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4"/>',chevron:'<path d="m15 6-6 6 6 6"/>',heart:'<path d="M20.8 9.5c0 4.1-8.8 9.5-8.8 9.5S3.2 13.6 3.2 9.5a4.8 4.8 0 0 1 8.8-2.7 4.8 4.8 0 0 1 8.8 2.7Z"/>',more:'<circle cx="5" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="19" cy="12" r="1" fill="currentColor"/>',bag:'<path d="M5 8h14l1 12H4L5 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/>',check:'<path d="m5 12 4 4 10-10"/>',lock:'<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',plus:'<path d="M12 5v14M5 12h14"/>'})[kind]||'';
 return svg
}

function sample(looks){
 const wrap=box('pcsample');
 wrap.append(e('span',looks?'ОБРАЗ ДНЯ   /   ПРИМЕР':'БАЗОВЫЕ ВЕЩИ','eyebrow'));
 for(const k of (looks?[52,0,94,128]:[12,92,128])){
 const img=e('img');img.alt=PCLO_BASE[k].name;img.src='./basics/'+k+'.webp';wrap.append(img)
 }
 if(looks)wrap.classList.add('samplelook');
 return wrap
}
/* Personal looks — presentation state stays separate from the generation engine. */
let lookKind='day';
const lookKinds={day:'Образ дня',looks:'Образы',cap:'Капсула'};
const seasons={any:'Любой сезон',summer:'Лето',mid:'Весна / осень',winter:'Зима'};
const WEATHER_KEY='pclo-day-weather-v3',WEATHER_TTL=20*60*1000;
const weatherEmpty=()=>({city:'',temp:'',lat:null,lon:null,updated:0});
const validCity=v=>v&&Number.isFinite(v.lat)&&Number.isFinite(v.lon)&&Math.abs(v.lat)<=90&&Math.abs(v.lon)<=180;
const weatherStorageKey=()=>WEATHER_KEY+':'+(state.owner||'guest');
const sameWeatherCity=(a,b)=>a?.city===b?.city&&(!validCity(a)&&!validCity(b)||validCity(a)&&validCity(b)&&Math.abs(a.lat-b.lat)<.001&&Math.abs(a.lon-b.lon)<.001);
const weatherCitySetting=v=>({city:String(v.city||'').slice(0,80),region:String(v.region||'').slice(0,160),countryCode:String(v.countryCode||'').slice(0,3),lat:validCity(v)?v.lat:null,lon:validCity(v)?v.lon:null,auto:!!v.auto});
let pendingWeatherChoice=null,weatherChoiceEpoch=0,weatherDayRefresh=null;
function dailyWeather(){
 const saved=state.settings?.weatherCity;
 const selected=pendingWeatherChoice&&pendingWeatherChoice.owner===state.owner?pendingWeatherChoice.value:saved;
 let local=null;try{local=JSON.parse(localStorage.getItem(weatherStorageKey())||'null')}catch{}
 const choice=selected?.city?selected:local?.city?local:null;
 if(!choice)return weatherEmpty();
 const result={...weatherEmpty(),...(local&&sameWeatherCity(local,choice)?local:{}),...choice};
 if(result.manual&&Date.now()-result.updated>=86400000)result.temp='';
 return result
}
function storeWeather(v){try{localStorage.setItem(weatherStorageKey(),JSON.stringify(v))}catch{}return v}
function rememberWeatherCity(value){
 if(!state.owner||!active()||!value.city)return Promise.resolve(false);
 const owner=state.owner,setting=weatherCitySetting(value),old=state.settings?.weatherCity;
 if(sameWeatherCity(old,setting)&&old.auto===setting.auto)return Promise.resolve(true);
 const choice={owner,value:setting};pendingWeatherChoice=choice;
 return save(s=>{s.settings={...s.settings,weatherCity:setting}}).finally(()=>{if(pendingWeatherChoice===choice)pendingWeatherChoice=null})
}
async function weatherJSON(url,signal){
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000),abort=()=>controller.abort();
 if(signal?.aborted)controller.abort();signal?.addEventListener('abort',abort,{once:true});
 try{const r=await fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok)throw Error('weather response');return await r.json()}
 finally{clearTimeout(timeout);signal?.removeEventListener('abort',abort)}
}
const cityNorm=s=>String(s||'').toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const cityKey=c=>validCity(c)?c.lat.toFixed(3)+','+c.lon.toFixed(3):'';
const forecasts=new Map(),forecastRequests=new Map(),cityQueryCache=new Map();
// Local suggestions: filtered and localized GeoNames cities5000 dataset; attribution in city picker.
let cityIndex=[],cityIndexPromise;
const countryNames=new Intl.DisplayNames(['ru'],{type:'region'});
function warmCityIndex(){
 if(!cityIndexPromise)cityIndexPromise=fetch('./brand/weather-cities-v1.txt',{credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('city index');return r.json()}).then(rows=>{
  cityIndex=rows.map(([city,region,countryCode,lat,lon,pop,aliases])=>({city,region:[region,countryNames.of(countryCode)].filter(Boolean).join(', '),countryCode,lat,lon,pop,search:[city,...aliases].map(cityNorm)}));return cityIndex
 }).catch(()=>{cityIndexPromise=null;return []});
 return cityIndexPromise
}
function localWeatherCities(name){
 const q=cityNorm(name);if(q.length<2)return [];
 const cache=cityQueryCache.get(q);if(cache?.length)return cache;
 return cityIndex.map(c=>({c,rank:c.search[0]===q?0:c.search.some(n=>n===q)?1:c.search[0].startsWith(q)?2:c.search.some(n=>n.startsWith(q))?3:9})).filter(x=>x.rank<9).sort((a,b)=>a.rank-b.rank||b.c.pop-a.c.pop).slice(0,8).map(({c})=>c)
}
async function searchWeatherCities(name,signal){
 const key=cityNorm(name);if(cityQueryCache.has(key))return cityQueryCache.get(key);
 const q=new URLSearchParams({name,count:'8',language:'ru',format:'json'});
 const data=await weatherJSON('https://geocoding-api.open-meteo.com/v1/search?'+q,signal);
 const cities=(data.results||[]).filter(x=>Number.isFinite(x.latitude)&&Number.isFinite(x.longitude)).map(x=>({city:x.name,region:[x.admin1,x.country].filter(Boolean).join(', '),countryCode:x.country_code,lat:x.latitude,lon:x.longitude,temp:'',updated:0}));
 if(cities.length)cityQueryCache.set(key,cities);if(cityQueryCache.size>100)cityQueryCache.delete(cityQueryCache.keys().next().value);return cities
}
function cachedForecast(city){
 const cached=forecasts.get(cityKey(city));if(cached&&Date.now()-cached.updated<WEATHER_TTL)return {...city,...cached};
 const saved=dailyWeather();return !saved.manual&&cityKey(city)&&cityKey(saved)===cityKey(city)&&saved.temp!==''&&Date.now()-saved.updated<WEATHER_TTL?{...city,temp:saved.temp,apparent:saved.apparent,code:saved.code,rain:saved.rain,wind:saved.wind,updated:saved.updated,manual:false}:null
}
async function fetchDailyWeather(city){
 if(!validCity(city))throw Error('city missing');
 const cached=cachedForecast(city);if(cached)return cached;
 const key=cityKey(city);
 if(!forecastRequests.has(key)){
  const q=new URLSearchParams({latitude:String(city.lat),longitude:String(city.lon),current:'temperature_2m,apparent_temperature,weather_code,precipitation,wind_speed_10m',timezone:'auto',forecast_days:'1'});
  const request=weatherJSON('https://api.open-meteo.com/v1/forecast?'+q).then(data=>{
   const c=data.current;if(!c||!Number.isFinite(c.temperature_2m))throw Error('forecast missing');
   const value={temp:String(Math.round(c.temperature_2m)),apparent:Number.isFinite(c.apparent_temperature)?c.apparent_temperature:c.temperature_2m,code:Number.isFinite(c.weather_code)?c.weather_code:null,rain:Number(c.precipitation)||0,wind:Number(c.wind_speed_10m)||0,updated:Date.now(),manual:false};
   forecasts.set(key,value);if(forecasts.size>30)forecasts.delete(forecasts.keys().next().value);return value
  }).finally(()=>forecastRequests.delete(key));forecastRequests.set(key,request)
 }
 return {...city,...await forecastRequests.get(key)}
}
function weatherPeriod(w){
 const temp=Number(w.temp);if(w.temp===''||!Number.isFinite(temp))return 'any';
 let feel=Number.isFinite(w.apparent)?w.apparent:temp;
 if(w.rain>=1&&feel<20)feel-=2;
 if([71,73,75,77,85,86].includes(w.code))return 'winter';
 return feel<=5?'winter':feel>=23?'summer':'mid'
}
function weatherDescription(w){
 if(w.manual)return 'Введено вручную';
 const code=w.code;if(!Number.isFinite(code))return 'Погода сейчас';
 return code===0?'Ясно':code>=1&&code<=3?'Облачно':code>=45&&code<=48?'Туман':code>=71&&code<=77||code>=85&&code<=86?'Снег':code>=95?'Гроза':code>=51?'Осадки':'Погода сейчас'
}
async function resolveWeatherPosition(position,signal){
 const {latitude,longitude}=position.coords;
 const q=new URLSearchParams({latitude:String(latitude),longitude:String(longitude),localityLanguage:'ru'});
 const geo=await weatherJSON('https://api.bigdatacloud.net/data/reverse-geocode-client?'+q,signal);
 const name=geo.city||geo.locality;if(!name)throw Error('city unavailable');
 const nearestOf=cities=>cities.filter(c=>!geo.countryCode||c.countryCode===geo.countryCode).sort((a,b)=>Math.hypot(a.lat-latitude,a.lon-longitude)-Math.hypot(b.lat-latitude,b.lon-longitude))[0];
 await warmCityIndex();
 const local=nearestOf(localWeatherCities(name).filter(c=>cityNorm(c.city)===cityNorm(name)));
 if(local&&Math.hypot(local.lat-latitude,local.lon-longitude)<.35)return local;
 const nearest=nearestOf(await searchWeatherCities(name,signal));
 if(!nearest||Math.hypot(nearest.lat-latitude,nearest.lon-longitude)>1.5)throw Error('city match missing');return nearest
}
const autoWeatherAttempts=new Map();
async function autoWeatherCity(current,isLive){
 if(!active()||!state.owner||current.auto===false||current.manual||!navigator.geolocation||!navigator.permissions?.query||document.hidden)return null;
 const owner=state.owner,epoch=weatherChoiceEpoch;
 if(Date.now()-(autoWeatherAttempts.get(owner)||0)<5*60*1000)return null;
 autoWeatherAttempts.set(owner,Date.now());
 const live=()=>isLive()&&state.owner===owner&&active()&&weatherChoiceEpoch===epoch;
 try{
  const permission=await navigator.permissions.query({name:'geolocation'});
  if(permission.state!=='granted'||!live())return null;
  const position=await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:false,timeout:8500,maximumAge:60000}));
  if(!live())return null;
  const {latitude,longitude}=position.coords;
  if(validCity(current)&&Math.hypot(current.lat-latitude,current.lon-longitude)<.12)return null;
  const city=await resolveWeatherPosition(position);
  if(!live()||sameWeatherCity(current,city))return null;
  return {...weatherCitySetting({...city,auto:true}),temp:'',updated:0,manual:false}
 }catch{return null}
}
function weatherEditor(onChange){
 weatherChoiceEpoch++;
 const current=dailyWeather(),search=input('Начни вводить название города','search'),message=label(''),list=box('weather-city-list'),fallback=box('weather-manual');
 search.value=current.city;search.autocomplete='off';search.maxLength=80;search.setAttribute('aria-label','Поиск города');message.role='status';list.setAttribute('aria-label','Найденные города');
 let timer,prefetchTimer,controller,seq=0;
 function live(ticket){return dlg.open&&search.isConnected&&ticket===seq}
 function next(){seq++;clearTimeout(timer);clearTimeout(prefetchTimer);controller?.abort();controller=new AbortController();return {ticket:seq,signal:controller.signal}}
 function commit(v,ticket){if(!live(ticket))return;weatherChoiceEpoch++;storeWeather(v);dlg.close();onChange(v);void rememberWeatherCity(v)}
 function selectCity(city,auto=false){
  const {ticket}=next();search.value=city.city;list.replaceChildren();fallback.replaceChildren();
  // Selection is immediate; the forecast is fetched in the background on the home screen.
  const selected={city:city.city,region:city.region||'',countryCode:city.countryCode,lat:city.lat,lon:city.lon,temp:'',updated:0,manual:false,auto};
  commit(cachedForecast(selected)||selected,ticket)
 }
 function manual(city){
  const temp=input('°C','number');temp.min=-60;temp.max=60;temp.value=current.temp||'';
  fallback.replaceChildren(field('Температура вручную, °C',temp),btn('Использовать',()=>{if(temp.value===''||!Number.isFinite(+temp.value)||+temp.value < -60||+temp.value>60){message.textContent='Укажи корректную температуру';return}
   const ticket=next().ticket;commit({...city,temp:temp.value,apparent:+temp.value,rain:0,wind:0,code:null,manual:true,auto:false,updated:Date.now()},ticket)},'pcbtn'))
 }
 function renderCities(cities,q,ticket){
  if(!live(ticket))return;
  list.replaceChildren();for(const city of cities){const b=btn('',()=>selectCity(city),'weather-city-choice');b.append(e('strong',city.city),e('small',city.region));list.append(b)}
  if(cities.length){message.textContent='';clearTimeout(prefetchTimer);
   const first=cities[0];if(cityNorm(first.city)===cityNorm(q))prefetchTimer=setTimeout(()=>{if(live(ticket))void fetchDailyWeather(first).catch(()=>{})},140)
  }
 }
 function schedule(){
  const q=search.value.trim(),{ticket,signal}=next();list.replaceChildren();fallback.replaceChildren();gps.disabled=false;
  if(q.length<2){message.textContent='';return}
  const instant=localWeatherCities(q);renderCities(instant,q,ticket);if(!instant.length)message.textContent='Ищем города…';
  // If the local file is still loading, update suggestions immediately when it arrives.
  if(!cityIndex.length)warmCityIndex().then(()=>{if(live(ticket)&&!list.childElementCount)renderCities(localWeatherCities(q),q,ticket)});
  timer=setTimeout(async()=>{try{
   const cities=await searchWeatherCities(q,signal);if(!live(ticket))return;
   if(cities.length)renderCities(cities,q,ticket);else if(!list.childElementCount)message.textContent='Город не найден. Попробуй другое написание.';
  }catch{if(live(ticket)&&!list.childElementCount){message.textContent='Поиск временно недоступен.';list.append(btn('Повторить',schedule,'pcbtn'));manual({...weatherEmpty(),city:q})}}},70)
 }
 const gps=btn('Определить автоматически',()=>{
  if(!navigator.geolocation){message.textContent='Геолокация недоступна. Введи город вручную.';return}
  const {ticket,signal}=next();message.textContent='Запрашиваем разрешение на геолокацию…';list.replaceChildren();fallback.replaceChildren();gps.disabled=true;
  navigator.geolocation.getCurrentPosition(async position=>{
   if(!live(ticket))return;
   try{
    message.textContent='Определяем город…';
    const city=await resolveWeatherPosition(position,signal);if(live(ticket))selectCity(city,true)
   }catch{if(live(ticket)){gps.disabled=false;message.textContent='Не удалось определить город. Выбери его вручную.'}}
  },()=>{if(live(ticket)){gps.disabled=false;message.textContent='Доступ к геолокации не получен. Введи город вручную.';search.focus()}},{enableHighAccuracy:false,timeout:8500,maximumAge:300000})
 },'pcbtn dark weather-gps');
 search.oninput=schedule;
 const privacy=e('details',null,'weather-privacy');privacy.append(e('summary','Как определяется местоположение'),label('При выборе «Определить автоматически» P:CLO будет обновлять город при открытии раздела образов, если браузер уже разрешил геолокацию. Координаты могут передаваться BigDataCloud для определения города; погода — Open-Meteo. В аккаунте сохраняется выбранный город, а не точная позиция устройства. Чтобы отключить автоопределение, выбери город вручную.'));
 const attribution=box('weather-credits');for(const [title,url] of [['Погода: Open-Meteo','https://open-meteo.com/'],['Справочник: GeoNames','https://www.geonames.org/']]){const a=e('a',title,'weather-credit');a.href=url;a.target='_blank';a.rel='noopener noreferrer';attribution.append(a)}
 modal('Город и погода',gps,field('Или выбери город',search),message,list,fallback,privacy,attribution);
 if(current.city&&current.temp===''){message.textContent='Погода ещё не получена.';manual(current);if(validCity(current))fallback.append(btn('Обновить погоду',()=>selectCity(current,!!current.auto),'pcbtn'))}
 // Do not search the selected city on opening; suggestions appear only on typing.
 void warmCityIndex()
}

/* Dedicated daily dialog: local deck state survives the wardrobe refresh on saving. */
const dailyDialog=e('dialog',null,'daily-dialog');dailyDialog.setAttribute('aria-label','Образ дня');document.body.append(dailyDialog);
// Consistent outline icons for the P:CLO daily outfit controls.
function dailyIcon(kind){
 const paths={check:'M5 12l4 4L19 6',heart:'M20.8 4.7a5.5 5.5 0 0 0-7.8 0L12 5.8l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.4 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z',close:'M6 6l12 12M18 6 6 18',left:'M19 12H5m7-7-7 7 7 7',right:'M5 12h14m-7-7 7 7-7 7',back:'M9 5 2 12l7 7M3 12h10a7 7 0 0 1 7 7'};
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
 for(const [key,value] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false'}))svg.setAttribute(key,value);
 path.setAttribute('d',paths[kind]);svg.append(path);return svg
}
function dailyBadge(kind,text,cls){
 const badge=box('daily-swipe-badge '+cls),symbol=box('daily-badge-symbol');
 symbol.append(dailyIcon(kind));badge.append(symbol,e('span',text));badge.setAttribute('aria-hidden','true');return badge
}
function dailyModal(content){
 const head=box('daily-dialog-head'),close=btn('',()=>dailyDialog.close(),'daily-close');close.append(dailyIcon('close'));close.setAttribute('aria-label','Закрыть');
 head.append(e('h2','Образ дня'),close);dailyDialog.replaceChildren(head,content);
 if(!dailyDialog.open)dailyDialog.showModal();
}
function dailyItemDetail(p){const owned=state.items.find(x=>x.url===p.url)||p;productDetail(owned,undefined,{owned:true,readOnly:true,expandedSpec:true})}
function dailyPieces(o,open=null,manualTap=false){
 const grid=box('daily-pieces');for(const p of o.items){
  const card=open?btn('',ev=>{if(!manualTap||!ev||ev.detail===0)open(p)},'daily-piece daily-piece-button'):box('daily-piece');
  const img=photo(p);img.draggable=false;card.append(img,e('span',p.title||p.displayName||p.name));
  if(open){card.setAttribute('aria-label','Подробнее: '+(p.title||p.displayName||p.name));if(manualTap)card.dailyTap=()=>open(p)}
  grid.append(card)
 }return grid
}
function dailyFavoriteButton(o,canAct=()=>true,onBusy=()=>{}){return personalHeart(o,'daily-favorite',()=>{},canAct,onBusy)}
function showDailyDeck(options,weather){
 let index=0,liked=[],locked=false,frame=0;
 function back(){if(index>0&&!locked){index--;liked=liked.filter(o=>o!==options[index]);draw()}}
 const host=box('daily-deck-host');dailyModal(host);
 const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 function draw(){
  cancelAnimationFrame(frame);locked=false;host.replaceChildren();
  if(index>=options.length){
   const summary=box('daily-summary'),head=box('daily-summary-head'),title=e('h3',liked.length?'Выбери образ на сегодня':'Ни один образ не понравился');
   head.append(title,e('p',liked.length?'Понравилось '+liked.length+' из '+options.length:'Попробуй ещё раз или вернись к последнему образу.'));summary.append(head);
   const restart=btn(liked.length?'Посмотреть заново':'Посмотреть образы заново',()=>{if(locked)return;index=0;liked=[];draw()},liked.length?'daily-summary-link':'pcbtn dark daily-summary-restart');
   const previous=btn('Вернуться к оценке',back,'daily-summary-link');previous.prepend(dailyIcon('back'));
   if(!liked.length){summary.append(restart,previous);host.append(summary);return}
   const picker=box('daily-liked-picker'),panel=box('daily-result'),actions=box('daily-summary-actions');let selected=0,favorite=null;
   const tabs=liked.map((o,i)=>{
    const tab=btn('',()=>{if(locked)return;selected=i;renderChoice()},'daily-liked-tab'),thumb=box('daily-liked-thumb');
    for(const p of o.items.slice(0,4)){const img=photo(p);img.draggable=false;thumb.append(img)}
    tab.append(thumb,e('span','Образ '+(i+1)));tab.setAttribute('aria-label','Показать понравившийся образ '+(i+1));return tab
   });
   const choose=btn('Выбрать на сегодня',async()=>{
    if(locked)return;locked=true;choose.disabled=restart.disabled=previous.disabled=true;if(favorite)favorite.disabled=true;tabs.forEach(t=>t.disabled=true);
    const o=liked[selected];
    const ok=await save(s=>chooseDailySelection(s,o));
    if(ok){dailyDialog.close();flash('Образ дня выбран')}else{locked=false;choose.disabled=restart.disabled=previous.disabled=false;if(favorite)favorite.disabled=false;tabs.forEach(t=>t.disabled=false)}
   },'pcbtn dark daily-choose');choose.prepend(dailyIcon('check'));
   function renderChoice(){
    tabs.forEach((t,i)=>{t.setAttribute('aria-pressed',String(i===selected))});
    const footer=box('daily-result-actions');favorite=dailyFavoriteButton(liked[selected],()=>!locked,busy=>{locked=busy;choose.disabled=restart.disabled=previous.disabled=busy;tabs.forEach(t=>t.disabled=busy)});footer.append(choose,favorite);panel.replaceChildren(dailyPieces(liked[selected],p=>{if(!locked)dailyItemDetail(p)}),footer)
   }
   if(liked.length>1){picker.setAttribute('aria-label','Понравившиеся образы');picker.append(...tabs);summary.append(picker)}
   renderChoice();actions.append(previous,restart);summary.append(panel,actions);host.append(summary);return
  }
  const o=options[index],progress=box('daily-progress'),track=box('daily-progress-track');
  progress.append(e('span',String(index+1).padStart(2,'0')+' / '+String(options.length).padStart(2,'0')));
  options.forEach((_,i)=>track.append(e('i',null,i<=index?'on':'')));progress.append(track);
  const stage=box('daily-card-stage');
  function makeCard(outfit,preview=false){
   const el=box(preview?'daily-swipe-card daily-next-card':'daily-swipe-card'),info=box('daily-swipe-info');
   info.append(e('strong','На каждый день'),e('small',[weather.city,weather.temp!==''?((+weather.temp>0?'+':'')+weather.temp+'°C'):''].filter(Boolean).join(' · ')));
   el.append(info,dailyPieces(outfit,preview?null:p=>{if(!locked)dailyItemDetail(p)},true));
   if(preview)el.setAttribute('aria-hidden','true');
   return el
  }
  const next=options[index+1]?makeCard(options[index+1],true):null;
  const card=makeCard(o),likeBadge=dailyBadge('heart','Нравится','daily-like-badge'),noBadge=dailyBadge('close','Не нравится','daily-no-badge');
  card.append(likeBadge,noBadge);card.tabIndex=0;card.setAttribute('aria-label','Образ. Смахни вправо, если нравится, или влево, если не нравится.');
  if(next)stage.append(next);stage.append(card);
  let gesture=null,x=0,y=0,velocity=0,lastX=0,lastTime=0;
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  function paintDrag(){
   frame=0;const rotation=clamp(x/13,-23,23),amount=clamp((Math.abs(x)-8)/70,0,1);
   card.style.transform='translate3d('+x+'px,'+y+'px,0) rotate('+rotation+'deg)';
   likeBadge.style.opacity=x>0?String(amount):'0';noBadge.style.opacity=x<0?String(amount):'0';
   if(next){const t=clamp(Math.abs(x)/170,0,1);next.style.transform='translate3d(0,'+(8*(1-t))+'px,0) scale('+(.955+.045*t)+')';next.style.opacity=String(.72+.28*t)}
  }
  function stopFrame(){if(frame)cancelAnimationFrame(frame);frame=0}
  function vote(like){
   if(locked||!dailyDialog.open||!card.isConnected)return;
   locked=true;gesture=null;stopFrame();no.disabled=yes.disabled=true;previous.disabled=true;
   // Animate the entire foreground card away while the next card becomes visible.
   const dir=like?1:-1,duration=reduced()?0:290,distance=Math.max(560,(dailyDialog.clientWidth||card.clientWidth)+card.clientWidth*.55);
   likeBadge.style.opacity=like?'1':'0';noBadge.style.opacity=like?'0':'1';
   card.style.transition=duration?'transform 290ms cubic-bezier(.18,.72,.26,1), opacity 290ms ease-in':'none';
   card.style.transform='translate3d('+dir*distance+'px,'+clamp(y,-60,60)+'px,0) rotate('+dir*27+'deg)';card.style.opacity='0';
   if(next){next.style.transition=duration?'transform 290ms ease-out, opacity 290ms ease-out':'none';next.style.transform='translate3d(0,0,0) scale(1)';next.style.opacity='1'}
   setTimeout(()=>{if(!dailyDialog.open||!stage.isConnected)return;if(like)liked.push(o);index++;draw()},duration+20)
  }
  function reset(){
   gesture=null;stopFrame();x=y=0;
   card.style.transition=reduced()?'none':'transform 220ms cubic-bezier(.2,.8,.25,1)';
   card.style.transform='translate3d(0,0,0) rotate(0deg)';likeBadge.style.opacity=noBadge.style.opacity='0';
   if(next){next.style.transition=card.style.transition;next.style.transform='';next.style.opacity=''}
  }
  function begin(source,id,px,py,target){
   if(locked||gesture)return;
   gesture={source,id,x:px,y:py,tap:target?.closest?.('.daily-piece-button'),maxMove:0};x=y=velocity=0;lastX=px;lastTime=performance.now();card.style.transition='none';if(next)next.style.transition='none'
  }
  function move(source,id,px,py){
   if(!gesture||gesture.source!==source||gesture.id!==id||locked)return;
   const t=performance.now(),dt=t-lastTime;
   if(dt>0)velocity=(px-lastX)/dt;lastX=px;lastTime=t;
   x=px-gesture.x;y=clamp((py-gesture.y)*.45,-80,80);gesture.maxMove=Math.max(gesture.maxMove,Math.hypot(x,py-gesture.y));
   if(!frame)frame=requestAnimationFrame(paintDrag)
  }
  function end(source,id,px,py){
   if(!gesture||gesture.source!==source||gesture.id!==id||locked)return;
   const dx=px-gesture.x,dy=py-gesture.y,threshold=clamp(card.clientWidth*.20,48,88);
   // Slow drags and quick flicks are both accepted; vertical motion alone never votes.
   const fast=Math.abs(dx)>=32&&Math.abs(velocity)>=.42&&Math.sign(dx)===Math.sign(velocity)&&performance.now()-lastTime<110;
   if(Math.abs(dx)>Math.abs(dy)*.8&&(Math.abs(dx)>=threshold||fast)){x=dx;y=clamp(dy*.45,-80,80);stopFrame();paintDrag();vote(dx>0)}else{const tap=Math.max(gesture.maxMove,Math.hypot(dx,dy))<=9?gesture.tap:null;reset();if(tap?.dailyTap)tap.dailyTap()}
  }
  function cancel(source,id){if(gesture&&gesture.source===source&&(id==null||gesture.id===id)&&!locked)reset()}
  const touchById=(list,id)=>Array.from(list).find(t=>t.identifier===id);
  // Safari / Telegram WebKit: use native touch events, with non-passive listeners
  // on the stable stage. Browser scroll/selection must not take over a card drag.
  stage.addEventListener('touchstart',ev=>{
   if(locked||ev.touches.length!==1){cancel('touch');return}
   const t=ev.changedTouches[0];if(!t)return;
   if(ev.cancelable)ev.preventDefault();
   // A touchstart can follow pointerdown on hybrid devices. There is only one owner.
   if(gesture?.source==='pointer')reset();
   begin('touch',t.identifier,t.clientX,t.clientY,ev.target)
  },{passive:false});
  stage.addEventListener('touchmove',ev=>{
   if(gesture?.source!=='touch')return;
   if(ev.cancelable)ev.preventDefault();
   if(ev.touches.length!==1){cancel('touch');return}
   const t=touchById(ev.touches,gesture.id);if(t)move('touch',t.identifier,t.clientX,t.clientY)
  },{passive:false});
  stage.addEventListener('touchend',ev=>{
   if(gesture?.source!=='touch')return;
   const t=touchById(ev.changedTouches,gesture.id);if(!t)return;
   if(ev.cancelable)ev.preventDefault();end('touch',t.identifier,t.clientX,t.clientY)
  },{passive:false});
  stage.addEventListener('touchcancel',()=>cancel('touch'),{passive:true});
  // Mouse, pen, and pointer-only touch devices. Capture on the stationary stage
  // immediately, so movement is retained when the foreground card leaves it.
  stage.addEventListener('pointerdown',ev=>{
   if(locked||gesture||ev.isPrimary===false||ev.button!==0)return;
   if(ev.pointerType==='touch'&&'ontouchstart' in window)return;
   if(ev.cancelable)ev.preventDefault();begin('pointer',ev.pointerId,ev.clientX,ev.clientY,ev.target);
   try{stage.setPointerCapture(ev.pointerId)}catch{}
  });
  stage.addEventListener('pointermove',ev=>move('pointer',ev.pointerId,ev.clientX,ev.clientY));
  stage.addEventListener('pointerup',ev=>end('pointer',ev.pointerId,ev.clientX,ev.clientY));
  stage.addEventListener('pointercancel',ev=>cancel('pointer',ev.pointerId));
  stage.addEventListener('lostpointercapture',ev=>cancel('pointer',ev.pointerId));
  stage.addEventListener('contextmenu',ev=>ev.preventDefault());
  stage.addEventListener('dragstart',ev=>ev.preventDefault());
  card.addEventListener('keydown',ev=>{if(['ArrowLeft','ArrowRight'].includes(ev.key)){ev.preventDefault();vote(ev.key==='ArrowRight')}});
  const actions=box('daily-vote-actions'),no=btn('',()=>vote(false),'daily-vote-no'),yes=btn('',()=>vote(true),'daily-vote-yes');
  no.append(dailyIcon('close'),e('span','Не нравится'));yes.append(dailyIcon('heart'),e('span','Нравится'));actions.append(no,yes);
  const hint=box('daily-swipe-hint'),previous=btn('',back,'pclink daily-previous');
  hint.append(dailyIcon('left'),e('span','Смахни карточку для выбора'),dailyIcon('right'));previous.append(dailyIcon('back'),e('span','Предыдущий образ'));
  host.append(progress,stage,actions,hint);if(index)host.append(previous);
 }
 draw()
}

function looksHero(){
 const hero=box('hero looks-hero'),copy=box('looks-hero-copy');
 copy.append(e('div','Образы','eyebrow'),e('h1','Что надеть?'));
 hero.append(copy,brandLogo());return hero
}
function modeGroup(entries,value,onChange,cls=''){
 const wrap=box('looks-segments '+cls);wrap.setAttribute('role','group');
 const buttons=Object.entries(entries).map(([key,title])=>{
  const b=btn(title,()=>onChange(key),'looks-segment');b.dataset.value=key;b.setAttribute('aria-pressed',String(key===value));return b
 });
 wrap.append(...buttons);wrap.sync=key=>buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.value===key)));return wrap
}
function renderLookHome(host,grid){
 const cfg=state.settings||{},availableShops=shops(),savedShops=Array.isArray(cfg.shops)?cfg.shops:[cfg.shop||'befree.ru'];
 let selectedShops=[...new Set(savedShops.filter(h=>Object.hasOwn(availableShops,h)))].slice(0,3);let selectedManufacturers=PCLOMultiBrand.clean(cfg.manufacturers,selectedShops);
 if(!selectedShops.length&&Object.keys(availableShops).length)selectedShops=[Object.keys(availableShops)[0]];
 let weather=dailyWeather(),busy=false,temperatureSync=()=>{};
 const results=box('pcresults looks-results'),msg=label('');msg.classList.add('looks-status');msg.role='status';msg.setAttribute('aria-live','polite');
 const selectorCard=box('looks-mode-card'),sourceTitle=e('h2','Из каких вещей?','looks-section-title');
 const modes=modeGroup(lookKinds,lookKind,key=>{
  if(key===lookKind)return;
  lookKind=key;picks=normalizeLookPins(state.items,picks);invalidate();sync();drawPins();void updateDayWeather();
 });
 modes.setAttribute('aria-label','Режим подбора');
 const source=modeGroup({mine:'Мой гардероб',mix:'Мои + магазины'},mode,key=>{
  if(mode===key)return;mode=key;invalidate();sync()
 });
 source.setAttribute('aria-label','Источник вещей');
 selectorCard.append(modes,sourceTitle,source);
 void warmCityIndex();
 const dayCard=box('looks-surface looks-day-card'),weatherButton=btn('',()=>weatherEditor(applyWeather),'looks-weather');
 function applyWeather(value){weather=value;invalidate();drawWeather();void refreshWeather()}
 const weatherCity=box('looks-weather-city'),cityText=e('span'),weatherRight=box('looks-weather-degree'),temperature=e('strong');
 const pin=document.createElementNS('http://www.w3.org/2000/svg','svg');pin.setAttribute('viewBox','0 0 24 24');pin.setAttribute('fill','none');pin.setAttribute('stroke','currentColor');pin.setAttribute('stroke-width','1.8');pin.setAttribute('aria-hidden','true');pin.innerHTML='<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>';
 weatherCity.append(pin,cityText, e('span','⌄','weather-chevron'));weatherRight.append(temperature);weatherButton.append(weatherCity,weatherRight);weatherButton.setAttribute('aria-label','Изменить город и температуру');
 function drawWeather(){temperatureSync();cityText.textContent=weather.city||'Выбрать город';temperature.textContent=weather.temp===''?(validCity(weather)?'…':''):(Number(weather.temp)>0?'+':'')+String(Number(weather.temp)).replace('-','−')+'°';weatherButton.title=weather.temp===''?(validCity(weather)?'Обновляем погоду':'Выбрать город и погоду'):weatherDescription(weather)}
 async function refreshWeather(){
  if(!validCity(weather)||weather.manual||weather.temp!==''&&Date.now()-weather.updated<WEATHER_TTL)return;
  const before=weather;try{const next=await fetchDailyWeather(before);if(!weatherButton.isConnected||weather!==before)return;weather=storeWeather(next);drawWeather()}catch{if(weather===before&&weatherButton.isConnected){weather=storeWeather({...before,temp:'',updated:0});drawWeather();temperature.textContent='—';weatherButton.title='Погода недоступна. Нажми, чтобы обновить.'}}
 }
 let dayWeatherBusy=false;
 async function updateDayWeather(){
  if(dayWeatherBusy||!weatherButton.isConnected)return;
  dayWeatherBusy=true;const original=weather;
  try{
   const initialRefresh=refreshWeather();
   const unchanged=()=>weather===original||sameWeatherCity(weather,original)&&weather.auto===original.auto;
   const next=await autoWeatherCity(original,()=>weatherButton.isConnected&&unchanged());
   if(next&&weatherButton.isConnected&&unchanged()){weather=storeWeather(next);drawWeather();void rememberWeatherCity(next)}
   await initialRefresh;if(next&&weatherButton.isConnected)await refreshWeather()
  }finally{dayWeatherBusy=false}
 }
 weatherDayRefresh=updateDayWeather;
 drawWeather();
 const today=state.today&&new Date(state.today.time).toDateString()===new Date().toDateString()?dailySelection(state):null;
 const chosen=today&&today.items.every(has)?{...today,items:today.items.map(hydrate)}:null;
 const dayPhoto=chosen?box('looks-chosen'):asset('looks-day.webp','looks-day-photo');
 if(chosen){const heading=box('looks-chosen-head');heading.append(e('h2','Твой образ на сегодня'),dailyFavoriteButton(chosen));dayPhoto.append(heading,dailyPieces(chosen,dailyItemDetail))}
 else{dayPhoto.alt='Вдохновение для образа дня';dayPhoto.decoding='async'}
 const dailyLabel=chosen?'Выбрать образ дня заново':'Подобрать образы дня';
 const dailyGo=btn(dailyLabel,()=>run('day'),'looks-submit looks-daily-submit');
 const cardsIcon=document.createElementNS('http://www.w3.org/2000/svg','svg');cardsIcon.setAttribute('viewBox','0 0 24 24');cardsIcon.setAttribute('fill','none');cardsIcon.setAttribute('stroke','currentColor');cardsIcon.setAttribute('stroke-width','1.7');cardsIcon.setAttribute('stroke-linejoin','round');cardsIcon.setAttribute('aria-hidden','true');cardsIcon.innerHTML='<rect x="3.3" y="4.3" width="12.2" height="16" rx="2.5" transform="rotate(-13 9.4 12.3)"/><path d="m16 3 4.7 2.2a2 2 0 0 1 .9 2.6l-4.3 10"/>';
 dailyGo.prepend(chosen?dailyIcon('back'):cardsIcon);dayCard.append(weatherButton,dayPhoto,dailyGo);
 const purchase=box('looks-surface looks-purchase'),purchaseTitle=e('h2','Что докупить','looks-section-title');
 const budget=input('₽','number');budget.value=cfg.budget||20000;budget.min='1';budget.step='1';budget.inputMode='numeric';
 const budgetField=field('Бюджет на покупку',budget);budgetField.className='looks-budget-field';
 const range=input('','range');range.min='1000';range.step='500';range.max=String(Math.max(50000,Number(budget.value)||0));range.value=budget.value;range.setAttribute('aria-label','Бюджет на покупку, ₽');
 const rangePaint=()=>range.style.setProperty('--range-fill',((Number(range.value)-Number(range.min))/(Number(range.max)-Number(range.min))*100)+'%');
 rangePaint();
 budget.addEventListener('input',()=>{range.max=String(Math.max(50000,Number(budget.value)||0));range.value=budget.value;rangePaint();invalidate()});
 range.addEventListener('input',()=>{budget.value=range.value;rangePaint();invalidate()});
 const shopsTitle=e('h3','Магазины','looks-subtitle'),chips=box('looks-shop-list');
 function drawShops(){
  chips.replaceChildren();
  const header=box('looks-shop-caption');const note=e('span','Выбрано '+selectedShops.length+' из 3');note.setAttribute('role','status');header.append(note);
  const list=box('looks-brand-chips');list.setAttribute('aria-label','Выбранные бренды');
  for(const key of selectedShops){
   const chip=btn('',()=>{selectedShops=selectedShops.filter(h=>h!==key);selectedManufacturers=PCLOMultiBrand.clean(selectedManufacturers,selectedShops);invalidate();drawShops()},'brand-chip');
   chip.setAttribute('aria-label','Убрать '+availableShops[key]);
   const cross=e('span','×','brand-chip-remove');cross.setAttribute('aria-hidden','true');chip.append(e('span',availableShops[key]),cross);list.append(chip);if(PCLOMultiBrand.stores[key])list.append(btn(selectedManufacturerSummary(key,selectedManufacturers),()=>picker.click(),'multibrand-chip'))
  }
  const picker=btn('',()=>openBrandPicker({hosts:selectedShops.slice(),allowed:availableShops,manufacturers:selectedManufacturers,trigger:picker,onApply:(hosts,manufacturers)=>{selectedShops=hosts;selectedManufacturers=manufacturers;invalidate();drawShops();chips.querySelector('.brand-picker')?.focus({preventScroll:true})}}),'brand-picker looks-brand-picker');
  picker.setAttribute('aria-haspopup','dialog');picker.setAttribute('aria-controls','brands-dialog');picker.setAttribute('aria-expanded','false');
  picker.append(lookUIIcon('plus'),e('span',selectedShops.length?'Изменить магазины':'Выбрать магазины'));
  chips.append(header,list,picker)
 }
 const limits=box('looks-budget-limits');limits.append(e('span','1 000 ₽'),e('span','50 000 ₽'));const updateLimit=()=>limits.lastChild.textContent=Number(range.max).toLocaleString('ru-RU')+' ₽';budget.addEventListener('input',updateLimit);updateLimit();drawShops();purchase.append(purchaseTitle,budgetField,range,limits,shopsTitle,chips);
 const settingsCard=box('looks-surface looks-settings'),settingsGrid=box('looks-settings-grid');
 const occ=select(lookOccasions,cfg.occasion);
 if(!occ.value)occ.value='everyday';
 const season=select(seasons,cfg.season);if(!season.value)season.value='any';
 const temp=input('—','number');temp.min=-60;temp.max=60;temp.inputMode='numeric';
 let tempMode=['auto','manual','season'].includes(cfg.tempMode)?cfg.tempMode:cfg.season&&cfg.season!=='any'?'season':'auto';
 if(tempMode==='manual')temp.value=cfg.temp??'';
 if(tempMode==='auto')season.value='any';
 const tempAction=btn('',null,'looks-temp-action'),tempStatus=e('span','','looks-temp-status'),tempCaption=e('label','Температура','looks-temp-caption');
 temp.id='looks-temperature';tempCaption.htmlFor=temp.id;temp.setAttribute('aria-label','Температура, °C');
 const thermometer=document.createElementNS('http://www.w3.org/2000/svg','svg');
 for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))thermometer.setAttribute(k,v);
 thermometer.innerHTML='<path d="M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0Z"/><path d="M12 9v8"/>';
 const tempIcon=box('looks-temp-icon');tempIcon.append(thermometer);
 const tempCopy=box('looks-temp-copy');tempCopy.append(tempCaption,tempStatus);
 const tempValue=box('looks-temp-value');tempValue.append(temp,e('span','°C'));
 const tempField=box('looks-temperature-card');const tempIdentity=box('looks-temp-identity');tempIdentity.append(tempIcon,tempCopy);tempField.append(tempIdentity,tempValue,tempAction);
 temperatureSync=()=>{
  if(tempMode==='auto')temp.value=weather.temp!==''&&Number.isFinite(Number(weather.temp))&&(weather.manual||Date.now()-weather.updated<WEATHER_TTL)?String(weather.temp):'';
  tempField.dataset.mode=tempMode;
  tempStatus.textContent=tempMode==='auto'?(temp.value!==''?'По погоде':weather.city?'Ожидаем погоду':'Не указана'):tempMode==='manual'?'Вручную':'По сезону';
  tempAction.textContent=tempMode==='auto'&&temp.value!==''?'Изменить':'По погоде';
  tempAction.setAttribute('aria-label',tempMode==='auto'&&temp.value!==''?'Изменить источник температуры':'Определить температуру по погоде');
 };temperatureSync();
 tempAction.onclick=()=>{const wasAuto=tempMode==='auto';tempMode='auto';season.value='any';invalidate();if(wasAuto&&temp.value!==''||!weather.city||!validCity(weather))weatherEditor(applyWeather);else{temperatureSync();void updateDayWeather()}};

 const count=input('','range');count.min='6';count.max='20';count.step='1';count.id='looks-capsule-count';count.value=String(Math.min(20,Math.max(6,Math.round(Number(cfg.count)||10))));count.setAttribute('aria-label','Количество вещей в капсуле');
 const countField=box('looks-capsule-count looks-capsule-slider'),countHeader=box('looks-capsule-heading'),countLabel=e('label','Вещей в капсуле'),countValue=e('output'),countScale=box('looks-capsule-scale'),countHint=e('p','','looks-capsule-hint');
 countLabel.htmlFor=count.id;countValue.setAttribute('for',count.id);countHeader.append(countLabel,countValue);countScale.append(e('span','6'),e('span','12'),e('span','20'));countField.append(countHeader,count,countScale,countHint);
 function paintCount(){const n=Number(count.value);countValue.textContent=String(n);count.setAttribute('aria-valuetext',n+' '+wardrobeWord(n));count.style.setProperty('--range-fill',((n-6)/14*100)+'%');countHint.textContent=n<=8?'Мини-капсула':n<=14?'Базовая капсула':'Расширенная капсула'}
 paintCount();count.oninput=()=>{paintCount();invalidate()};
 const pins=box('looks-pins looks-field'),pinCard=box('looks-surface looks-anchors');
 function choosePins(){
  const byUrl=new Map(state.items.map(p=>[p.url,personalRow(p)]));
  let draft=normalizeLookPins(state.items,picks),query='',category='';
  const list=box('looks-picker-grid'),note=e('p','','looks-picker-note'),search=input('Найти вещь','search'),tabs=box('wardrobe-categories base-catalog-categories'),hint=e('p','До 4 вещей, по одной из каждой категории. Новая вещь заменит предыдущую.','looks-picker-hint');
  note.setAttribute('aria-live','polite');tabs.setAttribute('aria-label','Категории вещей');
  for(const [key,title] of [['','Все'],...Object.entries(lookCategories)]){const b=btn(title,()=>{category=key;render();b.scrollIntoView({block:'nearest',inline:'nearest'})},'wardrobe-category');b.dataset.category=key;tabs.append(b)}
  const tools=box('looks-picker-tools');tools.append(wardrobeSearch(search),tabs);
  const apply=btn('Готово',()=>{picks=normalizeLookPins(state.items,draft);invalidate();drawPins();dlg.close()},'pcbtn dark looks-picker-apply');
  function render(message=''){
   note.textContent=message||'Выбрано '+draft.length+' из 4';apply.textContent=draft.length?'Готово · '+draft.length:'Готово';
   for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.category===category));
   list.replaceChildren();
   const filtered=state.items.filter(p=>byUrl.get(p.url)&&(!category||byUrl.get(p.url).category===category)&&(!query||[p.title,p.name,colors[p.color_family]].join(' ').toLowerCase().includes(query)));
   if(!filtered.length){list.append(label('Нет подходящих вещей.'));return}
   for(const p of filtered){
    const selected=draft.includes(p.url),cat=byUrl.get(p.url).category,previous=draft.find(u=>byUrl.get(u)?.category===cat);
    const t=btn('',()=>{
     const next=toggleLookPin(draft,p.url,byUrl);draft=next.urls;
     if(next.full){note.textContent='Можно выбрать не более 4 вещей.';return}
     render(next.replaced?'Заменили вещь: '+lookCategories[next.replaced].toLowerCase():'')
    },'looks-picker-item');
    t.setAttribute('aria-pressed',String(selected));t.setAttribute('aria-label',productTitle(p)+(previous&&!selected?', заменить выбранную вещь этой категории':''));const pic=box('looks-picker-picture');pic.append(photo(p));const check=box('looks-picker-check');check.append(lookUIIcon(selected?'check':'plus'));pic.append(check);t.append(pic,e('span',p.title||p.name));list.append(t)
   }
  }
  search.oninput=()=>{query=search.value.toLowerCase().trim();render()};
  const bar=box('looks-picker-bar');bar.append(note,btn('Сбросить',()=>{draft=[];render()},'pclink'));
  render();wardrobeModal('Вещи из гардероба',tools,bar,hint,list,apply)
 }
 function drawPins(){
  picks=normalizeLookPins(state.items,picks);
  const head=box('looks-pins-head');head.append(e('h2','Вещи для образа','looks-section-title'));
  const right=box('looks-anchor-count');right.append(e('span',picks.length+' из 4'));
  if(picks.length)right.append(btn('Сбросить',()=>{picks=[];invalidate();drawPins()},'looks-reset'));head.append(right);
  const line=box('looks-pin-line');
  const pick=()=>{if(!active())return gate(()=>navigatePage('closet'));if(!state.items.length)return navigatePage('closet');choosePins()};
  for(const url of picks){const p=state.items.find(x=>x.url===url);if(!p)continue;
   const b=btn('',()=>{picks=picks.filter(u=>u!==p.url);invalidate();drawPins()},'looks-pin-thumb');b.setAttribute('aria-label','Убрать '+(p.title||p.name));b.append(photo(p),e('span','×'));line.append(b)
  }
  for(let i=picks.length;i<4;i++){const add=btn('',pick,'looks-pin-add');add.append(lookUIIcon('plus'));add.setAttribute('aria-label','Добавить вещь');line.append(add)}
  pins.replaceChildren(head,e('p',picks.length?'Подберём сочетания с выбранными вещами.':'Необязательно. Выбери до 4 вещей или доверь подбор P:CLO.','looks-anchor-hint'),line,btn(picks.length?'Изменить выбор':'Выбрать вещи',pick,'looks-choose-pins'));
 }
 pinCard.append(pins);drawPins();
 const occasionField=field('Повод',occ),seasonField=field('Сезон',season);
 for(const el of [occasionField,seasonField])el.className='looks-field';
 settingsGrid.append(occasionField,seasonField,tempField,countField);
 settingsCard.append(e('h2','Настройки образа','looks-section-title'),settingsGrid);
 occ.onchange=()=>invalidate();count.onchange=()=>{paintCount();invalidate()};
 season.onchange=()=>{tempMode=season.value==='any'?'auto':'season';temp.value='';temperatureSync();invalidate()};
 temp.oninput=()=>{tempMode='manual';season.value='any';temperatureSync();invalidate()};
 const go=btn('Подобрать образы',()=>run(lookKind),'looks-submit');
 function setBusy(value){
  busy=value;dailyGo.disabled=go.disabled=value;dailyGo.setAttribute('aria-busy',String(value));go.setAttribute('aria-busy',String(value));
  go.textContent=value?'Подбираем…':lookKind==='cap'?'Собрать капсулу':'Подобрать образы';
  dailyGo.replaceChildren(chosen?dailyIcon('back'):cardsIcon,document.createTextNode(value?'Подбираем…':dailyLabel))
 }
 function invalidate(){session++;found=[];votes=[];pos=0;results.replaceChildren();msg.textContent='';if(busy)setBusy(false)}
 function sync(){
  modes.sync(lookKind);source.sync(mode);
  const isDay=lookKind==='day';
  sourceTitle.hidden=source.hidden=isDay;dayCard.hidden=!isDay;
  wrap.dataset.lookKind=lookKind;purchase.hidden=isDay||mode!=='mix';settingsCard.hidden=pinCard.hidden=go.hidden=isDay;
  countField.hidden=lookKind!=='cap';go.textContent=lookKind==='cap'?'Собрать капсулу':'Подобрать образы';
 }
 function paint(){
  results.replaceChildren();
  if(found[0]?.capsule)results.append(lookView(found[0]));
  else if(found.length&&!found[0].daily)showDeck(results)
 }
 async function run(kind){
  if(busy)return;
  if(!active())return gate(()=>navigatePage('looks'));
  if(!state.items.length){msg.textContent='Сначала добавь вещи в гардероб.';return navigatePage('closet')}
  const daily=kind==='day',caps=kind==='cap',mix=!daily&&mode==='mix';
  const cap=mix?Number(budget.value):1;
  if(!Number.isFinite(cap)||cap<=0){msg.textContent='Укажи бюджет больше нуля.';budget.focus();return}
  if(mix&&!selectedShops.length){msg.textContent='Выбери хотя бы один магазин.';chooseShops();return}
  if(daily&&weather.manual&&Date.now()-weather.updated>=86400000){weather={...weather,temp:''};drawWeather()}
  if(daily&&(!weather.city||weather.temp===''&&!validCity(weather))){weatherEditor(applyWeather);return}
  if(!daily&&tempMode==='auto')temperatureSync();
  const c=daily?weather.temp:temp.value;
  if(c!==''&&(!Number.isFinite(Number(c))||+c < -60||+c > 60)){msg.textContent='Проверь температуру.';return}
  let period=daily||tempMode==='auto'&&c!==''?weatherPeriod(weather):c!==''?(+c<=5?'winter':+c>=23?'summer':'mid'):season.value;
  const occasion=daily?'everyday':occ.value;
  // Daily selection does not overwrite the manual outfit filters or purchase settings.
  const settings=daily?null:{occasion,shop:selectedShops[0]||cfg.shop,shops:selectedShops.slice(),manufacturers:selectedManufacturers,budget:budget.value,temp:tempMode==='manual'?c:'',tempMode,season:season.value,count:Number(count.value)};
  results.replaceChildren();msg.textContent=daily?'':'Подбираем…';const ticket=++session;setBusy(true);
  if(daily){const loading=box('daily-loading');loading.append(e('div',null,'daily-spinner'),e('p','Подбираем образы…'));dailyModal(loading);dailyDialog.onclose=()=>{if(busy&&ticket===session){session++;setBusy(false)}}}
  try{
   if((daily||tempMode==='auto')&&!weather.manual&&validCity(weather)&&(weather.temp===''||Date.now()-weather.updated>=WEATHER_TTL)){
    try{const fresh=await fetchDailyWeather(weather);if(ticket!==session||daily&&!dailyDialog.open)return;weather=storeWeather(fresh);drawWeather();period=weatherPeriod(weather)}
    catch{if(daily&&dailyDialog.open)dailyDialog.close();msg.textContent='Не удалось обновить погоду. Выбери сезон или введи температуру вручную.';weather={...weather,temp:'',updated:0};drawWeather();return}
   }
   const mine=state.items.map(personalRow).filter(Boolean);
   if(!mine.length){if(daily&&dailyDialog.open)dailyDialog.close();msg.textContent='Не удалось определить категории. Укажи тип вещи в гардеробе.';return}
   const shopsToLoad=mix?selectedShops.slice():[];
   const loaded=await Promise.all(shopsToLoad.map(catalog));
   if(ticket!==session||!active())return;
   const rows=[...new Map(loaded.flat().filter(x=>PCLOMultiBrand.allowed(x,selectedManufacturers)&&!has(x)&&x.price<=cap).map(x=>[x.url,x])).values()];
   picks=normalizeLookPins(state.items,picks);
   const locks=daily?[]:picks.slice();
   const currentTemp=daily||tempMode==='auto'?weather.temp:tempMode==='manual'?c:'';
   const preferences={direction:profileDirection(),includeShoes:prefsSnapshot().includeShoes,temperature:currentTemp!==''&&currentTemp!=null?Number(currentTemp):null};
   let {options,diagnostics}=await workerRun({occasion,mine,rows,period,cap,locks,caps,count:Number(count.value),preferences});
   if(ticket!==session||!active()||daily&&!dailyDialog.open)return;
   if(daily)options=options.filter(o=>o.items.every(has));
   if(!options.length){if(daily&&dailyDialog.open)dailyDialog.close();found=[];const issue=diagnostics?.lockedIssues?.[0];msg.textContent=issue?.reason==='season'?'Закреплённая вещь «'+issue.name+'» не подходит выбранному сезону или температуре. Измени сезон либо выбор вещи.':issue?.reason==='preferences'?'Закреплённая вещь «'+issue.name+'» не подходит заданным предпочтениям. Проверь настройки.':issue?.reason==='classification'?'Не удалось определить категорию закреплённой вещи «'+issue.name+'». Проверь её тип в гардеробе.':mix&&!rows.length?'В выбранных магазинах нет доступных вещей в этом бюджете и не нашлось сочетаний из гардероба.':daily?'Не нашлось сочетаний. Проверь температуру и добавь в гардероб верх и низ.':caps&&diagnostics?.reason==='no_personal_eligible'?'В гардеробе нет вещей, подходящих выбранному сезону и настройкам. Измени сезон или предпочтения.':caps&&diagnostics?.reason==='missing_category'?'Не хватает вещей подходящей категории для капсулы. Проверь сезон, обувь и магазины.':caps&&diagnostics?.reason==='budget_shortfall'?'Даже минимальные цены товаров не укладываются в бюджет для такого количества вещей. Уменьши размер капсулы или увеличь бюджет.':caps?'Не удалось собрать капсулу из '+count.value+' вещей с текущими условиями. Попробуй меньший размер или увеличь бюджет.':'Нет сочетания. Проверь сезон, выбранные вещи, магазины и бюджет.';return}
   if(daily){const recent=state.history.slice(0,3).flatMap(h=>h.urls);let score=o=>o.items.filter(x=>recent.includes(x.url)).length;options.sort((a,b)=>Number(b.complete)-Number(a.complete)||score(a)-score(b));options=options.map(o=>({...o,daily:true}))}
   if(daily){found=[];msg.textContent='';showDailyDeck(options,weather);return}
   pos=0;votes=[];found=options;msg.textContent=[options.some(o=>o.relaxedStyle)?'Подобрали совместимые вещи с более широкими предпочтениями по стилю.':'',caps&&options[0].actualCount<Number(count.value)?'Нашлась совместимая капсула из '+options[0].actualCount+' вещей вместо '+count.value+'. Закреплённые вещи сохранены.':''].filter(Boolean).join(' ');paint();
   // Existing cloud settings persistence is retained for custom outfits and capsules.
   if(settings)await save(s=>s.settings={...s.settings,...settings});
   if(currentPage==='looks'&&found.length)root.querySelector('.looks-results')?.scrollIntoView({block:'start',behavior:'smooth'});
  }catch(ex){if(ticket===session){if(daily&&dailyDialog.open)dailyDialog.close();msg.textContent='Не удалось собрать. Проверь параметры и попробуй снова.';console.warn(ex)}}
  finally{if(ticket===session)setBusy(false)}
 }
 const wrap=box('looks-home');wrap.append(looksHero(),selectorCard,dayCard,settingsCard,pinCard,purchase,go,msg);
 
 host.replaceChildren(wrap);root.insertBefore(results,grid);
 sync();paint();void updateDayWeather();
 if(!found.length&&autoRun){autoRun=false;const k=requestedKind||lookKind;requestedKind=null;lookKind=k;sync();run(k)}
}

/* Wardrobe — visual collection with quick filters and a single action per garment. */
let wardrobeCategory='',wardrobeQuery='';
const wardrobeCategories={'':'Все вещи',top:'Верх',bottom:'Низ',layer:'Второй слой',outer:'Верхняя одежда',shoe:'Обувь'};
const wardrobeWord=n=>n%100>=11&&n%100<=14?'вещей':n%10===1?'вещь':n%10>=2&&n%10<=4?'вещи':'вещей';
function wardrobeButton(icon,title,fn,cls){const b=btn('',fn,cls);b.append(lookUIIcon(icon),e('span',title));return b}
function wardrobeSearch(q){const search=box('wardrobe-search');search.append(lookUIIcon('search'),q);return search}
function wardrobeModal(title,...nodes){
 modal(title,...nodes);dlg.classList.add('pc-wardrobe-sheet');
 const header=box('wardrobe-modal-header'),heading=e('h2',title);heading.id='wardrobe-modal-title';
 const close=wardrobeButton('close','',()=>dlg.close(),'wardrobe-circle');close.setAttribute('aria-label','Закрыть');
 header.append(heading,close);dlg.firstChild.replaceWith(header);dlg.setAttribute('aria-labelledby',heading.id);
}
function removeWardrobeItem(p){
 if(!active()||!confirm('Удалить вещь и связанные личные образы?'))return;
 dlg.close();found=[];return save(s=>{if(dailySelection(s)?.items.some(x=>x.url===p.url))s.today=null;s.items=s.items.filter(x=>x.url!==p.url);s.looks=s.looks.filter(l=>!l.items.some(x=>x.url===p.url));s.history=s.history.filter(l=>!l.urls.includes(p.url))});
}
function wardrobeDetail(p){
 const opts={owned:true,readOnly:!active()};
 if(active()){if(p.kind)opts.edit=()=>editor(p);opts.remove=()=>removeWardrobeItem(p)}
 productDetail(p,undefined,opts)
}
function wardrobeItemMenu(p){
 if(!active())return;
 const actions=box('wardrobe-item-actions');
 actions.append(productAction('hanger','Собрать образ',()=>startOwned(p)),productAction('grid','Подробнее о вещи',()=>wardrobeDetail(p)));
 if(p.kind)actions.append(productAction('edit','Изменить вещь',()=>editor(p)));
 const del=productAction('trash','Удалить вещь',()=>removeWardrobeItem(p));del.classList.add('wardrobe-delete');actions.append(del);
 wardrobeModal(productTitle(p),actions)
}
function wardrobeCard(p){
 const card=e('article',null,'wardrobe-card'),media=box('wardrobe-media'),open=()=>wardrobeDetail(p),picture=btn('',open,'wardrobe-picture');picture.setAttribute('aria-label','Подробнее: '+productTitle(p));picture.append(photo(p));media.append(picture);
 if(active()){const menu=wardrobeButton('more','',()=>wardrobeItemMenu(p),'wardrobe-circle wardrobe-more');menu.setAttribute('aria-label','Действия: '+productTitle(p));media.append(menu)}
 const info=btn('',open,'wardrobe-item-info');info.append(e('strong',productTitle(p)));
 const details=[colors[p.color_family],p.size].filter(Boolean);if(details.length)info.append(e('small',details.join(' · ')));
 card.append(media,info);if(active())card.append(wardrobeButton('hanger','Собрать образ',()=>startOwned(p),'wardrobe-compose'));return card
}
function wardrobeCatalogCard(p,base,back){
 const card=e('article',null,'wardrobe-card'),media=box('wardrobe-media'),owned=has(p);
 const open=()=>base?wardrobeModal(productTitle(p),(()=>{const b=box('wardrobe-base-preview');b.append(photo(p),e('p',[types[p.kind],colors[p.color_family]].filter(Boolean).join(' · ')));return b})(),wardrobeButton(owned?'check':'plus',owned?'В гардеробе':'Добавить в гардероб',()=>add(p),'wardrobe-modal-primary'),btn('Назад к базовым вещам',templates,'wardrobe-secondary')):productDetail(p,back);
 const picture=btn('',open,'wardrobe-picture');picture.setAttribute('aria-label',productTitle(p));picture.append(photo(p));media.append(picture);
 const info=btn('',open,'wardrobe-item-info');info.append(e('strong',productTitle(p)),e('small',base?(colors[p.color_family]||types[p.kind]):productBrand(p)));if(!base)info.append(e('b',productPrice(p)));
 const action=wardrobeButton(owned?'check':'plus',owned?'В гардеробе':'Добавить',()=>add(p),'wardrobe-compose');if(owned)action.disabled=true;
 card.append(media,info,action);if(!base){const legal=box('wardrobe-catalog-legal');window.PCLOAffiliate?.disclose(legal,p);if(legal.childElementCount)card.append(legal)}
 return card
}
function wardrobeHome(){
 const container=box('wardrobe-home'),hero=box('wardrobe-hero'),heading=box('wardrobe-hero-heading'),title=e('h2','Мой гардероб'),count=e('span',state.items.length+' из 300 вещей','wardrobe-count');
 heading.append(title,count);const meter=e('progress',null,'wardrobe-progress');meter.max=300;meter.value=state.items.length;meter.setAttribute('aria-label','Заполненность гардероба');
 hero.append(heading,meter);container.append(hero);root.append(container);
 if(!active()){
  if(!grace()){const teaser=box('wardrobe-guest');teaser.append(sample(false),e('p','Добавляй свои вещи и собирай образы из гардероба.'),btn(state.registered?'Перейти в профиль':'Попробовать 7 дней',()=>state.registered?navigatePage('account'):gate(closet),'wardrobe-modal-primary'));if(!state.signed)teaser.append(btn('Уже есть аккаунт? Войти',()=>authForm(),'wardrobe-secondary'));container.append(teaser);return}
  container.append(e('p','Только просмотр. До удаления — '+date(state.until+14*day),'wardrobe-readonly'),btn('Перейти в профиль',()=>navigatePage('account'),'wardrobe-secondary'))
 }else{
  hero.append(wardrobeButton('camera','Добавить вещь',()=>editor(),'wardrobe-add'));
  const sources=box('wardrobe-sources');
  sources.append(wardrobeButton('grid','Базовые вещи',templates,'wardrobe-source'),wardrobeButton('bag','Из магазина',()=>browse(true),'wardrobe-source'));
  container.append(sources)
 }
 const toolbar=box('wardrobe-toolbar'),headingRow=box('wardrobe-section-heading'),catList=box('wardrobe-categories'),search=input('Поиск по гардеробу','search'),grid=box('wardrobe-grid'),resultCount=e('span','','wardrobe-result-count'),empty=box('wardrobe-empty');
 search.value=wardrobeQuery;search.setAttribute('aria-label','Поиск по гардеробу');headingRow.append(e('h3','Вещи'),resultCount);toolbar.append(headingRow,wardrobeSearch(search),catList);container.append(toolbar,grid,empty);
 const items=state.items.map(p=>({p,category:personalRow(p)?.category||'',card:wardrobeCard(p)}));
 function renderFilter(){
  const q=wardrobeQuery.trim().toLowerCase();let n=0;
  for(const x of items){const visible=(!wardrobeCategory||wardrobeCategory===x.category)&&(!q||[productTitle(x.p),colors[x.p.color_family],x.p.size,types[x.p.kind]].filter(Boolean).join(' ').toLowerCase().includes(q));x.card.hidden=!visible;if(visible)n++}
  resultCount.textContent=n+' '+wardrobeWord(n);grid.hidden=n===0;empty.hidden=n!==0;empty.replaceChildren();
  if(!n){empty.append(lookUIIcon('wardrobe'),e('strong',items.length?'Ничего не найдено':'Гардероб пока пуст'),e('p',items.length?'Попробуй другой запрос или категорию.':'Добавь первую вещь по фото, из базовых вещей или магазина.'));if(items.length)empty.append(btn('Сбросить фильтры',()=>{wardrobeCategory=wardrobeQuery='';search.value='';renderFilter()},'wardrobe-secondary'));else if(active())empty.append(wardrobeButton('plus','Добавить вещь',()=>editor(),'wardrobe-modal-primary'))}
  for(const b of catList.children)b.setAttribute('aria-pressed',String(b.dataset.category===wardrobeCategory))
 }
 for(const [key,name] of Object.entries(wardrobeCategories)){const b=btn(name,()=>{wardrobeCategory=key;renderFilter()},'wardrobe-category');b.dataset.category=key;catList.append(b)}
 catList.setAttribute('aria-label','Категории вещей');search.oninput=()=>{wardrobeQuery=search.value;renderFilter()};
 grid.append(...items.map(x=>x.card));renderFilter()
}
function closet(){
 root.replaceChildren();
 if(currentPage!=='looks'){wardrobeHome();return}
 const bar=box('pcpanel looks-home-host'),grid=box('pcgrid');grid.hidden=true;root.append(bar,grid);renderLookHome(bar,grid)
}
function page(p){
 planView=false;document.body.classList.remove('show-plans');
 for(const id of ['looks','closet']){const el=$('nav-'+id);if(id===p)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current')}
 session++;root.hidden=!['looks','closet'].includes(p);$('nav-looks').classList.toggle('is-active',p==='looks');if(p==='looks'&&requestedKind){lookKind=requestedKind;autoRun=true} $('nav-closet').classList.toggle('is-active',p==='closet');
 if(!root.hidden)closet();if(p==='account')profile()
}
$('about-app').onclick=()=>modal('О P:CLO',label('Бесплатно подбирай образы из магазинов, собирай капсулы и делись ими. Избранное остаётся в этом браузере.'),label('В PRO можно добавить свои вещи и выбирать образы дня. Первые 7 дней после регистрации — бесплатно, без карты.'),label(notice),btn('Открыть профиль',()=>{dlg.close();navigatePage('account')},'pcbtn dark'));

window.PC={visualBetaOwner:()=>identity?.id||'',displayPhoto,photoRef:value=>photoRef.test(value||''),fit:localFit,direction:profileDirection,page,offer,total,completePublic,sharedReplace,personalFavorites,personalFavoriteCount,favoriteItemCard,favoriteFeedback:flash};
$('nav-closet').onclick=()=>navigatePage('closet');$('nav-looks').onclick=()=>navigatePage('looks');
for(const [id,m] of [['own','mine'],['mixed','mix']]){const button=$(id);if(button)button.onclick=()=>gate(()=>{mode=m;found=[];requestedKind='looks';navigatePage('looks')})}
renderFavorites();
await check();
 if(readPair()){void claimConfirmed();}
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void claimConfirmed()});
 window.addEventListener('focus',()=>void claimConfirmed());
 window.addEventListener('pageshow',()=>void claimConfirmed());
 window.addEventListener('storage',ev=>{if(ev.key===pairKey&&readPair())void claimConfirmed()});
 setInterval(()=>{if(readPair()&&!claiming)void claimConfirmed()},10000);
 sb.auth.onAuthStateChange((event,s)=>{
 if(event==='SIGNED_OUT'&&state.signed)location.replace(location.pathname);
 if(event==='SIGNED_IN'&&state.owner&&s?.user.id!==state.owner)location.replace(location.pathname);
});
if(new URLSearchParams(location.search).has('recovery')&&identity){
 window.history.replaceState(null,'',location.pathname);navigatePage('account');authForm('update')
}else if(signupArrival){
 history.replaceState(null,'',location.pathname);
 if(identity){navigatePage('closet');flash('Почта подтверждена. Добро пожаловать!')}
 else modal('Вернись в приложение',label('Если ты подтвердил почту по ссылке, вернись в исходную вкладку P:CLO. Там завершится вход. Если ссылка просрочена, запроси новое письмо.'),btn('Войти здесь',()=>authForm(),'pcbtn dark'));
}else if(new URLSearchParams(location.search).has('personal')){
 history.replaceState(null,'',location.pathname+location.hash);navigatePage('account');if(state.signed&&!state.registered)gate(()=>navigatePage('closet'))
}
setInterval(()=>{if(!document.hidden&&state.signed)check()},60000);
setInterval(()=>{if(last!==active()||expired()&&state.items.length){if(expired()){resetPhotoCache();Object.assign(state,initial(),{until:state.until,shift:state.shift});dlg.close();dlg.replaceChildren()}refresh();check()}},3000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){check();if(currentPage==='looks')void weatherDayRefresh?.()}});
window.addEventListener('pageshow',ev=>{if(ev.persisted)location.reload()});
})();