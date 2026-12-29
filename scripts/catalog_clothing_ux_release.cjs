const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert/strict');
process.chdir(process.argv[2]||'.');
const read=f=>fs.readFileSync(f,'utf8'),write=(f,s)=>fs.writeFileSync(f,s),json=f=>JSON.parse(read(f)),save=(f,v)=>write(f,JSON.stringify(v));
function replace(s,a,b){assert(s.includes(a),'Missing anchor: '+a.slice(0,120));return s.replace(a,b)}
function change(f,fn){const s=read(f),n=fn(s);if(n!==s)write(f,n)}
const guard=String.raw`// Product nouns, not descriptions: "брюки с ремнём" remain trousers.
const PCLO_GARMENT_NOUN=/(?:^|[^\p{L}])(?:футболк|рубашк|поло(?![а-я])|лонгслив|водолаз|майк|брюк|штан|джинс|джоггер|чинос|шорт|пальто|пуховик|куртк|анорак|плащ|парк[аиу]|тренч|дублен|бомбер|ветровк|жилет|кардиган|джемпер|свитер|худи|толстовк|свитшот|кофт|пиджак|пуловер|олимпийк|костюм|лофер|кед|кроссов|ботин|туфл|дерби|челси|сандал|мокасин|сапог|топсайдер|shirt|t-shirt|tee|polo|turtleneck|trousers?|pants|jeans|shorts|joggers?|coat|jacket|parka|bomber|vest|cardigan|jumper|sweater|hoodie|sweatshirt|blazer|sneakers?|boots?|shoes?|loafers?|sandals?)\p{L}*/iu;
const PCLO_ACCESSORY_NOUN=/(?:^|[^\p{L}])(?:носк|носоч|гольфы|подследник|колгот|чулк|трус|боксер|бюстгальтер|лифчик|нижнее белье|термобелье|термоноск|плавк|купальник|сумк|барсетк|рюкзак|кошель|портмоне|клатч|кардхолдер|визитниц|чемодан|ремень|ремн[ияею]|пояс(?:-баска)?|шарф|платок|палантин|снуд|галстук|бабочк|шапк|кепк|бейc?сболк|бейсболк|панам|шляп|берет|перчатк|вареж|митен|рукавиц|наушник|солнцезащитн\p{L}*\s+очк|очки|оправ|цепочк|цепь|цепи|браслет|кольц|серьг|кулон|подвеск|ожерель|бус[ыа]|брош|запонк|украшени|бижутери|брелок|чехол|чехл|зонт|часы|парфюм|духи|косметик|свеч|полотенц|плед|подушк|сертификат|стельк|шнурк|щетк|губк|салфетк|socks?|hosiery|tights|stockings?|underwear|boxers?|briefs?|swimwear|bags?|backpacks?|wallets?|purses?|belts?|scarves|scarf|hats?|caps?|beanies?|gloves?|mittens?|ties?|sunglasses|eyewear|jewel(?:ry|lery)|necklaces?|bracelets?|earrings?|rings?|watches?|keychains?|umbrellas?|perfume|cosmetics|gift cards?|insoles?|shoelaces?)\p{L}*/iu;
function nonClothingProduct(p){
 if(!p||typeof p!=='object')return false;
 const norm=v=>String(v||'').replace(/ё/gi,'е').trim();
 const name=norm(p.name||p.title||p.displayName),a=PCLO_ACCESSORY_NOUN.exec(name),g=PCLO_GARMENT_NOUN.exec(name);
 if(a&&(!g||a.index<g.index))return true;
 const cat=norm(p.productCategory||p.categoryName||p.categoryPath||p.category);
 if(!g&&(/(?:^|[^\p{L}])(?:аксессуар\p{L}*|accessories|нижнее белье|белье|украшени\p{L}*|бижутери\p{L}*)(?:$|[^\p{L}])/iu.test(cat)||PCLO_ACCESSORY_NOUN.test(cat)))return true;
 return false;
}
function catalogSummary(p){const {type,color}=inspectProduct(p);return type?{category:type,color_family:color,colors:productColors(p,color)}:null;}
`;
change('engine.js',s=>{
 if(s.includes('function nonClothingProduct('))return s;
 s=replace(s,'function inspectProduct(p){',guard+'\nfunction inspectProduct(p){if(nonClothingProduct(p))return {reason:"Не одежда: аксессуары, бельё или сопутствующие товары"};');
 // The legacy heuristic rejected legitimate garments with accessory trim; the noun check replaces it.
 const from=s.indexOf('if(/(?:^|[^а-яa-z])(?:сумк',s.indexOf('function inspectProduct(p)'));
 const to=s.indexOf("let slug='', sections='';",from);assert(from>=0&&to>from);s=s.slice(0,from)+s.slice(to);
 return s.replace('module.exports={STYLIST_ENGINE_VERSION','module.exports={nonClothingProduct,catalogSummary,STYLIST_ENGINE_VERSION');
});
change('index.html',s=>{
 s=s.replace("v.publicationApproved===true&&(!v.previewOnly||new URLSearchParams(location.search).get('preview')==='snowqueen'&&host==='snowqueen.ru')","v.publicationApproved===true");
 s=s.replace(/^  const candidateHost=.*?return null;\n/m,'');
 s=replace(s,'let draftLegacyStores=new Map(),brandPickerContext=null,expandedManufacturerHosts=new Set();','let draftLegacyStores=new Map(),brandPickerContext=null,manufacturerView=null,brandSearchMemory="";');
 s=replace(s," const list=$('brand-list'),previousScroll=list.scrollTop,search=$('brand-search').value.trim().toLocaleLowerCase('ru');list.replaceChildren();"," if(manufacturerView){drawManufacturerList();return}\n const list=$('brand-list'),previousScroll=list.scrollTop,search=$('brand-search').value.trim().toLocaleLowerCase('ru');list.replaceChildren();");
 const from=s.indexOf("  row.onclick=()=>{toggle(host);"),to=s.indexOf("\n }\n if(!list.children.length)",from);assert(from>=0&&to>from);
 s=s.slice(0,from)+`  row.onclick=()=>{toggle(host);[...list.querySelectorAll('button')].find(n=>n.dataset.host===host)?.focus({preventScroll:true})};
  const tile=e('div',null,'brand-store-tile');tile.append(row);
  if(PCLOMultiBrand.stores[host]){
   tile.classList.add('brand-store-multi');
   const config=e('button',selected?selectedManufacturerSummary(host,draftManufacturerFilters):'Мультибрендовый магазин','brand-manufacturer-link');
   config.type='button';config.disabled=!selected&&total>=3;config.setAttribute('aria-label','Выбрать бренды в '+name);
   config.append(e('span','›','brand-manufacturer-chevron'));
   config.onclick=()=>{if(!selected){draftBrandHosts.add(host)}openManufacturerView(host)};
   tile.append(config);
  }
  list.append(tile);`+s.slice(to);
 s=replace(s,"// Native dialog when supported;",`function manufacturerViewHeader(){
 const host=manufacturerView,name=brandNames.get(host)||host,active=draftManufacturerFilters[host]||[],brands=PCLOMultiBrand.stores[host].brands;
 $('brands-title').textContent=name;
 document.querySelector('#brands-dialog .brand-dialog-hint').textContent='Выбери бренды этого магазина';
 $('brand-draft-chips').hidden=true;
 $('brands-limit').textContent=active.length?'Выбрано '+active.length+' из '+Object.keys(brands).length:'Все бренды · '+Object.keys(brands).length;
 $('brand-limit-progress').hidden=true;
 $('brands-apply').textContent='Готово';
}
function drawManufacturerList(){
 const host=manufacturerView,brands=PCLOMultiBrand.stores[host].brands,list=$('brand-list'),y=list.scrollTop,query=$('brand-search').value.trim().toLocaleLowerCase('ru');
 manufacturerViewHeader();list.replaceChildren();list.classList.add('manufacturer-view');
 const active=draftManufacturerFilters[host]||[],all=e('button',null,'manufacturer-all');
 all.type='button';all.setAttribute('aria-pressed',String(!active.length));
 const allCopy=e('div');allCopy.append(e('strong','Все бренды'),e('small','Использовать весь ассортимент'));
 all.append(allCopy,e('span',!active.length?'✓':'Выбрать','manufacturer-all-check'));
 all.onclick=()=>{delete draftManufacturerFilters[host];drawManufacturerList()};list.append(all);
 const label=e('div',null,'manufacturer-list-heading');label.append(e('strong','Бренды магазина'),e('span',Object.keys(brands).length.toLocaleString('ru-RU')));list.append(label);
 const rows=e('div',null,'manufacturer-rows');
 for(const [brand,n] of Object.entries(brands).sort((a,b)=>a[0].localeCompare(b[0],'ru'))){
  if(query&&!brand.toLocaleLowerCase('ru').includes(query))continue;
  const row=e('label',null,'manufacturer-row'),check=e('input');check.type='checkbox';check.checked=active.includes(brand);
  check.onchange=()=>{const set=new Set(draftManufacturerFilters[host]||[]);check.checked?set.add(brand):set.delete(brand);draftManufacturerFilters=PCLOMultiBrand.clean({...draftManufacturerFilters,[host]:[...set]});drawManufacturerList();[...list.querySelectorAll('.manufacturer-row')].find(r=>r.dataset.brand===brand)?.querySelector('input')?.focus({preventScroll:true})};
  row.dataset.brand=brand;row.append(check,e('span',brand),e('small',Number(n).toLocaleString('ru-RU')));rows.append(row);
 }
 if(!rows.children.length)rows.append(e('p','Бренды не найдены','brand-empty'));
 list.append(rows);list.scrollTop=y;
}
function openManufacturerView(host){
 brandSearchMemory=$('brand-search').value;manufacturerView=host;$('brand-search').value='';$('brand-search').placeholder='Найти бренд';$('brand-search').setAttribute('aria-label','Поиск бренда магазина');$('brands-close').setAttribute('aria-label','Назад к магазинам');$('brands-close').classList.add('manufacturer-back');$('brand-list').scrollTop=0;drawManufacturerList();$('brand-list').scrollTop=0;
}
function leaveManufacturerView(){
 manufacturerView=null;$('brand-list').classList.remove('manufacturer-view');$('brands-title').textContent='Выбери магазины';document.querySelector('#brands-dialog .brand-dialog-hint').textContent='До 3 магазинов для одного подбора';$('brand-search').value=brandSearchMemory;$('brand-search').placeholder='Найти магазин';$('brand-search').setAttribute('aria-label','Поиск магазина');$('brands-close').setAttribute('aria-label','Закрыть');$('brands-close').classList.remove('manufacturer-back');$('brand-limit-progress').hidden=false;$('brands-apply').textContent='Готово';drawBrandList();
}
// Native dialog when supported;`);
 s=replace(s,'brandPickerContext=context;expandedManufacturerHosts=new Set();','brandPickerContext=context;manufacturerView=null;');
 s=replace(s," $('brand-search').value='';drawBrandList();$('brand-list').scrollTop=0;"," brandSearchMemory='';leaveManufacturerView();$('brand-list').scrollTop=0;");
 s=replace(s,"$('brands-close').onclick=()=>closeSheet(dialog);","$('brands-close').onclick=()=>manufacturerView?leaveManufacturerView():closeSheet(dialog);");
 s=replace(s,"$('brands-apply').onclick=()=>{if(new Set","$('brands-apply').onclick=()=>{if(manufacturerView){leaveManufacturerView();return}if(new Set");
 s=replace(s,"const categories=new Set(rows.map(p=>classify(p)?.category));","const categories=new Set();for(const p of rows){categories.add(inspectProduct(p).type);if(categories.has('bottom')&&(categories.has('top')||categories.has('layer')))break;}");
 s=s.replace('item.price>0&&classify(item);','item.price>0&&inspectProduct(item).type;');
 s=s.replace('&&classify(p))unique.add(p.url)','&&inspectProduct(p).type)unique.add(p.url)');
 s=replace(s,"      const products=snapshot.products.filter(item=>{","      const products=[];for(let i=0;i<snapshot.products.length;i+=200){products.push(...snapshot.products.slice(i,i+200).filter(item=>{");
 s=replace(s,"      });\n      if(!hasOutfitBase(products))","      }));if(i+200<snapshot.products.length)await new Promise(r=>setTimeout(r,0));}\n      if(!hasOutfitBase(products))");
 const css=`
/* Consistent cards and separate manufacturer step */
#brands-dialog .brand-list{align-content:start;align-items:start;gap:10px;padding-bottom:12px}
#brands-dialog .brand-store-tile{min-width:0;display:flex;flex-direction:column;border:1px solid #e0e1e9;border-radius:15px;background:#fff;overflow:hidden}
#brands-dialog .brand-store-tile:has(.selected){border-color:#303b80;background:#eff0fa}
#brands-dialog .brand-store-tile .brand-option{width:100%;min-height:76px;border:0;border-radius:0;box-shadow:none;background:transparent;text-align:left}
#brands-dialog .brand-store-tile .brand-option-copy{min-width:0}
#brands-dialog .brand-manufacturer-link{display:flex;justify-content:space-between;align-items:center;text-align:left;gap:6px;min-height:44px;width:100%;padding:8px 11px;background:rgba(48,59,128,.05);border:0;border-top:1px solid #e0e1e9;border-radius:0;color:#303b80;font-size:12px;line-height:1.3}
#brands-dialog .brand-manufacturer-chevron{font-size:23px;line-height:1;flex:none}
#brands-dialog .manufacturer-view{display:flex;flex-direction:column;gap:12px}
#brands-dialog .manufacturer-all{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px 15px;border:1px solid #dadce8;border-radius:14px;background:#fff;text-align:left;color:#303b80;min-height:66px}
#brands-dialog .manufacturer-all[aria-pressed=true]{border-color:#303b80;background:#eff0fa}
#brands-dialog .manufacturer-all div{display:grid;gap:4px}#brands-dialog .manufacturer-all small{color:#696b76;font-weight:400}
#brands-dialog .manufacturer-all-check{font-weight:600;white-space:nowrap}
#brands-dialog .manufacturer-list-heading{display:flex;justify-content:space-between;align-items:center;padding:3px 4px;color:#303b80;font-size:14px}
#brands-dialog .manufacturer-list-heading span{color:#747580;font-size:12px}
#brands-dialog .manufacturer-rows{display:block;border:1px solid #e4e4eb;border-radius:14px;background:#fff;overflow:hidden}
#brands-dialog .manufacturer-row{display:flex;align-items:center;gap:12px;min-height:49px;padding:10px 14px;border-bottom:1px solid #eeeff3;color:#303b80;cursor:pointer}
#brands-dialog .manufacturer-row:last-child{border-bottom:0}
#brands-dialog .manufacturer-row input{width:22px;height:22px;min-width:22px;margin:0;padding:0;appearance:auto;accent-color:#303b80}
#brands-dialog .manufacturer-row span{flex:1;min-width:0;overflow-wrap:anywhere}
#brands-dialog .manufacturer-row small{color:#757681;font-variant-numeric:tabular-nums}
#brands-dialog .manufacturer-back svg{display:none}#brands-dialog .manufacturer-back:before{content:'←';font-size:24px;line-height:1}
#brands-dialog [hidden]{display:none!important}
`;
 s=replace(s,'</style>',css+'</style>');
 // Move expensive compatibility ranking/minimum/generation to the worker.
 const worker=`function catalogCompute(task,payload,fallback){
  if(typeof Worker!=='function')return Promise.resolve().then(fallback);
  return new Promise((resolve,reject)=>{
   let w;try{w=new Worker('./catalog-worker.js?v=clothing1')}catch{Promise.resolve().then(fallback).then(resolve,reject);return}
   const timer=setTimeout(()=>{w.terminate();reject(Error('Подбор занимает слишком много времени. Попробуй ещё раз.'))},60000);
   const finish=()=>{clearTimeout(timer);w.terminate()};
   w.onmessage=({data})=>{finish();data.error?reject(Error(data.error)):resolve(data.result)};
   w.onerror=()=>{finish();Promise.resolve().then(fallback).then(resolve,reject)};
   try{w.postMessage({task,...payload,fitProfile:window.PC?.fit?.()})}catch(err){finish();reject(err)}
  })
 }
 function workerMinimum(rows,season,preferences){return catalogCompute('minimum',{rows,season,preferences},()=>minimumOutfitPrice(rows,season,preferences))}
 function workerGenerate(rows,args){return catalogCompute('generate',{rows,args},()=>generate(rows,...args))}
 `;
 s=replace(s,'function showMinimumPrice(rows,partial=false){\n const n=minimumOutfitPrice(rows,$(\'season\').value,prefsSnapshot());',worker+"async function showMinimumPrice(rows,partial=false,expectedSerial=null){\n const n=await workerMinimum(rows,$('season').value,prefsSnapshot());if(expectedSerial!==null&&expectedSerial!==minPriceSerial)return;");
 s=replace(s,'if(rows.length)showMinimumPrice(rows,snapshots.some(d=>!d||d.partial));','if(rows.length)await showMinimumPrice(rows,snapshots.some(d=>!d||d.partial),serial);');
 s=replace(s,'const ranks=AutoBrands.rank(snapshots,{...filters,taste:tasteSnapshot()});',"const options={...filters,taste:tasteSnapshot()};const candidates=snapshots.map(({host,products})=>({host,products}));const ranks=await catalogCompute('rank',{snapshots:candidates,options},()=>AutoBrands.rank(candidates,options));");
 s=replace(s,"result=generate(rows,'auto',filters.budget,filters.season,[],[],filters.minBudget,filters.preferences,tasteSnapshot());","result=await workerGenerate(rows,['auto',filters.budget,filters.season,[],[],filters.minBudget,filters.preferences,tasteSnapshot()]);");
 s=replace(s,'function showLooks(filters){','async function showLooks(filters){');
 s=replace(s,'let fresh=generate(activeCatalog,filters.style,filters.budget,filters.season,prior,[],filters.minBudget,filters.preferences,tasteSnapshot());if(!fresh.length&&prior.length)fresh=generate(activeCatalog,filters.style,filters.budget,filters.season,[],[],filters.minBudget,filters.preferences,tasteSnapshot());',"let fresh=await workerGenerate(activeCatalog,[filters.style,filters.budget,filters.season,prior,[],filters.minBudget,filters.preferences,tasteSnapshot()]);if(!fresh.length&&prior.length)fresh=await workerGenerate(activeCatalog,[filters.style,filters.budget,filters.season,[],[],filters.minBudget,filters.preferences,tasteSnapshot()]);");
 s=replace(s,'showMinimumPrice(products);filters=currentFilters();','await showMinimumPrice(products);filters=currentFilters();');
 s=replace(s,'else showLooks(filters);','else await showLooks(filters);');
 return s.replace(/(\.\/(?:engine|personal|gdeslon-stores|auto-brands)\.js)\?v=[^"']+/g,'$1?v=clothing-ux-1').replace(/capsule-worker\.js\?v=[^']+/g,'capsule-worker.js?v=clothing-ux-1');
});
change('personal.js',s=>{
 s=replace(s,"  const rows=data.products.filter(p=>{try{","  const rows=[];for(let i=0;i<data.products.length;i+=200){rows.push(...data.products.slice(i,i+200).filter(p=>{try{");
 s=replace(s,"p.price>0&&classify(p)}catch{return false}});","p.price>0&&inspectProduct(p).type}catch{return false}}));if(i+200<data.products.length)await new Promise(r=>setTimeout(r,0));}");
 s=replace(s,"  const result=data.map(p=>{const row={...p,...classify(p)};return {p:row,key:clean([row.name,row.title,row.displayName,productArticle(row),shopLabel(row),PCLOMultiBrand.manufacturer(row)].filter(Boolean).join(' '))}});\n  if(result.length)indexed.set(host,result);return result",`  const job=(async()=>{const result=[];for(let i=0;i<data.length;i+=150){for(const p of data.slice(i,i+150)){const summary=catalogSummary(p);if(!summary)continue;const row={...p,...summary};result.push({p:row,key:clean([row.name,row.title,row.displayName,productArticle(row),shopLabel(row),PCLOMultiBrand.manufacturer(row)].filter(Boolean).join(' '))})}if(i+150<data.length)await new Promise(r=>setTimeout(r,0))}return result})();
  indexed.set(host,job);try{const result=await job;if(!result.length)indexed.delete(host);return result}catch(err){indexed.delete(host);throw err}`);
 // Cache pending index before network completes, not after.
 s=replace(s,"  const data=await catalog(host);\n  const job=(async()=>{const result=[];","  const job=(async()=>{const data=await catalog(host),result=[];");
 s=replace(s,"   const data=await Promise.all(hosts.map(indexHost));","   const data=new Array(hosts.length);let cursor=0;async function lane(){while(cursor<hosts.length){if(ticket!==seq||!list.isConnected)return;const j=cursor++;data[j]=await indexHost(hosts[j])}}await Promise.all(Array.from({length:Math.min(4,hosts.length)},lane));");
 s=replace(s,"if(now)void run();else {timer=setTimeout(run,120)}","timer=setTimeout(run,now?0:150)");
 return s.replace(/personal-worker\.js\?v=[^']+/g,'personal-worker.js?v=clothing-ux-1');
});
change('auto-brands.js',s=>{
 s=replace(s,"return {host:s.host,rows,groups}","const affinity=Object.fromEntries(categories.map(c=>[c,groups[c].map(p=>({p,w:E.preferenceWeight(p,prefs)})).sort((a,b)=>b.w-a.w).slice(0,6)]));return {host:s.host,rows,groups,affinity}");
 s=replace(s,"const g=Object.fromEntries(categories.map(c=>[c,stores.flatMap(s=>s.groups[c]).sort((a,b)=>a.price-b.price)]));","const size=Object.fromEntries(categories.map(c=>[c,stores.reduce((n,s)=>n+s.groups[c].length,0)]));const g=Object.fromEntries(categories.map(c=>[c,stores.flatMap(s=>s.groups[c].slice(0,Math.max(1,target[c]))).sort((a,b)=>a.price-b.price)]));");
 s=replace(s,"coverage+=Math.min(1,rows.length/q);shortage+=Math.max(0,q-rows.length);","coverage+=Math.min(1,size[c]/q);shortage+=Math.max(0,q-size[c]);");
 s=replace(s,"const a=rows.slice().sort((a,b)=>E.preferenceWeight(b,prefs)-E.preferenceWeight(a,prefs)).slice(0,6);affinity+=a.length?a.reduce((n,p)=>n+E.preferenceWeight(p,prefs)+E.tasteAdjustment(p,taste,prefs),0)/a.length:0","const a=stores.flatMap(s=>s.affinity[c]).sort((a,b)=>b.w-a.w).slice(0,6);affinity+=a.length?a.reduce((n,x)=>n+x.w+E.tasteAdjustment(x.p,taste,prefs),0)/a.length:0");
 s=replace(s,"Math.min(60,g[c].length)","Math.min(60,size[c])");
 s=replace(s,"groups:g})","stores})");
 s=replace(s,"categories.flatMap(k=>c.groups[k])","categories.flatMap(k=>c.stores.flatMap(s=>s.groups[k]).sort((a,b)=>a.price-b.price))");return s;
});
write('catalog-worker.js',`importScripts('./engine.js?v=clothing-ux-1','./auto-brands.js?v=clothing-ux-1');
self.onmessage=({data})=>{try{setStylistProfile(data.fitProfile);const result=data.task==='minimum'?minimumOutfitPrice(data.rows,data.season,data.preferences):data.task==='rank'?AutoBrands.rank(data.snapshots,data.options):data.task==='generate'?generate(data.rows,...data.args):null;self.postMessage({result})}catch(err){self.postMessage({error:String(err?.message||err)})}};`);
for(const f of ['personal-worker.js','capsule-worker.js'])if(fs.existsSync(f))change(f,s=>s.replace(/engine\.js\?v=stylist24-neck1/g,'engine.js?v=clothing-ux-1'));
change('scripts/build_pages.py',s=>s.includes("'catalog-worker.js'")?s:replace(s,"'auto-brands.js',","'auto-brands.js', 'catalog-worker.js',"));
const E=require(path.resolve('engine.js'));
for(const name of ['Хлопковые носки укороченные в полоску Loft','Полосатые носки в рубчик','Кожаная сумка с фото куртки','Серебряная цепочка','Мужской кожаный ремень','Набор трусов','Мужские перчатки','Солнцезащитные очки','Носки для кроссовок','Cotton socks'])assert(E.nonClothingProduct({name}),name);
for(const name of ['Хлопковые брюки с ремнём','Рубашка с цепочкой','Куртка с поясом','Белая футболка','Кроссовки','Кардиган','Джинсы'])assert(!E.nonClothingProduct({name}),name);
const files=fs.readdirSync('catalogs').filter(f=>f.endsWith('.json')),docs=new Map(),removed=new Map();
for(const f of files){const d=json('catalogs/'+f);if(!d||Array.isArray(d))continue;docs.set(f,d);if(!Array.isArray(d.products))continue;const bad=d.products.filter(E.nonClothingProduct);if(!bad.length)continue;removed.set(f,bad.map(p=>p.name));d.products=d.products.filter(p=>!E.nonClothingProduct(p));if(typeof d.count==='number')d.count=d.products.length;save('catalogs/'+f,d)}
const counts=json('catalog-counts.json'),registries={};
for(const [f,prefix] of [['gdeslon-stores.js','window.PCLO_GDESLON_STORES = '],['multibrand-config.js','window.PCLO_MULTIBRAND_CONFIG = ']])if(fs.existsSync(f)){const content=read(f),m=content.match(/=\s*(\{[\s\S]*\})\s*;?\s*$/);if(m)registries[f]={prefix:content.slice(0,m.index+1)+' ',data:JSON.parse(m[1])}}
for(const [f,d] of docs){
 if(f.includes('.part-'))continue;
 let rows=d.products;if(Array.isArray(d.parts)){rows=d.parts.flatMap(p=>{assert(docs.has(p),p);return docs.get(p).products});d.count=rows.length;if(d.brands){d.brands={};for(const p of rows){const b=p.manufacturer||p.brand;if(b)d.brands[b]=(d.brands[b]||0)+1}}if(d.parts.some(p=>removed.has(p)))save('catalogs/'+f,d)}
 if(!Array.isArray(rows))continue;
 if(removed.has(f)||d.parts?.some(p=>removed.has(p))){if(Object.hasOwn(counts.counts,d.host))counts.counts[d.host]=rows.filter(p=>E.inspectProduct(p).type&&p.available!==false&&p.currency==='RUB'&&p.price>0&&['confirmed','store-confirmed'].includes(p.audienceStatus)).length;
  for(const reg of Object.values(registries)){const item=reg.data[d.host];if(!item)continue;if(typeof item.count==='number')item.count=rows.length;if(item.brands&&Object.keys(item.brands).length){item.brands={};for(const p of rows){const b=p.manufacturer||p.brand;if(b)item.brands[b]=(item.brands[b]||0)+1}}}
 }
}
const snow=registries['gdeslon-stores.js'].data['snowqueen.ru'];assert(snow?.publicationApproved===true);snow.name='СНЕЖНАЯ КОРОЛЕВА';snow.showInMain=true;
for(const [f,reg] of Object.entries(registries))write(f,reg.prefix+JSON.stringify(reg.data)+';\n');
save('catalog-counts.json',counts);
for(const [f,names] of removed)console.log(f+': removed '+names.length+'; examples: '+names.slice(0,5).join(' | '));
console.log('TOTAL REMOVED', [...removed.values()].reduce((n,a)=>n+a.length,0),'SNOW',snow.count);
for(const m of read('index.html').matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi))if(!/\bsrc\s*=|\btype\s*=\s*["'](?:application\/json|application\/ld\+json)["']/i.test(m[1]))new vm.Script(m[2]);
for(const f of ['personal.js','engine.js','auto-brands.js','catalog-worker.js','multibrand.js'])new vm.Script(read(f));
