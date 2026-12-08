const assert=require('node:assert/strict'),{generate,classify,evaluate}=require('./engine.js'),p=require('./demo.json');
for(const [season,min,max] of [['winter',5,5],['mid',3,5],['summer',3,3],['any',3,5]]){const a=generate(p,'minimal',30000,season);assert.equal(a.length,5);assert(a.every(o=>o.complete&&o.items.length>=min&&o.items.length<=max&&o.total<=30000));}
const sparse=generate(p.filter(x=>['top','bottom'].includes(x.category)),'minimal',10000,'winter');assert.equal(sparse.length,5);assert(sparse.every(o=>!o.complete&&o.items.length===2&&o.notes.length));
assert.equal(generate(p,'minimal',1).length,0);assert.equal(generate(p.filter(x=>x.category!=='bottom'),'minimal',30000).length,0);assert.equal(classify({name:'Черные штаны',price:1000,url:'https://example.com/p'}).category,'bottom');assert.equal(classify({name:'Черные ботинки',price:1000,url:'https://example.com/b'}).category,'shoe');const mk=(name,category,price,i)=>({name,category,price,url:'https://example.com/'+i,currency:'RUB'});
const boots=mk('Черные ботинки','shoe',5000,'boots'),fixture=[mk('Белая футболка','top',2000,1),mk('Черный свитер','layer',4000,2),mk('Черные брюки','bottom',4000,3),mk('Черная куртка','outer',5000,4),mk('Черные кеды','shoe',5000,5),boots];
const tight=generate(fixture,'minimal',13000,'winter')[0];assert(tight.items.some(x=>x.category==='outer'));assert(!tight.items.some(x=>x.category==='shoe'));
assert(generate(fixture,'minimal',8000,'winter')[0].items.some(x=>x.category==='layer'));
assert(generate(fixture.filter(x=>x!==boots),'minimal',25000,'winter')[0].items.some(x=>x.subtype==='sneaker'));
assert(generate([...p,boots],'minimal',30000,'winter').every(o=>o.items.every(x=>x.subtype!=='shirt')));
assert(generate([...p,boots],'minimal',30000,'summer').every(o=>o.items.every(x=>x.subtype!=='boot')));
const imbalanced=[
  ...Array.from({length:50},(_,i)=>mk('Черная футболка '+i,'top',2000,'tee-'+i)),
  ...Array.from({length:3},(_,i)=>mk('Синие брюки '+i,'bottom',4000,'trousers-'+i))
];
assert.equal(imbalanced.filter(classify).length,53);
const varied=generate(imbalanced,'minimal',10000);
assert.equal(varied.length,5);
assert.equal(new Set(varied.flatMap(look=>look.items.filter(item=>item.category==='top').map(item=>item.url))).size,5);
assert.equal(new Set(varied.flatMap(look=>look.items.filter(item=>item.category==='bottom').map(item=>item.url))).size,3);
const missingColor=[mk('Футболка','top',2000,'no-color-top'),mk('Брюки','bottom',3000,'no-color-bottom')];
assert.equal(classify(missingColor[0]).color_family,'unknown');
assert.equal(generate(missingColor,'minimal',6000).length,1);
assert.equal(generate(missingColor,'dark_minimal',6000).length,0);

