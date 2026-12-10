
(()=>{'use strict';
const el=id=>document.getElementById(id);
const ids=['account-form','account-email','account-password','account-submit','account-switch','account-forgot','account-member','account-logout','account-status','account-title','account-copy','account-email-field','account-password-field','account-links','account-user-email','nav-account'];
if(ids.some(id=>!el(id)))return;
let client=null,user=null,mode='login',pending=false,recovery=false,ready=false,scopeVersion=0,scopeTarget=undefined,scopeJob=Promise.resolve();
function activateScope(){const target=(!recovery&&user?.id)||null;if(scopeTarget===target)return scopeJob;scopeTarget=target;const token=++scopeVersion;document.documentElement.classList.add('finder-auth-loading');finderStore.lock();scopeJob=(async()=>{while(busy&&token===scopeVersion)await new Promise(r=>setTimeout(r,80));if(token!==scopeVersion)return;try{finderStore.activate(client,target)}catch(err){feedback('Не удалось загрузить локальную копию данных.',true)}finally{if(token===scopeVersion)document.documentElement.classList.remove('finder-auth-loading')}})();return scopeJob}
const redirect=()=>location.origin+location.pathname;
const hash=new URLSearchParams(location.hash.slice(1));
const recoveryLink=hash.get('type')==='recovery';
const feedback=(msg='',error=false)=>{el('account-status').textContent=msg;el('account-status').dataset.error=String(error)};
const errors={invalid_credentials:'Неверная почта или пароль.',email_not_confirmed:'Подтверди электронную почту и попробуй снова.',over_email_send_rate_limit:'Слишком много писем. Попробуй позже.',weak_password:'Выбери более надёжный пароль.',email_address_not_authorized:'Пока отправка писем доступна только тестовым адресам.',otp_expired:'Ссылка истекла. Запроси новую.',same_password:'Новый пароль должен отличаться от старого.'};
function fail(err){feedback(errors[err?.code]||'Не удалось выполнить действие. Проверь подключение, данные и настройки почты Supabase.',true)}
function paint(){
 const member=!!user&&!recovery,reset=mode==='reset',update=mode==='update';
 const titles={login:'Войти',signup:'Создать аккаунт',reset:'Восстановить пароль',update:'Новый пароль'};
 el('account-title').textContent=member?'Твой аккаунт':titles[mode];
 el('account-copy').textContent=member?'Аккаунт Outfit Finder':reset?'Отправим ссылку для восстановления доступа.':update?'Придумай новый пароль.':mode==='signup'?'Создай аккаунт с электронной почтой.':'Введи почту и пароль.';
 el('account-form').hidden=member;el('account-links').hidden=member||update;el('account-member').hidden=!member;
 el('account-email-field').hidden=update;el('account-email').required=!update;
 el('account-password-field').hidden=reset;el('account-password').required=!reset;
 el('account-password').minLength=mode==='login'?6:8;
 el('account-password').autocomplete=mode==='login'?'current-password':'new-password';
 el('account-submit').textContent=pending?'Выполняем…':reset?'Отправить ссылку':update?'Сохранить пароль':titles[mode];
 el('account-submit').disabled=!ready||pending;el('account-logout').disabled=pending||!ready;
 el('account-switch').textContent=mode==='login'?'Создать аккаунт':'Вернуться ко входу';
 el('account-switch').disabled=pending;el('account-forgot').hidden=reset;el('account-forgot').disabled=pending;
 el('account-user-email').textContent=member?user.email||'Аккаунт активен':'';
}
function setMode(m){mode=m;el('account-password').value='';feedback();paint()}
el('nav-account').onclick=()=>navigatePage('account');
el('account-switch').onclick=()=>setMode(mode==='login'?'signup':'login');
el('account-forgot').onclick=()=>setMode('reset');
async function run(action){if(pending||!ready)return;pending=true;feedback();paint();try{await action()}catch(err){fail(err)}finally{pending=false;el('account-password').value='';paint()}}
el('account-form').addEventListener('submit',ev=>{ev.preventDefault();run(async()=>{
 const email=el('account-email').value.trim(),password=el('account-password').value;
 if(mode==='login'){const {data,error}=await client.auth.signInWithPassword({email,password});if(error)throw error;user=data.user;await activateScope();feedback('Вход выполнен.');}
 else if(mode==='signup'){const {data,error}=await client.auth.signUp({email,password,options:{emailRedirectTo:redirect()}});if(error)throw error;user=data.session?.user||null;await activateScope();if(!user){setMode('login');feedback('Если регистрация доступна, на почту придёт ссылка для подтверждения.');}}
 else if(mode==='reset'){const {error}=await client.auth.resetPasswordForEmail(email,{redirectTo:redirect()});if(error)throw error;setMode('login');feedback('Если аккаунт существует, на почту придёт ссылка для восстановления.');}
 else if(mode==='update'){if(!recovery||!user)throw Error('Missing recovery session');const {error}=await client.auth.updateUser({password});if(error)throw error;recovery=false;await activateScope();setMode('login');feedback('Пароль обновлён.');}
})});
el('account-logout').onclick=()=>run(async()=>{await finderStore.sync();const {error}=await client.auth.signOut({scope:'local'});if(error)throw error;user=null;recovery=false;await activateScope();setMode('login');feedback('Ты вышел из аккаунта. Данные аккаунта отделены от гостевых.');});
paint();
async function init(){
 try{
 const sdk=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.95.3/+esm');
 client=sdk.createClient('https://sbogxoyqqohvyjmihobi.supabase.co','sb_publishable_ZFVan3zpss623C6xSioRxQ_S3z42XzA',{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'implicit',storageKey:'finder-auth-v1'}});
 client.auth.onAuthStateChange((event,session)=>{user=session?.user||null;if(event==='PASSWORD_RECOVERY'){recovery=true;mode='update';navigatePage('account');feedback('Установи новый пароль.')}if(event==='SIGNED_OUT'){recovery=false;mode='login'}if(ready)void activateScope();paint()});
 const {data,error}=await client.auth.getSession();if(error)throw error;user=data.session?.user||null;ready=true;
 if(recoveryLink&&user){recovery=true;mode='update';navigatePage('account')}
 else if(hash.has('access_token')||hash.has('error')){navigatePage('account');if(hash.has('error'))feedback('Ссылка недействительна или истекла. Запроси новую.',true)}
 if(hash.has('access_token')||hash.has('error'))history.replaceState(null,'',location.pathname+location.search);
 await activateScope();
 }catch(err){user=null;recovery=false;await activateScope();feedback('Авторизация недоступна. Обнови страницу и проверь подключение.',true)}finally{document.documentElement.classList.remove('finder-auth-loading');paint()}
}
init();
})();
