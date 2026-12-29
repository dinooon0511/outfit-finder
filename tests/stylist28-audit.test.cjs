const test=require('node:test'),a=require('node:assert/strict'),E=require('../engine.js');
let i=0;
const item=(name,category,description='',color='черный')=>{const p=E.classify({name,category,description,color,price:1000,available:true,currency:'RUB',url:'https://test.shop/product/'+(++i)});a.ok(p,name);return p};
const tee=item('Футболка','top','Однотонная хлопковая','белый');
const print=item('Футболка Smiley','top','Крупный графический принт','белый');
const knit=item('Джемпер','layer','Круглый вырез, длинные рукава, свободный крой');
const fine=item('Джемпер','layer','Тонкая вязка, облегающий силуэт, круглый вырез, длинные рукава');
const wide=item('Джинсы широкие','bottom','Свободный крой','синий');
const slim=item('Джинсы skinny','bottom','Зауженные штанины','синий');
const coat=item('Пуховик оверсайз','outer','Зимняя куртка с утеплителем и капюшоном');
const hood=item('Худи','layer','Длинные рукава, капюшон, футер');
const shirt=item('Рубашка из поплина','top','Тонкая ткань, длинные рукава','белый');
const blazer=item('Пиджак','layer','Классический пиджак');
const heavy=item('Рубашка из фланели','top','Плотная ткань, длинные рукава');
const prefs=E.normalizePreferences({includeShoes:false});
const ev=(items,s='winter',p=prefs)=>E.evaluate(items,'auto',s,20000,p);
test('2.8 audit prefers balanced volume and visible simple base',()=>{let good=ev([tee,knit,wide,coat]),bad=ev([tee,fine,slim,coat]);a.ok(good&&bad);a.ok(good.editorialQuality>bad.editorialQuality+12);a.equal(good.score,good.editorialQuality);a.ok(bad.rules.includes('S28-volume-taper-mismatch'))});
test('2.8 penalizes double hood without banning coherent streetwear',()=>{const look=ev([tee,hood,wide,coat]);a.ok(look);a.ok(look.rules.includes('S28-double-hood'))});
test('2.8 shirt under blazer is legitimate but never heavy shirt under blazer or hood',()=>{a.ok(E.layeringAllowed([shirt,blazer,wide]));a.equal(E.layeringAllowed([heavy,blazer,wide]),false);a.equal(E.layeringAllowed([shirt,hood,wide]),false)});
test('2.8 hidden statement is penalized',()=>{const good=ev([tee,knit,wide,coat]);const bad=ev([print,knit,wide,coat]);a.ok(good);if(bad){a.ok(good.editorialQuality>bad.editorialQuality);a.ok(bad.rules.includes('S28-hidden-statement'))}});
test('2.8 ranking uses bounded quality with budget and hard constraints',()=>{const looks=E.generate([tee,print,knit,fine,wide,slim,coat,hood,shirt,heavy],'auto',15000,'winter',[],[],0,prefs);a.ok(looks.length);for(const l of looks){a.ok(l.score>=0&&l.score<=100);a.ok(l.complete&&l.total<=15000);a.ok(E.layeringAllowed(l.items))}});

test('2.8.1 generic merchant sweatshirt and negative print evidence do not imply hoodie or graphic',()=>{
 const p=item('Толстовка COMMUTE','layer','Мужской свитшот свободного кроя, плотный трикотаж. Лаконичный дизайн: отсутствие броских принтов, минималистичный логотип.');
 a.equal(p.subtype,'sweatshirt');a.equal(E.garment27(p).hood,false);a.equal(E.facts26(p).graphic,false);
});
test('2.8.1 натуральная is not linen, true linen is recognized',()=>{
 const p=item('Брюки','bottom','Натуральная ткань, 100% хлопок.');
 const linen=item('Льняные брюки','bottom','Из льна.');
 a.equal(E.guide(p).airy,false);a.equal(E.guide(linen).airy,true);
});
test('2.8.1 explicit cold-season evaluation lowers score of airy trousers',()=>{
 const airy=item('Льняные брюки широкие','bottom','Льняная ткань, свободный крой','синий');
 const a1=ev([tee,knit,wide,coat],'mid',{...prefs,temperature:10});
 const a2=ev([tee,knit,airy,coat],'mid',{...prefs,temperature:10});
 a.ok(a1&&a2);a.ok(a2.rules.includes('S28-airy-trousers-cold-weather'));a.ok(a1.editorialQuality>a2.editorialQuality);
});
test('2.8.1 moderate weather allows equal priority for warm knit or a jacket without forced extra layers',()=>{
 const mk=items=>E.outfitDetails(E.evaluate(items,'auto','mid',20000,{...prefs,temperature:16}),{},'mid',20000,false);
 const jacket=item('Куртка джинсовая','outer','Прямой крой');
 const only=mk([tee,wide,jacket]),both=mk([tee,knit,wide,jacket]);
 a.ok(only.complete&&both.complete);a.equal(only.priority,both.priority);
});
