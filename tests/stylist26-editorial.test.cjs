const test=require('node:test'),a=require('node:assert/strict');
const E=require('../engine.js'),C=require('../capsule-engine.js');
const prefs=E.normalizePreferences({includeShoes:false});let i=0;
function raw(name,category,color='черный',description='',extra={}){return {name,category,color,description,price:1000,available:true,currency:'RUB',url:'https://test.shop/product/'+(++i),...extra}}
function item(...args){const p=E.classify(raw(...args));a.ok(p,args[0]);return p}
const ev=(items,s='mid',p=prefs)=>E.evaluate(items,'auto',s,100000,p);
const tee=item('Белая футболка','top','белый','Однотонная футболка прямого кроя.');
const knit=item('Джемпер коричневый','layer','коричневый','Джемпер с круглым вырезом.');
const cardigan=item('Кардиган черный','layer','черный','Однотонный свободного кроя.');
const brown=item('Джинсы широкие','bottom','коричневый','Широкие брючины.');
const wide=item('Джинсы 578 Baggy Grey Nights LEVI’S','bottom','серый','Мужская модель серого оттенка, свободный крой.',{url:'https://stockmann.ru/product/5696180-dzhinsy-levi-s/'});
const cobalt=item('Джинсы прямого кроя John Richmond','bottom','синий','Ярко-синяя модель без потертостей.',{url:'https://stockmann.ru/product/5312713-dzhinsy-john-richmond/'});
const dunst=raw('Джинсовая куртка с накладными карманами Dunst','bottom','голубой','Джинсовая куртка с карманами.',{subtype:'denim',url:'https://stockmann.ru/product/5375566-kurtka-dzhinsovaya-dunst/'});
const training=item('Ветровка STILL BREATHING','outer','белый','Ветровка из коллекции ANTA SKATE.',{url:'https://superstep.ru/product/AN852428608_1/'});
const coat=item('Пальто зимнее шерстяное','outer','черный','Утепленное пальто.');
const puffer=item('Пуховик укороченный','outer','черный','Утепленная куртка.');
const oil=item('Куртка утепленная LERROS','outer','оливковый','Мужская утепленная куртка с вельветовым воротником.',{url:'https://stockmann.ru/product/5784127-kurtka-uteplennaya-lerros/'});
const chino=item('Брюки чинос','bottom','серый','Классический зауженный крой.');
test('real Dunst SKU and all other obvious jackets cannot fill trousers slot',()=>{
 const p=E.classify(dunst);a.equal(p.category,'outer');a.notEqual(p.subtype,'denim');a.equal(E.catalogSummary(dunst).category,'outer');
 a.equal(ev([tee,cardigan,{...p,category:'bottom',subtype:'denim'},coat]),null);
 a.equal(E.classify(raw('Куртка джинсовая','bottom','синий')).category,'outer');
 a.equal(E.classify(raw('Брюки с накладными карманами','outer','черный')).category,'bottom');
 a.equal(E.classify(raw('Джинсовая рубашка','outer','синий')).category,'top');
 a.equal(E.classify(raw('Футболка Tommy Jeans','top','белый')).category,'top');
 a.equal(E.generate([tee,cardigan,dunst,coat],'auto',30000,'mid',[],[],0,prefs).length,0);
});
test('photographic editorial decisions match exact IDs and do not blacklist all blue denim',()=>{
 a.ok(E.facts26(cobalt).vivid);a.ok(E.facts26(wide).wide);
 a.equal(ev([tee,knit,cobalt,coat],'mid'),null);
});
test('training shell with classic trousers or clean knit is rejected but product remains available',()=>{
 a.ok(E.facts26(training).training);a.equal(ev([tee,cardigan,chino,training]),null);a.equal(ev([tee,cardigan,brown,training]),null);
 a.ok(E.classify(training));
});
test('approved references score above mismatched looks; quiet and workwear styles retained',()=>{
 const good=ev([tee,cardigan,brown,puffer],'winter');a.ok(good);a.ok(good.editorialQuality>=85);
 const blackTee=item('Футболка базовая','top','черный','Однотонная.');
 const work=ev([blackTee,cardigan,wide,oil],'winter');a.ok(work);
 const smart=ev([tee,cardigan,wide,coat],'winter');a.ok(smart);
 const bright=item('Джинсы кобальтовые','bottom','ярко-синий','Широкий крой.');
 a.equal(ev([tee,knit,bright,puffer]),null);
 a.ok(ev([tee,bright],'any',{...prefs,expression:'accent'}));
});
test('temperature preserves known warm and blocks unsuitable outerwear',()=>{
 const thin=item('Куртка-бомбер','outer','синий','Ультралегкое утепление.');
 a.equal(E.seasonAllows(thin,'winter'),false);
 a.equal(E.seasonAllows(puffer,'mid',{temperature:19}),false);
 a.equal(E.seasonAllows(puffer,'winter',{temperature:-15}),true);
 a.equal(E.normalizePreferences({temperature:0}).temperature,0);
 a.equal(E.normalizePreferences({temperature:null}).temperature,null);
});
test('reviewed products remain in catalogue; valid caps and quality-aware sets',()=>{
 const rows=[tee,knit,cardigan,brown,wide,cobalt,dunst,training,coat,puffer,oil,chino];
 const generated=E.generate(rows,'auto',100000,'mid',[],[],0,prefs);
 a.ok(generated.length);for(const o of generated){a.ok(o.items.some(p=>p.category==='bottom'));a.ok(o.items.every(E.validRole26));a.ok(o.editorialQuality>=60);a.ok(!E.stylist26Review(o.items,prefs,'mid').blocked)}
 const caps=C.generateCapsules([...rows,item('Футболка кремовая','top','белый'),item('Джемпер серый','layer','серый'),item('Брюки широкие','bottom','черный'),item('Футболка черная','top','черный')],{count:6,budget:100000,season:'mid',preferences:prefs,maxMs:2500,limit:1});
 a.ok(caps.capsules.length||caps.fallback?.items?.length);
 for(const c of caps.capsules)for(const o of c.looks)a.ok(o.items.every(E.validRole26));
});