let seq=0;
const garment=(name,description='',color='',host='example.com')=>classify({name,description,color,price:2000,url:'https://'+host+'/rules-'+(++seq),currency:'RUB'});
const basicPants=garment('Черные брюки'),basicTee=garment('Белая футболка'),basicShirt=garment('Белая рубашка'),basicPolo=garment('Белое поло'),basicLong=garment('Белый лонгслив');
const highNeck=garment('Черный джемпер','Высокий ворот'),shortKnit=garment('Черный джемпер','Короткий рукав'),zipLayer=garment('Черная кофта','Застежка на молнии'),sportPants=garment('Черные брюки','Спортивные брюки из трикотажа'),crew=garment('Черный свитер','Круглый вырез');
const valid=items=>!!evaluate(items,'minimal','any',20000);
assert(!valid([basicPants,basicShirt,highNeck]));
for(const under of [basicTee,basicLong,basicShirt])assert(!valid([basicPants,under,shortKnit]));
assert(valid([basicPants,shortKnit]));
assert(!valid([basicPants,basicPolo,crew]));
assert(!valid([basicPants,basicShirt,zipLayer]));
for(const under of [basicTee,basicLong])assert(valid([basicPants,under,zipLayer]));
assert(!valid([sportPants,basicShirt]));
assert(valid([sportPants,basicTee]));
assert(valid([basicPants,basicShirt]));
assert(!valid([garment('Красные брюки'),garment('Желтая футболка')]));
assert(!valid([garment('Черные брюки','','черный / белый'),garment('Бежевый джемпер','','бежевый / коричневый')]));
assert(valid([garment('Бежевые брюки'),basicTee,garment('Коричневый кардиган')]));
const large=Array.from({length:100},(_,i)=>[garment('Черная футболка '+i,'','','big.test'),garment('Черные брюки '+i,'','','big.test'),garment('Черные кеды '+i,'','','big.test')]).flat();
const small=Array.from({length:12},(_,i)=>garment('Белая футболка '+i,'','','small.test'));
const mixed=generate([...large,...small],'minimal',10000,'summer');
assert.equal(mixed.length,5);assert(mixed.every(o=>new Set(o.items.map(x=>new URL(x.url).hostname)).size===2));

const designerShirt=garment('Белая рубашка Матадор','Укрепленная линия плеч и декоративные фигурные канты','','chernimcherno.com');
const classicDesignerShirt=garment('Белая рубашка','Классическая рубашка прилегающего кроя','','chernimcherno.com');
const coatRule=garment('Черное пальто'),jacketRule=garment('Черная куртка'),blazerRule=garment('Черный пиджак');
assert(designerShirt.no_overlayer);assert(!classicDesignerShirt.no_overlayer);
assert(valid([basicPants,designerShirt]));assert(!valid([basicPants,designerShirt,crew]));assert(!valid([basicPants,designerShirt,jacketRule]));
assert(valid([basicPants,basicTee,blazerRule]));assert(!valid([basicPants,basicTee,blazerRule,coatRule]));assert(!valid([basicPants,basicTee,blazerRule,jacketRule]));
const jeansRule=(name,description='',fit='',host='www.sela.ru')=>({name,description,fit,price:2000,currency:'RUB',url:'https://'+host+'/jeans-test/'+(++seq)});
for(const p of [jeansRule('Зауженные джинсы'),jeansRule('Свободные зауженные книзу джинсы'),jeansRule('Black slim fit jeans','','','other.test'),jeansRule('Черные джинсы','Штанины заужены книзу'),jeansRule('Черные джинсы','','skinny')])assert.equal(classify(p),null);
for(const p of [jeansRule('Прямые джинсы'),jeansRule('Широкие джинсы'),jeansRule('Джинсы багги'),jeansRule('Свободные укороченные джинсы'),{...jeansRule('Черные зауженные брюки'),url:'https://other.test/trousers/1'}])assert(classify(p));
const crop=garment('Белая футболка оверсайз','Укороченный силуэт'),longWide=garment('Белая футболка оверсайз','Удлиненный силуэт'),widePants=garment('Черные широкие брюки'),chunky=garment('Черные дерби','Массивная подошва'),sleek=garment('Черные дерби','Зауженный мыс и тонкая подошва');
assert.equal(crop.fit_profile,'oversize');assert.equal(crop.hem_length,'cropped');assert.equal(widePants.leg_profile,'wide');assert.equal(chunky.shoe_shape,'chunky');assert.equal(sleek.shoe_shape,'sleek');
const quality=items=>evaluate(items,'minimal','any',20000).styleScore;
assert(quality([widePants,crop,chunky])>quality([widePants,longWide,chunky]));
assert(quality([widePants,crop,chunky])>quality([widePants,crop,sleek]));
const boldTop=garment('Белая футболка','Крупный графический принт'),boldBottom=garment('Черные брюки','Крупный контрастный принт'),plainBottom=garment('Черные брюки','Однотонная ткань');
assert(quality([boldTop,plainBottom])>quality([boldTop,boldBottom]));
assert.equal(garment('Черная футболка','Сочетайте с широкими брюками').fit_profile,'unknown');
assert.equal(garment('Черная футболка').hem_length,'unknown');
console.log('PASS');
