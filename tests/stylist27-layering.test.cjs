const test=require('node:test'),a=require('node:assert/strict'),E=require('../engine.js'),C=require('../capsule-engine.js');
let i=0;
const raw=(name,category,description='',extra={})=>({name,category,description,color:'черный',price:1000,available:true,currency:'RUB',url:'https://test.shop/product/'+(++i),...extra});
const item=(...args)=>{const p=E.classify(raw(...args));a.ok(p);return p};
const prefs={includeShoes:false};
const tee=item('Футболка','top','Однотонная хлопковая.',{color:'белый'});
const shirt=item('Рубашка из поплина','top','Тонкая ткань, длинные рукава.',{color:'белый'});
const thick=item('Рубашка','top','Плотная хлопковая ткань, длинные рукава.',{color:'белый'});
const ambiguous=item('Рубашка','top','100% хлопок.',{color:'белый'});
const short=item('Рубашка с короткими рукавами','top','Тонкая ткань.',{color:'белый'});
const crew=item('Джемпер','layer','Круглый вырез, длинные рукава.');
const v=item('Свитер','layer','V-образный вырез, длинные рукава.');
const card=item('Кардиган','layer','Застежка на пуговицы, длинные рукава.');
const high=item('Джемпер','layer','Высокий воротник, длинные рукава.');
const zip=item('Пуловер','layer','Молния на горловине, длинные рукава.');
const hood=item('Джемпер с капюшоном','layer','Длинные рукава, круглый вырез.');
const hoodie=item('Худи','layer','Длинные рукава, капюшон, футер.');
const hoodcard=item('Кардиган с капюшоном','layer','Длинные рукава, пуговицы.');
const hoodless=item('Свитшот','layer','Без капюшона, круглый вырез, длинные рукава.');
const overshirt=item('Рубашка-куртка','top','Плотный хлопок, длинные рукава, накладные карманы.');
const bottom=item('Джинсы широкие','bottom','Свободный крой.');
const coat=item('Пуховик','outer','Зимняя куртка с утеплителем.');
const lightOuter=item('Ветровка','outer','Легкая ткань.');
const unknownOuter=item('Куртка','outer','Прямой крой.');
const ev=(items,s='mid',p=prefs)=>E.evaluate(items,'auto',s,20000,p);
test('only a lightweight long sleeve shirt with an open compatible knit is decorative layering',()=>{
 for(const layer of [crew,v,card,hoodless])a.ok(E.layeringAllowed([shirt,layer,bottom]),layer.name);
 for(const base of [thick,ambiguous,short])for(const l of [crew,v,card])a.equal(E.layeringAllowed([base,l,bottom]),false);
 a.ok(ev([shirt,crew,bottom,coat],'winter'));
});
test('all hoods, high collars and neck zips reject shirts even with misleading category or open neck',()=>{
 for(const l of [hood,hoodie,hoodcard,high,zip])a.equal(ev([shirt,l,bottom]),null,l.name);
 for(const l of [hood,hoodie,zip])a.ok(E.layeringAllowed([tee,l,bottom]));
});
test('overshirts remain selectable over tee and never under fitted knit',()=>{
 a.equal(overshirt.category,'layer');a.equal(overshirt.subtype,'overshirt');
 a.ok(E.layeringAllowed([tee,overshirt,bottom]));a.equal(E.layeringAllowed([shirt,overshirt,bottom]),false);
 a.equal(E.layeringAllowed([thick,crew,bottom]),false);
});
test('verified knit polo SKU and sleeve evidence override feed categories',()=>{
 const polo=item('Джемпер-поло, Снежная Королева','layer','Трикотажный джемпер серого оттенка.',{url:'https://snowqueen.ru/product/dzhemper-polo-798974003'});
 a.equal(polo.category,'top');a.equal(polo.sleeve_length,'short');a.equal(E.seasonAllows(polo,'winter'),false);
 const vest=item('Толстовка с капюшоном без рукавов','layer','Принт.');
 a.equal(E.seasonAllows(vest,'winter'),false);a.equal(E.layeringAllowed([tee,vest,bottom]),false);
 const unknown=item('Толстовка HOODIE','layer','Одежда для прогулок.');
 a.equal(E.seasonAllows(unknown,'winter'),false);a.ok(E.seasonAllows(hoodie,'winter'));
});
test('weather cache respects temperature bands and cold unknown warmth cannot be certified',()=>{
 a.ok(E.seasonAllows(coat,'winter',{temperature:-15}));a.equal(E.seasonAllows(coat,'mid',{temperature:19}),false);
 a.ok(E.seasonAllows(unknownOuter,'winter',{temperature:4}));a.equal(E.seasonAllows(unknownOuter,'winter',{temperature:-15}),false);
 a.equal(E.seasonAllows(lightOuter,'mid',{temperature:-1}),false);
 const look=ev([tee,crew,bottom,unknownOuter],'winter',{...prefs,temperature:-3});
 a.ok(look);a.equal(E.outfitDetails(look,{},'winter',20000,false).complete,false);
});
test('real reviewed trousers fit overrides text, proportions are ranked and history is bounded',()=>{
 const narrow=item('Джинсы TROUSERS','bottom','Свободный крой.',{url:'https://superstep.ru/product/HH2281_316/'});
 a.ok(E.facts26(narrow).narrow);a.ok(E.stylist26Review([tee,crew,narrow,coat],E.normalizePreferences(prefs),'winter').rules.includes('S26-narrow-bulky-outer'));
 a.equal(E.normalizePreferences({recentProductUrls:Array.from({length:300},(_,i)=>'https://a/'+i)}).recentProductUrls.length,240);
});
test('generation, replacements and capsule enumeration obey the same hard layer compatibility',()=>{
 const pool=[tee,shirt,thick,short,crew,v,card,high,hood,hoodie,overshirt,bottom,coat];
 const looks=E.generate(pool,'auto',20000,'winter',[],[],0,prefs);a.ok(looks.length);
 for(const o of looks){a.ok(E.layeringAllowed(o.items));a.ok(o.complete);a.ok(!o.items.includes(thick))}
 const r=C.enumerateCapsuleLooks([tee,shirt,crew,hoodie,bottom,coat],{count:6,budget:20000,season:'winter',preferences:prefs});a.ok(r.lookCount>0);for(const o of r.looks)a.ok(E.layeringAllowed(o.items));
 const options=E.replacements(pool,{items:[shirt,crew,bottom,coat]},1,'auto',20000,'winter',0,prefs);for(const o of options)a.ok(E.layeringAllowed(o.outfit.items));
});
