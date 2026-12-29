const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../engine.js'),C=require('../capsule-engine.js');
const prefs=E.normalizePreferences({includeShoes:false});
let i=0;
function raw(name,category,color='черный',description='',extra={}){
 return {name,category,color,description,price:1000,available:true,currency:'RUB',url:'https://test.shop/product/'+(++i),...extra}
}
const item=(...args)=>{const a=E.classify(raw(...args));assert.ok(a,args[0]);return a};
const e=(rows,season='mid',p=prefs)=>E.evaluate(rows,'auto',season,100000,p);
const tee=item('Футболка базовая','top','белый','Однотонная хлопковая футболка прямого кроя.');
const graphic=item('Футболка Smiley Your Mom T-SHIRT','top','белый');
const polo=item('Джемпер с воротником поло BAON','layer','бежевый','Джемпер-поло умеренно свободного силуэта.');
const jeans=item('Джинсы широкие','bottom','синий','Прямой свободный силуэт.');
const darkJeans=item('Джинсы прямого кроя','bottom','черный');
const sport=item('Спортивные брюки TRACKSUIT TROUSERS','bottom','серый','Мягкая ткань с эластичным поясом на завязках.');
const pocket=item('Брюки POCKET PANTS','bottom','хаки','', {url:'https://superstep.ru/product/UN24CMP_HKI/'});
const skate=item('Брюки SKATE Woven Casual Pants','bottom','черный','Спортивные брюки из коллекции ANTA SKATE. Оверсайз фасон и свободный крой.');
const jacket=item('Куртка One More Green','outer','черный','Куртка из унисекс коллекции SKATE CULTURE.');
const parka=item('Парка Strellson','outer','черный','Легкий синтетический утеплитель. Объем модели позволяет надевать ее поверх пиджака.',{url:'https://stockmann.ru/product/5785764-kurtka-parka-strellson/'});
const hoodie=item('Худи хлопковое','layer','черный','Свободный крой с капюшоном и длинными рукавами.');
const warmJacket=item('Пуховик укороченный','outer','черный','Утепленный пуховик с капюшоном.');
const jumper=item('Джемпер вязаный','layer','коричневый','Однотонный, круглый вырез.');
const paddedVest=item('Утепленный жилет','outer','черный','Стеганый жилет, утепленный синтепоном.');
const knitVest=item('Трикотажный жилет, Снежная Королева','outer','черный','Черный жилет с V-образным вырезом, выполненный из хлопкового трикотажа.');
const shortPolo=item('Джемпер-поло','layer','серый','Вязаное поло с короткими рукавами.');
const shirt=item('Рубашка из поплина','top','белый','Легкая ткань, длинные рукава.');
test('confirmed Diesel home trousers and other explicit sleepwear are excluded at catalogue boundary',()=>{
 const bad=raw('Брюки хлопковые домашние Diesel','bottom','черный','Модель с монограммой на поясе.',{url:'https://stockmann.ru/product/5527275-bryuki-domashnie-diesel/',price:5310});
 assert.equal(E.classify(bad),null);assert.equal(E.catalogSummary(bad),null);
 assert.equal(E.classify(raw('Футболка пижамная хлопковая BOSS','top')),null);
 assert.ok(E.classify(raw('Брюки хлопковые','bottom','черный','Подойдут для дома и офиса.')));
});
test('vests and short sleeve knit polo classified by garment role, not stale provider type',()=>{
 assert.equal(knitVest.category,'layer');assert.equal(knitVest.subtype,'knit_vest');assert.equal(knitVest.sleeve_length,'none');
 assert.equal(paddedVest.category,'outer');assert.equal(paddedVest.subtype,'outer_vest');
 assert.equal(E.catalogSummary(raw('Трикотажный жилет','outer')).category,'layer');
 assert.equal(shortPolo.category,'top');assert.equal(shortPolo.subtype,'polo');
 assert.equal(item('Джинсовая рубашка','bottom').category,'top');
 assert.equal(item("Футболка хлопковая Marc O'Polo Denim",'top','белый','',{subtype:'polo'}).subtype,'tee');
});
test('no dress polo or city parka with cuffed joggers, coherent streetwear retained',()=>{
 assert.equal(e([polo,pocket,jacket]),null);
 assert.equal(e([tee,hoodie,sport,parka],'winter'),null);
 assert.equal(e([graphic,hoodie,skate,parka]),null);
 assert.ok(e([tee,hoodie,skate,warmJacket],'winter'));
});
test('winter vests and uninsulated windbreakers never count as outerwear',()=>{
 assert.ok(E.seasonAllows(paddedVest,'mid'));
 assert.equal(E.seasonAllows(paddedVest,'winter'),false);
 assert.equal(E.seasonAllows(item('Ветровка','outer','синий'),'winter'),false);
 assert.equal(e([tee,jumper,darkJeans,paddedVest],'winter'),null);
 assert.ok(e([tee,jumper,darkJeans,warmJacket],'winter'));
});
test('knit vest can accompany tee/shirt, not polo or by itself',()=>{
 assert.ok(E.layeringAllowed([tee,knitVest,jeans]));
 assert.ok(E.layeringAllowed([shirt,knitVest,jeans]));
 assert.equal(E.layeringAllowed([shortPolo,knitVest,jeans]),false);
 assert.equal(E.layeringAllowed([knitVest,jeans]),false);
 assert.equal(E.layeringAllowed([graphic,polo,jeans]),false);
});
test('modern relaxed legs, coherent colors, hidden graphics and double hoods ranked contextually',()=>{
 let cropped=item('Бомбер укороченный','outer','черный');
 let skinny=item('Джинсы skinny','bottom','синий','Облегающие штанины.');
 let good=E.stylist25Review([tee,jumper,jeans,cropped],prefs,'mid');
 let bad=E.stylist25Review([graphic,jumper,skinny,cropped],prefs,'mid');
 assert.ok(good.points>bad.points+20);
 assert.ok(bad.rules.includes('S25-hidden-print'));
 assert.ok(E.stylist25Review([tee,hoodie,jeans,warmJacket],prefs,'winter').rules.includes('S25-double-hood'));
 assert.ok(E.stylist25Review([tee,jumper,jeans,cropped],prefs,'mid').rules.includes('S25-denim-modern'));
});
test('catalog source priors remain small, conditional and do not favor sport pants in smart looks',()=>{
 let b=item('Джинсы широкие','bottom','синий','Свободный крой.',{url:'https://stockmann.ru/product/12345/'});
 assert.equal(E.editorialStoreWeight25(b,prefs),3);
 assert.equal(E.editorialStoreWeight25(pocket,E.normalizePreferences({direction:'smart'})),0);
 assert.equal(E.editorialStoreWeight25(tee,prefs),0);
});
test('generated outfits and capsule combinations use current classifier and constraints',()=>{
 const rawRows=[tee,graphic,polo,jeans,darkJeans,sport,pocket,skate,jacket,parka,hoodie,warmJacket,jumper,paddedVest,knitVest,shortPolo,shirt];
 const looks=E.generate(rawRows,'auto',15000,'winter',[],[],0,prefs);
 assert.ok(looks.length>0);
 for(const look of looks){assert.ok(look.total<=15000);assert.ok(look.items.every(p=>p.subtype!=='outer_vest'));assert.equal(new Set(look.items.map(p=>p.category)).size,look.items.length)}
 let r=C.enumerateCapsuleLooks([tee,hoodie,jeans,darkJeans,warmJacket,jumper],{count:6,budget:15000,season:'winter',preferences:prefs});
 assert.ok(r.lookCount>0);for(const q of r.looks)assert.ok(q.complete&&E.layeringAllowed(q.items));
});
