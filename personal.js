// P:CLO local QA only. No credentials, network billing or cloud storage.
(async function(){
'use strict';
const root=$('closet-page'), plan=$('pc-plan'), day=86400000;
const types={tee:'Футболка',shirt:'Рубашка',polo:'Поло',knit:'Свитер',hoodie:'Худи',jeans:'Джинсы',trousers:'Брюки',chinos:'Чиносы',shorts:'Шорты',sneakers:'Кеды',boots:'Ботинки',derby:'Туфли дерби',loafers:'Лоферы',jacket:'Куртка',coat:'Пальто',blazer:'Пиджак',overshirt:'Рубашка верхняя'};
const colors={white:'Белый',black:'Чёрный',gray:'Серый',navy:'Тёмно-синий',blue:'Синий',beige:'Бежевый',olive:'Оливковый',brown:'Коричневый',burgundy:'Бордовый',red:'Красный'};
const box=(cls='pcrow')=>e('div',null,cls),label=t=>e('p',t,'pcnote');
function btn(t,fn,cls='pcbtn'){const b=e('button',t,cls);b.type='button';b.onclick=fn;return b}
function select(dict,val){const s=e('select');for(const [k,v] of Object.entries(dict))s.add(new Option(v,k));if(val)s.value=val;return s}
function field(t,input){const l=e('label',t);l.append(input);return l}
function input(ph,type='text'){let a=e('input');a.type=type;a.placeholder=ph;return a}
const dlg=e('dialog',null,'pcmodal');document.body.append(dlg);
function modal(title,...nodes){let head=box();head.append(e('h2',title),btn('Закрыть',()=>dlg.close(),'pclink'));dlg.replaceChildren(head,...nodes);if(!dlg.open)dlg.showModal();dlg.scrollTop=0}
const toast=e('div',null,'pctoast');toast.role='status';document.body.append(toast);
function flash(t){toast.textContent=t;clearTimeout(flash.timer);flash.timer=setTimeout(()=>toast.textContent='',3200)}
const initial=()=>({today:null,until:0,items:[],looks:[],history:[],settings:{},shift:0});
let last=false,state=initial(),db,rev=0,mode='mine',picks=[],found=[],session=0;
const now=()=>Date.now()+state.shift;
const date=t=>new Date(t).toLocaleString('ru-RU',{dateStyle:'long',timeStyle:'short'});
const active=()=>state.until>now(),grace=()=>state.until>0&&!active()&&now()<state.until+14*day;
const expired=()=>state.until>0&&now()>=state.until+14*day;
const has=p=>state.items.some(i=>i.url===p.url);
function load(){return new Promise((ok,no)=>{let req=db.transaction('profile').objectStore('profile').get(1);req.onsuccess=()=>ok(req.result);req.onerror=no})}
const broadcast=new BroadcastChannel('pclo-preview-1');
async function save(change){
 try{
  await new Promise((ok,no)=>{
   let tx=db.transaction('profile','readwrite'),store=tx.objectStore('profile'),r=store.get(1);
   r.onsuccess=()=>{if((r.result?.rev||0)!==rev){tx.abort();return}
    const next=structuredClone(state);change(next);next.rev=rev+1;store.put(next,1);
    tx.oncomplete=()=>{state=next;rev=state.rev;ok()}};
   tx.onabort=no;tx.onerror=no;
  });
  broadcast.postMessage('changed');refresh();return true
 }catch{flash('Сохранение не удалось. Проверь свободное место и обнови страницу.');return false}
}
function refresh(){
 session++;last=active();picks=picks.filter(u=>state.items.some(p=>p.url===u));
 if(!active()){found=[];votes=[];pos=0};
 if(!root.hidden)closet();profile();
 document.querySelectorAll('[data-mine]').forEach(b=>b.textContent=has({url:b.dataset.mine})?'В гардеробе':'+ В гардероб');
 document.querySelectorAll('[data-balance]').forEach(b=>b.update?.())
}
async function check(){
 if(expired()){
  found=[];picks=[];dlg.close();root.replaceChildren();
  await save(s=>Object.assign(s,initial(),{registered:true,shift:s.shift}));
 }else refresh()
}
function gate(next){
 if(active())return next();
 if(state.registered){navigatePage('account');return}
 const start=btn('Создать тестовый профиль',async()=>{
  start.disabled=true;
  if(await save(s=>{s.registered=true;s.until=Date.now()+7*day;s.trial=true})){dlg.close();next()}else start.disabled=false
 },'pcbtn dark');
 modal('7 дней Personal бесплатно',label('Добавь свою вещь, собери комплект и узнай, что докупить. Затем 399 ₽ за месяц вручную. Без карты и автосписаний.'),label('Один тестовый профиль в этом браузере. Фото и данные хранятся на устройстве. Через 14 дней после окончания доступа личный гардероб и история удалятся при открытии приложения. Избранное Free останется.'),start)
}
function profile(){
 const panel=box('pcpanel'),title=!state.registered?'Free':active()?state.trial?'Personal · пробный период':'Personal · тестовый месяц':grace()?'Personal · только просмотр':'Free · профиль сохранён';
 panel.append(e('h2',title),label('Тестовый режим · только на этом устройстве. Реальных списаний нет.'));
 if(!state.registered)panel.append(btn('Попробовать 7 дней',()=>gate(()=>navigatePage('closet')),'pcbtn dark'));
 else{
  if(state.until)panel.append(label((active()?'Доступ до ':'Доступ закончился ')+date(state.until)+'. Без продления личные вещи, фото, образы и настройки будут удалены '+date(state.until+14*day)+'.'));
  else panel.append(label('Срок хранения истёк. Личные данные очищены, повторной пробы нет.'));
  panel.append(btn('Оплатить 399 ₽ · имитация',async ev=>{
    ev.currentTarget.disabled=true;
    await save(s=>{
     const t=new Date(Math.max(now(),s.until)),d=t.getUTCDate();t.setUTCDate(1);t.setUTCMonth(t.getUTCMonth()+1);let last=new Date(t);last.setUTCMonth(t.getUTCMonth()+1,0);t.setUTCDate(Math.min(d,last.getUTCDate()));s.until=t.getTime();s.trial=false
    })&&flash('Personal продлён. Деньги не списаны.')
  },'pcbtn dark'),btn('Мой гардероб',()=>navigatePage('closet')));
  if(state.until){
   panel.append(btn('Скачать данные Personal',()=>{let a=e('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(state)],{type:'application/json'}));a.download='personal.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}));
   let test=e('details');test.append(e('summary','Проверка сроков · тестовый профиль'),label('Меняется только локальное время Personal. Очистка необратима.'));
   if(active())test.append(btn('Завершить период',()=>save(s=>s.until=now())));
   else test.append(btn('Пропустить 14 дней и очистить',()=>modal('Очистить Personal?',label('Удалятся вещи, фото, образы, история и настройки тестового профиля. Избранное останется.'),btn('Подтвердить очистку',async()=>{dlg.close();await save(s=>Object.assign(s,initial(),{registered:true}));found=[];picks=[]},'pcbtn dark'))));
   panel.append(test)
  }
 }
 plan.replaceChildren(panel)
}
function photo(p){
 let img=e('img');img.loading='lazy';img.alt=p.title||p.name;img.referrerPolicy='no-referrer';
 if(p.image){img.src=p.image;img.onerror=()=>{img.replaceWith(e('span',p.name,'pcblank'))}}
 else return e('span',p.name,'pcblank');return img
}
function tile(p){
 const t=box('pctile');t.append(photo(p),e('strong',p.title||p.displayName||p.name));
 if(p.personal)t.append(label([colors[p.color_family],p.size].filter(Boolean).join(' · ')));
 else{t.append(label(shopLabel(p)+' · '+money(p.price)));appendArticle(t,p)}
 return t
}
async function add(p,old){
 found=[];
 if(!active())return gate(()=>add(p,old));
 if(!old&&has(p)){navigatePage('closet');return}
 if(!old&&state.items.length>=300)return flash('Достигнут тестовый лимит 300 вещей');
 p={...p,personal:true,price:0,currency:'RUB',available:true};
 if(await save(s=>{
  if(old){s.items=s.items.map(x=>x.url===old.url?p:x);s.looks=s.looks.filter(l=>!l.items.some(x=>x.url===old.url))}
  else s.items.unshift(p)
 })){dlg.close();flash('Вещь сохранена в гардеробе')}
}
function offer(node,p){
 if(!/^https:\/\//.test(p.url))return;
 const b=btn(has(p)?'В гардеробе':'+ В гардероб',()=>gate(()=>has(p)?navigatePage('closet'):add(p)),'pclink');
 b.dataset.mine=p.url;node.append(b)
}
function total(card,o){
 const t=label('');t.dataset.balance='';
 t.update=()=>{const items=o.items.filter(x=>!has(x));t.hidden=!active()||items.length===o.items.length;t.textContent='Осталось докупить · '+money(items.reduce((n,x)=>n+x.price,0))};
 t.update();card.querySelector('.lookhead').after(t)
}
async function compress(f){
 if(!/^image\/(png|jpeg|webp)$/i.test(f.type)||f.size>12*1024*1024)throw Error('Нужен JPEG, PNG или WebP до 12 МБ');
 const img=await createImageBitmap(f),k=Math.min(1,960/Math.max(img.width,img.height)),c=e('canvas');
 c.width=Math.max(1,Math.round(img.width*k));c.height=Math.max(1,Math.round(img.height*k));c.getContext('2d').drawImage(img,0,0,c.width,c.height);img.close();return c.toDataURL('image/webp',.8)
}
function editor(old){
 const name=input('Например, любимая рубашка'),size=input('Например, M'),type=select(types,old?.kind),color=select(colors,old?.color_family),file=input('','file'),err=label('');
 file.accept='image/jpeg,image/png,image/webp';name.maxLength=80;size.maxLength=24;name.value=old?.title||'';size.value=old?.size||'';
 let ok=btn('Сохранить вещь',async()=>{
  ok.disabled=true;
  try{
   const image=file.files[0]?await compress(file.files[0]):old?.image;
   await add({name:types[type.value],title:name.value.trim()||types[type.value],kind:type.value,color_family:color.value,size:size.value,image,url:old?.url||'https://wardrobe.invalid/'+crypto.randomUUID()},old)
  }catch(ex){err.textContent=ex.message}finally{ok.disabled=false}
 },'pcbtn dark');
 modal(old?'Изменить вещь':'Добавить вещь',field('Фотография · необязательно',file),field('Категория',type),field('Цвет',color),field('Название',name),field('Размер',size),err,ok)
}
function templates(){
 const filter=select({'':'Все категории',...types}),list=box('pcgrid');
 function draw(){list.replaceChildren();for(const x of PCLO_BASE){
  if(filter.value&&filter.value!==x.type)continue;
  let p={name:types[x.type],title:x.name,kind:x.type,color_family:x.color,url:'https://wardrobe.invalid/'+x.file,image:'./basics/'+x.file,personal:true};
  let t=tile(p);t.append(btn(has(p)?'Добавлено':'Добавить',()=>add(p)));list.append(t)
 }}
 filter.onchange=draw;draw();modal('Базовые вещи',filter,list)
}
const caches=new Map();
async function catalog(host){
 if(!caches.has(host))caches.set(host,(async()=>{
  const data=await json('./catalogs/'+host+'.json');
  if(data.host!==host||data.blocked)return [];
  const rows=data.products.filter(p=>{try{const u=new URL(p.url);return u.protocol==='https:'&&u.hostname===host&&['confirmed','store-confirmed'].includes(p.audienceStatus)&&p.available!==false&&p.currency==='RUB'&&p.price>0&&classify(p)}catch{return false}});
  return withVerifiedImages(rows)
 })().catch(()=>{caches.delete(host);return []}));
 return caches.get(host)
}
const shops=()=>Object.fromEntries([...PREPARED_HOSTS].map(h=>[h,brandNames.get(h)||h]));
function browse(){
 let q=input('Например, джинсы или артикул','search'),shop=select({'':'Все магазины',...shops()}),list=box('pcgrid'),msg=label(''),more=btn('Ещё 24',()=>show()),seq=0,rows=[],i=0;
 function show(){
  for(let p of rows.slice(i,i+24)){let t=tile(p),link=e('a','В магазин','pclink');link.href=p.url;link.target='_blank';link.rel='noopener noreferrer';t.append(link,btn(isFavorite(p)?'Убрать из избранного':'В избранное',ev=>{toggleFavoriteItem(p);ev.target.textContent=isFavorite(p)?'Убрать из избранного':'В избранное'}));offer(t,p);list.append(t)}
  i+=24;more.hidden=i>=rows.length
 }
 async function search(){
  let id=++seq;msg.textContent='Проверяем каталоги…';more.hidden=true;
  let data=await Promise.all((shop.value?[shop.value]:[...PREPARED_HOSTS]).map(catalog));if(id!==seq)return;
  const clean=s=>s.toLowerCase().replace(/[^а-яёa-z0-9]/gi,'');
  rows=data.flat().filter(p=>clean([p.name,productArticle(p),shopLabel(p)].join(' ')).includes(clean(q.value)));
  i=0;msg.textContent='Найдено '+rows.length+' · цены и наличие уточняй в магазине.'+(data.some(a=>!a.length)?' Часть каталогов недоступна.':'');list.replaceChildren();show()
 }
 q.oninput=shop.onchange=search;modal('Поиск вещей',q,shop,msg,list,more);q.focus();search()
}
function personalRow(p){
 const shorts=p.kind==='shorts';
 const x=classify({...p,color_family:p.color_family==='burgundy'?'red':p.color_family,description:p.color_family==='burgundy'?'бордовый':p.description,name:shorts?'Брюки':p.name,price:1});
 if(!x)return null;
 if(shorts){x.name=p.name;x.subtype='shorts'}
 x.price=0;privateRows.add(x);return x
}
function lookView(o,saved=false){
 const card=box('pcpanel'),grid=box('pcgrid'),cost=o.items.reduce((a,x)=>a+(has(x)?0:x.price),0);
 card.append(e('h3',o.capsule?'Моя капсула':o.daily?'Образ дня':'Комплект'),label(cost?'Осталось докупить · '+money(cost):'Всё есть в гардеробе'));
 for(const p of o.items){
  let t=tile(p);
  if(!has(p)){let a=e('a','В магазин','pclink');a.href=p.url;a.target='_blank';a.rel='noopener noreferrer';t.append(a);if(active())offer(t,p)}
  grid.append(t)
 }
 card.append(grid);
 if(active()){
  let key=outfitKey(o.items);
  if(saved)card.append(btn('Убрать из сохранённых',()=>save(s=>s.looks=s.looks.filter(l=>outfitKey(l.items)!==key))));
  else if(!state.looks.some(l=>outfitKey(l.items)===key))card.append(btn('Сохранить себе',()=>save(s=>s.looks.unshift({items:o.items.map(p=>{if(!p.personal)return p;let {image,...rest}=p;return rest}),capsule:o.capsule}))));
  if(!cost&&!o.capsule)card.append(btn('Надел сегодня',()=>save(s=>{s.history.unshift({time:now(),urls:o.items.map(x=>x.url)});s.history=s.history.slice(0,180)})))
 }
 return card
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
 const daily=found[0].daily;
 const names={office:'В офис',date:'На свидание',everyday:'На каждый день'};
 const occasion=state.settings.occasion||'everyday',title=names[occasion];
 function draw(){
  host.replaceChildren();
  if(pos>=found.length){
   const liked=found.filter((o,i)=>votes[i]),panel=box('pcpanel');
   panel.append(e('h2',liked.length?'Выбери образ дня':'Все варианты просмотрены'),btn('Посмотреть заново',()=>{pos=0;votes=[];draw()}),btn('Вернуться на шаг',()=>move(-1)));
   host.append(panel);
   for(const o of liked){let t=lookView(o);
    const chosen=state.today?.key===outfitKey(o.items)&&new Date(state.today.time).toDateString()===new Date().toDateString();
    t.prepend(btn(chosen?'✓ Выбрано на сегодня':'Выбрать на сегодня',async()=>{
    if(chosen)return;
    if(await save(s=>{s.today={time:now(),key:outfitKey(o.items)};if(!s.looks.some(l=>outfitKey(l.items)===s.today.key))s.looks.unshift({items:o.items.map(x=>x.personal?{...x,image:undefined}:x)})})) flash('Образ дня сохранён')
   },'pcbtn dark'));host.append(t)}
   return
  }
  let o=found[pos],card=box('lookdeck'),hero=box('cover'),body=box('sheetbody'),list=box('pieces'),actions=box(),count=String(pos+1).padStart(2,'0')+' / '+String(found.length).padStart(2,'0');
  let photos=lookPhotos[occasion],bg=photos[pos%photos.length],fallback=o.items.find(x=>x.image)?.image||'./basics/0.webp';
  hero.style.backgroundImage='linear-gradient(112deg,#140f0bd9,#19120c77),url("'+bg+'"),url("'+fallback+'")';
  let prev=btn('‹',()=>move(-1)),next=btn('›',()=>move(1));
  prev.disabled=!pos;next.disabled=pos===found.length-1;prev.ariaLabel='Назад';next.ariaLabel='Далее';
  let controls=box();controls.append(e('span',count),...found.map((_,i)=>e('i',null,pos===i?'on':'')));
  if(!daily)controls.append(prev,next);
  hero.append(e('small',daily?'P:CLO   /   ОБРАЗ ДНЯ':'P:CLO   /   ПОДБОРКА'),e('h2',title),controls);
  let missing=o.items.filter(x=>!has(x)),cost=missing.reduce((n,x)=>n+x.price,0);
  let palette=[...new Set(o.items.map(x=>colors[x.color_family]).filter(Boolean))];
  const why=palette.length>1?'Палитра объединяет оттенки — '+palette.join(', ').toLowerCase()+'.':'Близкие оттенки создают спокойный силуэт.';
  const reason=why+(o.items.some(x=>x.category==='layer')&&o.items.some(x=>x.category==='top')?' Второй слой можно снять в помещении.':'')+(!o.items.some(x=>x.category==='shoe')?' Обувь подбери отдельно.':'');
  function buy(){const g=box('pcgrid');for(let p of missing)g.append(capsuleProduct(p));modal('Докупить на '+money(cost),g)}
  function details(){let grid=box('pcgrid');for(let p of o.items)grid.append(tile(p));modal('Почему сочетается',label(reason),grid,actionRow())}
  for(let p of o.items){
   let t=btn('',()=>{if(has(p))modal(p.title||p.name,tile(p));else modal('Из магазина',capsuleProduct(p))},'piece');
   t.append(photo(p),e('span',p.title||p.displayName||p.name),e('small',has(p)?'✓ Уже есть':money(p.price)));list.append(t)
  }
  function actionRow(){
   let a=box(),exists=state.looks.some(l=>outfitKey(l.items)===outfitKey(o.items));
   a.append(btn(exists?'Сохранено ✓':'Сохранить образ',async()=>{if(exists)return;dlg.close();await save(s=>s.looks.unshift({items:o.items.map(x=>x.personal?{...x,image:undefined}:x)}))},'pcbtn dark'));
   a.append(missing.length?btn('Что докупить',buy):btn('Надел сегодня',async()=>{dlg.close();await save(s=>s.history.unshift({time:now(),urls:o.items.map(p=>p.url)}));flash('Добавлено в историю')}));return a
  }
  function move(n){pos=Math.min(found.length-1,Math.max(0,pos+n));draw()}
  function rate(like){votes[pos]=like;pos++;draw()}
  body.append(e('small','ОБРАЗ  '+count),e('h3',cost?'Докупить на '+money(cost):'Всё есть в гардеробе'),list);
  if(daily){
   actions.append(btn('×  Не нравится',()=>rate(false)),btn('♡  Нравится',()=>rate(true),'pcbtn dark'));
   body.append(actions,label('Влево — пропустить, вправо — в понравившиеся. В конце выбери один образ на сегодня.'));
   if(pos)body.append(btn('Назад',()=>move(-1),'pclink'))
  }
  body.append(btn('Почему сочетается',details,'pclink'),actionRow());card.append(hero,body);host.append(card);
  card.tabIndex=0;
  let start,dx=0;
  card.onpointerdown=ev=>{if(!ev.isPrimary||ev.button!==0||ev.target.closest('button:not(.piece)'))return;start=ev.clientX;dx=0};
  card.onpointermove=ev=>{if(start==null||!ev.isPrimary)return;dx=ev.clientX-start;if(Math.abs(dx)>10){card.setPointerCapture(ev.pointerId);card.style.transform='translateX('+dx*.45+'px) rotate('+dx/70+'deg)'}};
  card.onpointercancel=()=>{start=null;card.style.transform=''};
  card.onpointerup=ev=>{if(start==null)return;card.onpointercancel();if(Math.abs(dx)>48)daily?rate(dx>0):move(dx<0?1:-1)};
  card.onkeydown=ev=>{if(['ArrowLeft','ArrowRight'].includes(ev.key)){const right=ev.key==='ArrowRight';daily?rate(right):move(right?1:-1);host.firstChild?.focus({preventScroll:true})}}
 }
 draw()
}

function closet(){
 const looks=currentPage==='looks';

 root.replaceChildren();const bar=box('pcpanel');root.append(bar);
 bar.append(e('div','PERSONAL   /   '+state.items.length+' ИЗ 300','eyebrow'),e('h2','Мой гардероб'));
 if(looks){
  bar.replaceChildren(e('h2','Образы'));
  if(state.today&&new Date(state.today.time).toDateString()===new Date().toDateString()){
   let chosen=state.looks.find(o=>outfitKey(o.items)===state.today.key);
   if(chosen)bar.append(btn('Мой выбор на сегодня',()=>modal('Сегодня',lookView({...chosen,items:chosen.items.map(p=>state.items.find(i=>i.url===p.url)||p)},true)),'pclink'))
  }
  if(!active()||!state.items.length){
   bar.append(label(grace()?'Сохранённые образы доступны для просмотра.':'Добавь свои вещи, чтобы листать образы дня. Для подбора с покупкой достаточно одной вещи.'),btn('В гардероб',()=>navigatePage('closet'),'pcbtn dark'),btn('Подбор из магазинов',()=>navigatePage('selection')))
  }
 }else if(!active()){
  bar.append(label(grace()?'Только просмотр. До удаления — '+date(state.until+14*day):'Собери образ со своей одеждой и узнай, сколько стоит докупить остальное.'),btn(state.registered?'Перейти в профиль':'Попробовать 7 дней',()=>state.registered?navigatePage('account'):gate(closet),'pcbtn dark'));
  if(!grace())return
 }else{
  const controls=box();bar.append(label('Добавь свои вещи или выбери похожие из 148 базовых. Всё сохраняется только в этом браузере.'),controls);
  controls.append(btn('+ Фото или вручную',()=>editor(),'pcbtn dark'),btn('Базовые вещи',templates),btn('Из магазина',browse));
 }
 const grid=box('pcgrid');root.append(grid);
 if(!looks){
 let filter=select({'':'Все вещи',top:'Верх',bottom:'Низ',layer:'Второй слой',outer:'Верхняя одежда',shoe:'Обувь'});
 if(state.items.length){bar.append(filter);filter.onchange=()=>{for(const t of grid.children)t.hidden=!!filter.value&&filter.value!==t.dataset.cat}}
 for(const p of state.items){
  let t=tile(p);t.dataset.cat=personalRow(p)?.category;
  if(active()){
   if(p.kind)t.append(btn('Изменить',()=>editor(p),'pclink'));
   t.append(btn('Удалить',()=>{if(confirm('Удалить вещь и связанные личные образы?')){found=[];save(s=>{s.items=s.items.filter(x=>x.url!==p.url);s.looks=s.looks.filter(l=>!l.items.some(x=>x.url===p.url));s.history=s.history.filter(l=>!l.urls.includes(p.url))})}},'pclink'))
  }
  grid.append(t)
 }
 return
 }
 grid.hidden=true;
 if(active()&&state.items.length){
  const options=box('pcpanel'),controls=box(),results=box('pcresults'),msg=label(''),cfg=state.settings;
  const source=select({mine:'Только мои',mix:'Мои вещи + магазины'},mode),season=select({any:'Любой сезон',summer:'Лето',mid:'Весна / осень',winter:'Зима'},cfg.season),shop=select(shops(),cfg.shop||'befree.ru'),budget=input('Бюджет','number'),temp=input('°C','number');budget.value=cfg.budget||20000;temp.value=cfg.temp??'';
  const sf=field('Магазин',shop),bf=field('Докупить до, ₽',budget);
  function switchMode(){mode=source.value;sf.hidden=bf.hidden=mode==='mine';session++;found=[];results.replaceChildren();msg.textContent='';actions.querySelectorAll('button').forEach(b=>b.disabled=false)}
  source.onchange=switchMode;sf.hidden=bf.hidden=mode==='mine';

  const occ=select({everyday:'На каждый день',office:'В офис',date:'На свидание'},cfg.occasion);
  const filters=e('details'),summary=e('summary'),actions=box(),pins=box('pins');
  function describe(){summary.textContent=[occ.selectedOptions[0].text,temp.value?temp.value+' °C':season.selectedOptions[0].text,mode==='mine'?'Только мои':'С покупкой'].join('  ·  ')}
  controls.append(field('Источник',source),sf,bf,field('Повод',occ),field('Сезон',season),field('Температура, °C',temp));
  controls.onchange=()=>{describe();found=[];results.replaceChildren();session++;actions.querySelectorAll('button').forEach(b=>b.disabled=false);msg.textContent='';if(temp.value)season.value='any'};
  season.onchange=()=>temp.value='';
  function drawPins(){
   pins.replaceChildren(btn(picks.length?'Выбрано вещей · '+picks.length:'Собрать вокруг вещи',()=>{
    let list=box('pcgrid');
    for(let p of state.items){
     let t=tile(p),b=btn('',()=>{if(picks.length===4&&!picks.includes(p.url)){b.textContent='Максимум 4';return}
      picks=picks.includes(p.url)?picks.filter(x=>x!==p.url):[...picks,p.url];paintPin();found=[];results.replaceChildren();drawPins()});
     function paintPin(){b.textContent=picks.includes(p.url)?'✓ Выбрано':'Выбрать';b.classList.toggle('dark',picks.includes(p.url))}
     paintPin();t.append(b);list.append(t)
    }
    modal('Выбери до 4 вещей',btn('Готово',()=>dlg.close(),'pcbtn dark'),list)
   },'pclink'));
   if(picks.length)pins.append(btn('Сбросить',()=>{picks=[];found=[];results.replaceChildren();drawPins()},'pclink'))
  }
  drawPins();describe();filters.append(summary,controls,pins);options.append(filters,actions,msg);
  bar.append(options);root.insertBefore(results,grid);
  function paint(){if(found[0]?.capsule)results.append(lookView(found[0]));else if(found.length)showDeck(results)}
  async function run(kind){
   if(!active())return check();
   const mix=mode==='mix',cap=mix?Number(budget.value):1;
   if(!(cap>0))return msg.textContent='Укажи бюджет больше нуля';
   const daily=kind==='day',caps=kind==='cap',c=temp.value;
   const period=c!==''?(+c<=5?'winter':+c>=23?'summer':'mid'):season.value;
   const settings={occasion:occ.value,shop:shop.value,budget:budget.value,temp:c,season:season.value};
   filters.open=false;results.replaceChildren();msg.textContent='Подбираем…';const ticket=++session;actions.querySelectorAll('button').forEach(b=>b.disabled=true);
   const mine=state.items.map(personalRow).filter(Boolean),rows=mix?(await catalog(shop.value)).filter(x=>!has(x)):[];
   if(ticket!==session||!active())return;
   const locks=picks.length?picks:mix?[mine[0]?.url]:[];
   try{
    let options=await new Promise((ok,no)=>{
     const w=new Worker('./personal-worker.js');
     const timer=setTimeout(()=>{w.terminate();no(Error('Время подбора истекло'))},45000);
     function stop(){clearTimeout(timer);w.terminate()}
     w.onerror=err=>{stop();no(err)};
     w.onmessage=ev=>{stop();ok(ev.data.map(o=>({...o,items:o.items.map(p=>p.personal?mine.find(x=>x.url===p.url):p)})))};
     w.postMessage({occasion:occ.value,mine:mine.map(({image,...p})=>p),rows,period,cap,locks,caps})
    });
    if(ticket!==session||!active())return;
    if(!options.length){filters.open=true;results.replaceChildren();found=[];msg.textContent='Нет сочетания. Нужны верх и низ. Проверь сезон, выбранные вещи и бюджет или добавь магазин.';return}
    if(daily){const recent=state.history.slice(0,3).flatMap(h=>h.urls);let score=o=>o.items.filter(x=>recent.includes(x.url)).length;options.sort((a,b)=>Number(b.complete)-Number(a.complete)||score(a)-score(b));options=options.map(o=>({...o,daily:true}))}
    pos=0;votes=[];found=options;await save(s=>s.settings=settings);root.scrollIntoView({block:'start'})
   }catch(ex){msg.textContent='Не удалось собрать. Проверь параметры.';console.warn(ex)}finally{actions.querySelectorAll('button').forEach(b=>b.disabled=false)}
  }
  actions.append(...[['day','Образ дня'],['looks','Варианты'],['cap','Капсула']].map(([key,title])=>btn(title,()=>run(key),key===(found[0]?.capsule?'cap':found.length&&!found[0].daily?'looks':'day')?'pcbtn dark':'pcbtn')));paint();
  if(!found.length&&autoRun){autoRun=false;run('day')}
 }
 if(state.looks.length){
  let section=e('details');section.append(e('summary','Сохранённые образы и капсулы · '+state.looks.length));
  for(let o of state.looks)section.append(lookView({...o,items:o.items.map(x=>state.items.find(i=>i.url===x.url)||x)},true));root.append(section)
 }
 if(state.history.length){let h=e('details');h.append(e('summary','История носки'));for(let r of state.history)h.append(label(date(r.time)+' · '+r.urls.map(u=>state.items.find(x=>x.url===u)).filter(Boolean).map(p=>p.title||p.name).join(', ')));root.append(h)}
}
function page(p){
 session++;root.hidden=!['looks','closet'].includes(p);$('nav-looks').classList.toggle('is-active',p==='looks');if(p==='looks'&&!found.length&&active()&&state.items.length){autoRun=true;if(!state.items.some(p=>personalRow(p)?.category==='bottom')||!state.items.some(p=>['top','layer'].includes(personalRow(p)?.category)))mode='mix'}$('nav-closet').classList.toggle('is-active',p==='closet');
 if(!root.hidden)closet();if(p==='account')profile()
}
$('browse').onclick=browse;
try{
 db=await new Promise((ok,no)=>{const r=indexedDB.open('pclo-personal-qa',1);r.onupgradeneeded=()=>r.result.createObjectStore('profile');r.onsuccess=()=>ok(r.result);r.onerror=no});
 state=await load()||initial();rev=state.rev||0;
 await check()
}catch{const warn=()=>flash('Personal требует доступ к хранилищу браузера');$('nav-closet').onclick=$('mixed').onclick=$('own').onclick=warn;warn();return}
window.PC={page,offer,total};
$('nav-closet').onclick=()=>navigatePage('closet');$('nav-looks').onclick=()=>navigatePage('looks');
for(const [id,m] of [['own','mine'],['mixed','mix']])$(id).onclick=()=>gate(()=>{mode=m;found=[];navigatePage('closet')});
broadcast.onmessage=async()=>{state=await load()||initial();rev=state.rev||0;found=[];dlg.close();await check()};
setInterval(()=>{if(expired()||last!==active()){last=active();check()}},5000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&(expired()||last!==active()))check()});
renderFavorites();
})();