const test=require('node:test'),assert=require('node:assert/strict');
const E=require(process.cwd()+'/engine.js'),C=require(process.cwd()+'/capsule-engine.js');
let n=0;
function item(name,extra={}){
 const p=E.classify({url:'https://example.org/'+(++n),name,price:1000,currency:'RUB',color:'серый',...extra});
 assert.ok(p,name);return p
}
const judge=(items,direction='auto',expression='mix',season='any')=>E.evaluate(items,'auto',season,50000,{direction,expression});
test('Garment vs detail and styling advice',()=>{
 assert.equal(item('Рубашка карго').category,'top');
 assert.equal(item('Кардиган-поло').subtype,'cardigan');
 assert.equal(item('Толстовка поло').subtype,'hoodie');
 const p=item('Рубашка',{description:'Состав 100% лён. Сочетайте с курткой из шерсти с принтом.'});
 assert.equal(p.material_family,'linen');assert.equal(E.guide(p).print,false);
 assert.equal(E.guide(item('Куртка без утеплителя')).winter,false)
});
test('Climate and layering',()=>{
 const b=item('Брюки');
 assert.equal(judge([item('Свитер из шерсти'),b],'auto','mix','summer'),null);
 assert.equal(judge([item('Пижамная футболка'),b]),null);
 assert.equal(judge([item('Рубашка'),item('Свитер с высоким воротником'),b]),null);
 assert.equal(judge([item('Поло'),item('Кардиган'),b]),null);
 assert.equal(judge([item('Джемпер на молнии'),item('Рубашка'),b]),null);
 assert.equal(judge([item('Худи'),b,item('Пиджак')]),null);
 assert.ok(judge([item('Футболка'),item('Брюки из льна')],'auto','mix','summer'))
});
test('Balance of pattern, proportion, fabric and colour',()=>{
 const b=item('Широкие брюки из денима с высокой посадкой');
 assert.equal(judge([item('Свитер с рисунком'),item('Джинсы карго с принтом')]),null);
 const o=judge([item('Укороченный свитер крупной вязки'),b]);
 assert.ok(o.rules.includes('waist-line'));assert.ok(o.rules.includes('denim-texture'));
 const statements=[item('Футболка с принтом'),b];
 assert.ok(judge(statements,'street','bold'));assert.equal(judge(statements,'auto','base'),null);
 assert.equal(E.evaluate([b,item('Футболка')],'auto','any',5000,{excluded:['gray']}),null)
});
test('Direction anchors',()=>{
 const street=[item('Худи'),item('Джоггеры'),item('Кеды')],formal=[item('Рубашка'),item('Костюмные брюки'),item('Лоферы')];
 assert.ok(judge(street,'street'));assert.equal(judge(street,'classic'),null);
 assert.ok(judge(formal,'classic'));assert.equal(judge(formal,'street'),null);
 assert.equal(judge([item('Рубашка'),item('Брюки из футера')],'classic'),null);
 assert.ok(judge([item('Футболка'),item('Брюки карго')],'utility'))
});
test('Profile, distinct size systems and reset',()=>{
 const a=item('Футболка',{availableSizes:['L','XL']}),b=item('Джинсы',{availableSizes:['W32']}),c=item('Кеды',{availableSizes:[42.5]}),d=item('Укороченная куртка'),e=item('Поло',{description:'Размер на модели M'});
 E.setStylistProfile({top:'M / 48',bottom:'48',shoes:'42,5',height:165,weight:70});
 assert.ok(E.fitEvidence(a).mismatch);assert.equal(judge([a,b]),null);
 assert.ok(!E.fitEvidence(b).mismatch);assert.ok(E.fitEvidence(c).matched);assert.ok(!E.fitEvidence(e).matched);
 assert.ok(E.fitEvidence(d).points>0);
 E.setStylistProfile({height:195,weight:86});assert.ok(E.fitEvidence(d).points<0);
 E.setStylistProfile({height:180,weight:98});assert.ok(E.fitEvidence(item('Рубашка прямого кроя')).points>0);
 E.setStylistProfile();assert.equal(E.fitEvidence(d).points,0);assert.ok(judge([a,b]))
});
test('Catalog, budget, locks, capsule pairs and replacement',()=>{
 const rows=require(process.cwd()+'/catalogs/limestore.com.json').products,preferences={direction:'casual',expression:'base'};
 const looks=E.generate(rows,'auto',47000,'mid',[],[],0,preferences);
 assert.equal(looks.length,5);
 for(const o of looks){assert.ok(o.total<=47000);assert.ok(o.items.every(p=>!E.guide(p).accent))}
 const first=looks[0],lock=first.items[0].url;
 assert.ok(E.generate(rows,'auto',47000,'mid',[],[lock],0,preferences).some(o=>o.items.some(p=>p.url===lock)));
 const replacements=E.replacements(rows,first,0,'auto',47000,'mid',0,preferences);
 assert.ok(replacements.length);assert.ok(replacements.every(r=>r.outfit.total<=47000&&!E.guide(r.product).accent));
 const opts={count:10,budget:110000,season:'mid',preferences,limit:1,maxMs:1800};
 const c=C.generateCapsules(rows,opts);
 assert.equal(c.actualCount,10);assert.ok(c.minUsage>=2&&c.reach>=.65&&c.reach<=1);
 assert.ok(c.looks.every(o=>o.complete));assert.equal(c.lookCount,C.enumerateCapsuleLooks(c.items,opts).lookCount)
})
test('LIMÉ selected variant and explicit exclusion',()=>{
 const p=item('Рубашка в полоску',{color:'',url:'https://limestore.com/ru_ru/product/38240-4395_578_961_krasnyi_belyi'});
 assert.deepEqual(p.colors,['red','white']);
 assert.equal(E.preferenceAllowed(p,E.normalizePreferences({excluded:['red']})),false);
 assert.equal(item('Брюки',{color:'',url:'https://limestore.com/ru_ru/product/1_004_temno_sinii'}).color_family,'navy');
 assert.equal(item('Брюки',{color:'бежевый',url:'https://limestore.com/ru_ru/product/1_004_temno_sinii'}).color_family,'beige')
})
