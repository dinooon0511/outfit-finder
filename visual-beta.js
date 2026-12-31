/* Explicit opt-in; local browser/account preference, not an authorization boundary. */
(function(g){
 'use strict';
 const KEY='pclo.visualBeta.v9', INVITE='pclo.visualBeta.invite';
 let invited=false,selected=null,last=null;
 try{
  selected=JSON.parse(localStorage.getItem(KEY)||'null');
  invited=sessionStorage.getItem(INVITE)==='1';
  const u=new URL(location.href),mode=u.searchParams.get('visual');
  if(mode==='v9'){invited=true;sessionStorage.setItem(INVITE,'1')}
  else if(mode==='stable'){selected=null;invited=false;localStorage.removeItem(KEY);sessionStorage.removeItem(INVITE)}
  if(mode==='v9'||mode==='stable'){u.searchParams.delete('visual');history.replaceState(history.state,'',u.pathname+u.search+u.hash)}
 }catch{}
 function owner(){return g.PC?.visualBetaOwner?.()||''}
 function choose(id,mode){if(!id)return;selected={owner:id,mode};last=null;invited=false;try{localStorage.setItem(KEY,JSON.stringify(selected));sessionStorage.removeItem(INVITE)}catch{}updateBanner()}
 function enabled(){const id=owner();return !!id&&selected?.owner===id&&selected.mode==='v9'}
 function visible(id){return invited||!!id&&selected?.owner===id}
 function message(){if(!last)return 'V9 · бета. Визуальные данные 28 магазинов. Начни новую подборку для проверки.';
  if(last.reason)return 'V9 · использован стабильный алгоритм: визуальные данные недоступны.';
  return 'V9 · визуальные оценки: '+last.matched+' из '+last.total+' карточек (включая обувь) · '+(last.strategy==='v9.1'?'стилистический отбор V9.1, изменений '+last.changed:last.changed?'изменений: '+last.changed:'сохранён исходный результат')+'.';
 }
 function updateBanner(){
  const old=document.getElementById('pclo-visual-beta-banner');
  if(!enabled()){old?.remove();return}
  const node=old||document.createElement('div');node.id='pclo-visual-beta-banner';node.setAttribute('role','status');node.className='small';node.style.cssText='padding:8px 12px;margin:6px 0;border:1px solid #ccd4de;border-radius:8px;background:#eef2f6;color:#283544;font-size:12px;';
  node.textContent=message();if(!old)document.querySelector('main > header')?.after(node);
 }
 function control(id){
  if(!visible(id))return null;
  const box=document.createElement('section');box.className='personal-card';box.style.padding='14px';box.style.display='grid';box.style.gap='10px';
  const title=document.createElement('h2');title.textContent='Версия алгоритма · бета';title.style.fontSize='16px';
  const desc=document.createElement('p');desc.className='small';desc.textContent=id?'V9 использует визуальные рейтинги одежды 28 магазинов. Подбор из личного гардероба и замены остаются на стабильной версии.':'Войди в аккаунт, чтобы включить V9 на этом устройстве.';
  box.append(title,desc);
  if(id){
   const select=document.createElement('select');select.setAttribute('aria-label','Версия алгоритма подбора');
   for(const [v,t] of [['stable','Стабильный алгоритм'],['v9','V9 — визуальная бета']]){const opt=document.createElement('option');opt.value=v;opt.textContent=t;select.append(opt)}
   select.value=selected?.owner===id?selected.mode:'stable';select.onchange=()=>{choose(id,select.value);info.textContent=select.value==='v9'?message():'Стабильный алгоритм включён. Начни новую подборку.'};
   const info=document.createElement('p');info.className='small';info.textContent=enabled()?message():'Для теста выбери V9. Настройка действует только в этом браузере.';
   box.append(select,info);
  }
  updateBanner();return box;
 }
 g.PCLOVisualBeta={enabled,control,note(value){if(enabled()){last=value;updateBanner()}},updateBanner};
})(window);
