const TYPES=[["outer","пальто|пуховик|куртк|анорак|плащ|парка|тренч|дубл[её]н|бомбер|ветровк|coat|jacket|parka|bomber|kurtk"],["layer","кардиган|джемпер|свитер|худи|толстовк|свитшот|кофт|пиджак|пуловер|олимпийк|pullover|jumper|knitwear|sviter|dzhemper|кардиган|cardigan|sweater|hoodie|sweatshirt|blazer"],["shoe","лофер|кед|кроссов|ботин|туфл|дерби|челси|сандал|мокасин|сапог|топсайдер|loafer|sneaker|boot|shoe|derby|sandals|mokasin|botink|krossov|lofer"],["bottom","брюк|штан|джоггер|джинс|шорт|чинос|карго|trouser|jeans|shorts|pants|jogger|chino|cargo|bryuk|bruki|briuki|dzhins|shtan"],["top","футбол|рубаш|поло|лонгслив|водолаз|майк|long.?sleeve|t-shirt|shirt|turtleneck|polo|tee|top|futbol|rubash|longsliv"]];
const COLORS=[["black","черн|чёрн|black|chern|cern"],["white","бел(?:ый|ая|ое|ые|ого)|молоч|экрю|экру|айвори|white|ivory|cream|ecru|off.white|bely|belaya|belyi|moloc|moloch"],["gray","сер(?:ый|ая|ое|ые|ого)|графит|антрацит|асфальт|gray|grey|charcoal|anthracite|seryi|seryy|seraya|melange"],["brown","корич|шоколад|кофейн|каштан|brown|chocolate|coffee|espresso|korich|koric"],["beige","беж|песоч|тауп|beige|sand|taupe|camel|oatmeal|bezh|bezhev|bezev"],["navy","темно[- ]син|тёмно[- ]син|navy|temno sini"],["blue","син|голуб|blue|sinii|siniy|golub"],["olive","олив|хаки|olive|khaki|xaki|haki"],["green","зелен|зелён|green"],["red","красн|бордо|бордов|винн|red|burgundy|maroon|wine|oxblood"],["yellow","желт|жёлт|yellow"],["pink","розов|pink"],["purple","фиолет|лилов|сирен|purple|lilac|violet"],["orange","оранж|рыж|orange|rust"]];
const NEUTRAL=new Set(["gray","white","black","brown","olive","navy","beige","blue"]);
const matchers=new Map();
const match=(pairs,s)=>pairs.find(([,v])=>{
 if(!matchers.has(v))matchers.set(v,new RegExp(v,'iu'));
 return matchers.get(v).test(s)
})?.[0];
const colorPatterns=COLORS.map(([name,words])=>[
 name,new RegExp('(?:^|[^a-zа-яё])(?:'+words.split('|').map(word=>/[a-z]/i.test(word)&&!/[а-яё]/i.test(word)?'(?:'+word+')(?![a-z])':word).join('|')+')','iu')
]);
function matchColor(value){
 const text=String(value||'').toLowerCase().replaceAll('ё','е');
 if(/(?:^|[^a-zа-я])(?:темно[ -]?син|navy\b|dark[ -]blue\b|temno sini)/iu.test(text))return 'navy';
 return colorPatterns.find(([,pattern])=>pattern.test(text))?.[0];
}
// Product nouns, not descriptions: "брюки с ремнём" remain trousers.
const PCLO_GARMENT_NOUN=/(?:^|[^\p{L}])(?:футболк|рубашк|поло(?![а-я])|лонгслив|водолаз|майк|брюк|штан|джинс|джоггер|чинос|шорт|пальто|пуховик|куртк|анорак|плащ|парк[аиу]|тренч|дублен|бомбер|ветровк|жилет|кардиган|джемпер|свитер|худи|толстовк|свитшот|кофт|пиджак|пуловер|олимпийк|костюм|лофер|кед|кроссов|ботин|туфл|дерби|челси|сандал|мокасин|сапог|топсайдер|shirt|t-shirt|tee|polo|turtleneck|trousers?|pants|jeans|shorts|joggers?|coat|jacket|parka|bomber|vest|cardigan|jumper|sweater|hoodie|sweatshirt|blazer|sneakers?|boots?|shoes?|loafers?|sandals?)\p{L}*/iu;
const PCLO_ACCESSORY_NOUN=/(?:^|[^\p{L}])(?:носк|носоч|гольфы|подследник|колгот|чулк|трус|боксер|бюстгальтер|лифчик|нижнее белье|термобелье|термоноск|плавк|купальник|сумк|барсетк|рюкзак|кошель|портмоне|клатч|кардхолдер|визитниц|чемодан|ремень|ремн[ияею]|пояс(?:-баска)?|шарф|платок|палантин|снуд|галстук|бабочк|шапк|кепк|бейc?сболк|бейсболк|панам|шляп|берет|перчатк|вареж|митен|рукавиц|наушник|солнцезащитн\p{L}*\s+очк|очки|оправ|цепочк|цепь|цепи|браслет|кольц|серьг|кулон|подвеск|ожерель|бус[ыа]|брош|запонк|украшени|бижутери|брелок|чехол|чехл|зонт|часы|парфюм|духи|косметик|свеч|полотенц|плед|подушк|сертификат|стельк|шнурк|щетк|губк|салфетк|socks?|hosiery|tights|stockings?|underwear|boxers?|briefs?|swimwear|bags?|backpacks?|wallets?|purses?|belts?|scarves|scarf|hats?|caps?|beanies?|gloves?|mittens?|ties?|sunglasses|eyewear|jewel(?:ry|lery)|necklaces?|bracelets?|earrings?|rings?|watches?|keychains?|umbrellas?|perfume|cosmetics|gift cards?|insoles?|shoelaces?)\p{L}*/iu;
function nonClothingProduct(p){
 if(!p||typeof p!=='object')return false;
 const norm=v=>String(v||'').replace(/ё/gi,'е').trim();
 const name=norm(p.name||p.title||p.displayName),a=PCLO_ACCESSORY_NOUN.exec(name),g=PCLO_GARMENT_NOUN.exec(name);
 if(a&&(!g||a.index<g.index))return true;
 const cat=norm(p.productCategory||p.categoryName||p.categoryPath||p.category);
 const path=String(p.url||'').split(/[?#]/)[0];
 // Confirmed sleep/loungewear is outside the public outfit catalogue, even if a feed calls it trousers.
 if(/(?:^|[^а-яa-z])(?:пижам[а-я]*|домашн[а-я]*|для сна|sleepwear|pyjama[s]?|pajama[s]?|loungewear)(?:$|[^а-яa-z])/iu.test(name+' '+cat)
    ||/(?:^|[/-])(?:domashni[ey][aeiu]?|pizhamn[\w-]*|sleepwear|pyjama[s]?|pajama[s]?)(?=$|[/-])/i.test(path))return true;
 if(!g&&(/(?:^|[^\p{L}])(?:аксессуар\p{L}*|accessories|нижнее белье|белье|украшени\p{L}*|бижутери\p{L}*)(?:$|[^\p{L}])/iu.test(cat)||PCLO_ACCESSORY_NOUN.test(cat)))return true;
 return false;
}
// Editorial calibration 25: product names and own attributes, not outfit/model styling in photos.
const editorialCache25=new WeakMap();
function editorialFacts25(p){
 if(!p||typeof p!=='object')return {};
 const cached=editorialCache25.get(p);if(cached)return cached;
 const name=String(p.name||p.title||'').toLowerCase().replaceAll('ё','е'),
  cat=String(p.productCategory||p.categoryName||p.categoryPath||'').toLowerCase().replaceAll('ё','е'),
  details=ownDescription(p.description), attrs=String(typeof p.attributes==='object'?JSON.stringify(p.attributes):p.attributes||'').toLowerCase().replaceAll('ё','е'),
  own=name+' '+details+' '+attrs, path=String(p.url||'').split(/[?#]/)[0].toLowerCase(),
  vest=/(?:^|[^а-яa-z])(?:жилет[а-я]*|vest|gilet)(?:$|[^а-яa-z])/iu.test(name)&&!/^(?:куртк|пуховик|пальто|jacket|coat)/i.test(name),
  padded=!/без утепл|неутеплен|uninsulated|not insulated|without insulation/i.test(name+' '+attrs)&&(/утеплен|стеган|пухов|синтепон|padded|quilted|insulated|down.filled/i.test(own)||p.warmth==='warm'&&!/демисезонн|без утепл|неутеплен|uninsulated|not insulated|without insulation/i.test(own)),
  knitVest=vest&&!padded&&/трикотаж|вязан|вязк|knit|sweater.vest/i.test(own),
  waistcoat=vest&&!padded&&!knitVest&&(/костюмн|делов|waistcoat|регулируем[а-я]* хлястик/i.test(own)),
  outerVest=vest&&!knitVest&&!waistcoat,
  polo=/поло(?![а-я])|(?:^|[^a-z])polo(?:$|[^a-z])/i.test(name.replace(/marc o['’ ]?polo|polo ralph lauren|u\.?s\.? polo assn\.?/ig,''))||/воротник[а-я]* поло|джемпер[- ]поло|polo collar/i.test(details),
  shortSleeve=p.sleeve_length==='short'||/коротк[а-я]* рукав|short.sleeve/i.test(own),
  pocketReviewed=/superstep\.ru\/product\/un24cmp_hki\/?$/i.test(path),
  skate=/скейт|(?:^|[^a-z])skate(?:$|[^a-z])/i.test(own),
  cuff=/манжет[а-я]* (?:по низу|внизу|на щиколотк)|низ (?:на|с) (?:манжет|резинк)|резинк[а-я]* (?:по низу|на щиколотк)|эластичн[а-я]* манжет[а-я]* (?:внизу|по низу)|elasticated (?:ankle|hem)|cuffed (?:ankle|hem)/i.test(own),
  sportsName=/джоггер|спортивн[а-я]* (?:брюк|штан)|(?:брюк|штан)[а-я]* спортивн|sweatpants|track.?pants|tracksuit trousers|joggers/i.test(name),
  sportsCategory=/спортивн[а-я]* (?:брюк|штан)|track.?pants/i.test(cat)||/спортивная одежда/i.test(cat)&&(cuff||skate||/джерси|футер|трико|трениров/i.test(own)),
  sportBottom=pocketReviewed||sportsName||sportsCategory||p.subtype==='jogger'||p.athletic_bottom===true||/спортивн[а-я]* (?:брюк|штан)|sweatpants|track.?pants/i.test(details),
  streetBottom=pocketReviewed||sportBottom||cuff||skate&&!/джинс|denim|jeans/i.test(name),
  technical=/мембран|softshell|софтшелл|gore.tex|штормовк|анорак|скейт|skate|ветровк|windbreaker|техническ[а-я]* куртк/i.test(own),
  formalOuter=/пальто|тренч|coat|trench/i.test(name)||/stockmann\.ru\/product\/5785764-kurtka-parka-strellson\/?$/i.test(path)||/парка/i.test(name)&&/поверх пиджака|делов[а-я]* стил|smart.casual/i.test(details),
  lightOuter=!padded&&(/ветровк|windbreaker|демисезонн|без утепл|неутеплен|легк[а-я]* (?:куртк|парка)/i.test(own)||p.weight==='light'),
  hood=/капюшон|hooded|hoodie|худи/i.test(name+' '+details)&&!/без капюшона|без капюшон|without hood/i.test(own),
  characterPrint=/smiley|peanuts|snoopy|looney tunes|мультяш|мультфильм|персонаж[а-я]* мульт|графическ[а-я]* принт|крупн[а-я]* (?:логотип|принт)|контрастн[а-я]* (?:логотип|принт)/i.test(own),
  graphic=characterPrint||p.print_scale==='bold'||p.pattern==='print'||p.characteristics?.patternIntensity==='strong';
 const facts={vest,knitVest,waistcoat,outerVest,padded,polo,shortSleeve,pocketReviewed,skate,cuff,sportBottom,streetBottom,technical,formalOuter,lightOuter,hood,characterPrint,graphic};
 editorialCache25.set(p,facts);return facts;
}
// Editorial 2.7: garment's own construction, separate from the model's outfit.
const REVIEW27=Object.freeze({
 'snowqueen.ru/product/dzhemper-polo-798974003':{sleeve:'short'},
 'snowqueen.ru/product/rubashka-s-korotkimi-rukavami-805449003':{sleeve:'short'},
 'superstep.ru/product/hh2281_316':{narrow:true},
 'superstep.ru/product/hh2281_p0y':{narrow:true},
 'superstep.ru/product/an872438611_2':{technical:true}
});
const memo27=new WeakMap();
function garment27(p){
 if(!p||typeof p!=='object')return {};
 if(memo27.has(p))return memo27.get(p);
 const key=String(p.url||'').replace(/^https?:\/\/(?:www\.)?/i,'').split(/[?#]/)[0].replace(/\/$/,'').toLowerCase(),review=REVIEW27[key]||{};
 const name=String(p.name||'').toLowerCase().replaceAll('ё','е'),own=ownDescription([p.name,p.material,typeof p.attributes==='object'?JSON.stringify(p.attributes):p.attributes,p.description].join(' '));
 const shirt=(/рубашк|оверш[её]рт|overshirt|\bshirt\b/.test(name)&&!/(?:t[- ]?shirt|sweatshirt|футболк)/.test(name))||p.subtype==='shirt';
 const polo=editorialFacts25(p).polo;
 const sleeve=review.sleeve||(/без рукав|sleeveless|рукав[а-я]*\s*:\s*нет/.test(own)?'none':/коротк[а-я]* рукав|рукав[а-я]*\s*[:–-]?\s*коротк|short[ -]?sleeve/.test(own)?'short':/длинн[а-я]* рукав|рукав[а-я]*\s*[:–-]?\s*длинн|long[ -]?sleeve/.test(own)?'long':['short','long','none'].includes(p.sleeve_length)?p.sleeve_length:'unknown');
 const overshirt=shirt&&/овер[ -]?ш[её]рт|overshirt|shirt jacket|рубашк[а-я]*[- ]куртк|куртк[а-я]*[- ]рубашк|рабоч[а-я]* рубашк/.test(own);
 const heavy=shirt&&(overshirt||p.weight==='heavy'||p.fabric_weight==='heavy'||/плотн[а-я]* (?:ткан|хлоп|трикотаж|материал|рубаш)|рубашк[а-я]* (?:из плотн|плотн)|тяжел[а-я]* ткан|фланел|вельвет|деним|джинсов|шерстян|твид|канвас|heavyweight|heavy fabric|thick fabric|flannel|corduroy|denim|tweed/.test(own)||/нагрудн[а-я]* карман[а-я]* с клапан|два накладн[а-я]* карман|накладн[а-я]* карман[а-я]* с клапан|boxy.fit/.test(own));
 const light=shirt&&!heavy&&(p.weight==='light'||p.fabric_weight==='light'||/тонк[а-я]* (?:ткан|хлоп|льн|материал|рубаш)|легк[а-я]* (?:ткан|хлоп|рубаш|материал|льн)|поплин|батист|вуаль|шелк|poplin|batiste|lightweight|fine cotton|thin fabric|dress shirt/.test(own));
 const crewDescription=/свитшот|\bsweatshirt\b/.test(own)&&!/худи|\bhoodie\b|hooded|капюшон/.test(own);
 const explicitHood=!/без капюшон|without (?:a )?hood|hoodless/.test(own)&&(/капюшон|hooded|\bhoodie\b|худи/.test(own)||!crewDescription&&['fixed','detachable'].includes(p.characteristics?.hood));
 const explicitCrew=/кругл[а-я]* (?:вырез|горловин)|crew[ -]?neck|v[- ]?образн|v[- ]?neck|треугольн[а-я]* вырез/.test(own)||['crew','v','open'].includes(p.neckline)||['crew','open'].includes(p.characteristics?.collarType);
 const hood=explicitHood||p.subtype==='hoodie'&&!explicitCrew&&!/свитшот|sweatshirt|без капюшон|without (?:a )?hood|hoodless/.test(name+' '+own);
 const raised=polo||p.subtype==='turtleneck'||p.neckline==='high'||['stand','zip-neck','roll','polo','spread','lapel','high'].includes(p.characteristics?.collarType)||/высок[а-я]* (?:горл|ворот)|стойк[а-я]* ворот|воротник[а-я]*[- ]стойк|под горло|водолаз|turtleneck|mock.neck|high.neck|half.zip|quarter.zip|горловин[а-я]* на молнии/.test(own);
 const open=!hood&&!raised&&(explicitCrew||p.subtype==='cardigan'&&!/молни|zip/.test(own)&&p.closure!=='zip');
 const result={review,shirt,polo,sleeve,overshirt,heavy,light,hood,raised,open,own};
 memo27.set(p,result);return result;
}
function insulatingLayer27(p){
 if(!p)return false;const f=garment27(p);
 if(['short','none'].includes(f.sleeve)||f.polo&&f.sleeve!=='long'||['blazer','waistcoat','knit_vest'].includes(p.subtype))return false;
 // Sparse hoodie listings can actually be sleeveless: require evidence of long sleeves or a warm fabric.
 if(p.category==='layer'&&['hoodie','sweatshirt'].includes(p.subtype)&&f.sleeve==='unknown'&&!/флис|футер|начес|трикотаж|хлопков[а-я]* ткан|fleece|french terry|sweatshirt fabric|манжет[а-я]* (?:на рукав|рукав)|ribbed cuffs/.test(f.own))return false;
 return p.subtype==='turtleneck'||p.category==='layer'&&(!f.shirt||f.overshirt&&f.heavy);
}
function layering27(items){
 const base=items.find(p=>p.category==='top'),layer=items.find(p=>p.category==='layer');
 if(!base||!layer)return true;
 const t=garment27(base),l=garment27(layer);
 if(l.sleeve==='short'||l.sleeve==='none'&&!['knit_vest','waistcoat'].includes(layer.subtype)||l.polo&&l.sleeve!=='long')return false;
 if(t.shirt&&layer.subtype==='blazer'){
  if(t.heavy||t.overshirt||t.sleeve==='short'||t.sleeve==='none'||l.hood||l.polo) return false;
 }else if(t.shirt){
  if(t.heavy||!t.light||t.overshirt||t.sleeve!=='long'||base.fit_profile==='oversize'||base.characteristics?.visualVolume==='roomy'&&layer.characteristics?.visualVolume==='close'||l.hood||l.raised||!l.open||layer.closure==='zip'||!['jumper','sweater','cardigan','sweatshirt','knit_vest','waistcoat'].includes(layer.subtype))return false;
 }
 if(l.overshirt&&!['tee','longsleeve','turtleneck'].includes(base.subtype))return false;
 return true;
}
function catalogSummary(p){const {type,color}=inspectProduct(p);return type?{category:type,color_family:color,colors:productColors(p,color)}:null;}

// Editorial 2.6. Strong garment nouns override inconsistent supplier category codes.
function titleRole26(name){
 const n=String(name||'').toLowerCase().replaceAll('ё','е').replace(/marc o(?:['’]|&apos;)?polo|polo ralph lauren|u\.?s\.? polo assn\.?|tommy jeans|guess jeans|iceberg jeans/gi,'');
 const nouns=/(?:^|[^а-яa-z])(куртк[а-я]*|пуховик[а-я]*|пальто|ветровк[а-я]*|бомбер[а-я]*|парка|плащ[а-я]*|тренч[а-я]*|дубленк[а-я]*|анорак[а-я]*|jacket|coat|bomber|windbreaker|parka|puffer|брюк[а-я]*|штан[а-я]*|джинсы|джинсов(?![а-я])|джоггер[а-я]*|чинос[а-я]*|pants|trousers|jeans|joggers|футболк[а-я]*|рубашк[а-я]*|лонгслив[а-я]*|поло|водолазк[а-я]*|майк[а-я]*|t-shirt|tee|shirt|polo|turtleneck|кардиган[а-я]*|джемпер[а-я]*|свитер[а-я]*|пуловер[а-я]*|толстовк[а-я]*|худи|свитшот[а-я]*|пиджак[а-я]*|sweater|jumper|pullover|hoodie|sweatshirt|cardigan|blazer|кроссовк[а-я]*|ботинк[а-я]*|кеды|туфл[а-я]*|лофер[а-я]*|sneakers|boots|shoes)(?=$|[^а-яa-z])/iu;
 const token=n.match(nouns)?.[1];if(!token)return null;
 return match(TYPES,token)||(/пуловер|pullover/.test(token)?'layer':null);
}
// Explicit audience evidence overrides an incorrectly tagged merchant feed. Never infer gender from the photograph.
function excludedAudience(p){
 if(!p||typeof p!=='object')return false;
 const name=String(p.name||p.title||p.displayName||'');
 const audience=[p.gender,p.audience,p.sex,p.targetGender,p.productCategory,p.categoryName,p.categoryPath].filter(Boolean).join(' ');
 const female=/(?:^|[^\p{L}])(?:women(?:'s|s)?|woman|female|ladies|женск\p{L}*|для женщин)(?!\p{L})/iu;
 const neutral=/(?:^|[^\p{L}])(?:unisex|унисекс|男女|men and women|women and men|мужчин и женщин|женщин и мужчин)(?!\p{L})/iu;
 if(female.test(name)&&!neutral.test(name))return true;
 if(female.test(audience)&&!neutral.test(audience)&&!/(?:^|[^\p{L}])(?:men(?:'s)?|male|мужск\p{L}*)(?!\p{L})/iu.test(audience))return true;
 try{const path=decodeURIComponent(new URL(p.url).pathname);if(/(?:^|\/)(?:women|woman|womens|female|zhenshchinam|zhenskaya|zhenskie)(?:\/|$)/i.test(path)&&!neutral.test(name+' '+audience))return true}catch{}
 return /(?:^|[^\p{L}])(?:girls?|boys?|kids|children|детск\p{L}*|для детей)(?!\p{L})/iu.test(name+' '+audience)&&!neutral.test(name);
}
function inspectProduct(p){if(excludedAudience(p))return {reason:"Не мужской и не унисекс ассортимент"};if(nonClothingProduct(p))return {reason:"Не одежда: аксессуары, бельё или сопутствующие товары"};if(!p||typeof p!=='object')return {reason:'Некорректная запись'};const n=String(p.name||'').toLowerCase().replaceAll('ё','е'),desc=String(p.description||'').toLowerCase().replaceAll('ё','е'),url=String(p.url||'').toLowerCase();let slug='', sections='';
try{const parts=decodeURIComponent(new URL(url).pathname).split('/').filter(Boolean);slug=(parts.pop()||'').replace(/[_-]/g,' ');sections=parts.reverse().join(' ')}catch{}const explicit=['top','layer','outer','bottom','shoe'].includes(p.category)?p.category:null;const ed=editorialFacts25(p),f27=garment27(p);const type=f27.overshirt?'layer':f27.polo&&f27.sleeve==='short'?'top':ed.knitVest||ed.waistcoat?'layer':ed.outerVest?'outer':ed.polo&&ed.shortSleeve&&/джемпер|свитер|knit|трикотаж/i.test(n)?'top':/^джинсов[а-я]* рубашк|^denim shirt/i.test(n)?'top':(explicit==='layer'&&/^(?:водолаз|turtleneck)/i.test(n)?'layer':titleRole26(n))||explicit||primaryType(n)||match(TYPES,n)||match(TYPES,String(p.productCategory||p.category||'').toLowerCase())||match(TYPES,slug)||match(TYPES,sections);const color=p.color_family||matchColor(p.color)||matchColor(Array.isArray(p.colors)?p.colors.join(' / '):'')||variantColours(p)[0]||matchColor(n)||matchColor(slug)||matchColor(desc.match(/(?:цвет|colou?r)\s*[:–-]\s*([^.;,\n]{1,60})/i)?.[1])||matchColor(String(p.attributes||'').match(/(?:^|;\s*)(?:цвет|colou?r)\s*:\s*([^;]{1,80})/iu)?.[1]);if(p.available===false)return {reason:'Нет в наличии'};if(String(p.currency||'RUB').toUpperCase()!=='RUB')return {reason:'Другая валюта'};if(!type||!['top','layer','outer','bottom','shoe'].includes(type))return {reason:'Не распознана категория или не одежда'};if(/шорт|shorts/i.test(n)||p.subtype==='shorts')return {reason:'Шорты'};return {type,color:color||'unknown'}}
// Extract only traits supported by product text or structured fields; unknown is not a negative.
// Text-only style passport. Unknown traits remain unknown; never infer measurements from a model's size.
function stylePassport(p,cat,sub){
 const clean=v=>String(v||'').replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|laquo|raquo|quot|amp);/gi,' ').replace(/ё/g,'е').toLowerCase();
 const name=clean(p.name),desc=clean(p.description).split(/(?:обмеры|размеры\s*(?:one size|xs|s|m|l|\d)|сочетайте|сочетать|носите\s+с|носить\s+с|комбинируйте|pair with|wear with|style with)/iu)[0],attrs=clean([p.attributes,p.fit,p.leg_shape,p.length,p.material,p.texture,p.weight,p.pattern,p.structure].map(v=>typeof v==='object'?JSON.stringify(v):v).join(' ')),text=name+' '+desc+' '+attrs;
 const find=rules=>rules.find(([,re])=>re.test(text))?.[0]||'unknown';
 const fitProfile=find([['oversize',/оверсайз|oversiz|boxy.fit|гиперобъем/iu],['relaxed',/свободн[а-я]*\s+(?:кро|силуэт|джинс|брюк|футбол|рубаш|свитер)|расслаблен|relaxed|loose.fit|baggy|багги|широк[а-я]*\s+(?:джинс|брюк|силуэт|кро)|объемн[а-я]*\s+силуэт|wide.leg/iu],['fitted',/притален|прилегающ|облегающ|slim.fit|skinny|fitted/iu],['regular',/прям[а-я]*\s+(?:кро[йя]|силуэт|джинс|брюк)|стандартн[а-я]*\s+кро[йя]|regular.fit|straight.fit|straight.leg|классическ[а-я]*\s+кро[йя]/iu]]);
 const hemLength=find([['cropped',/укорочен|cropped|crop.fit|коротк[а-я]*\s+(?:силуэт|длина|куртк)/iu],['long',/удлинен|longline|elongated|длинн[а-я]*\s+(?:силуэт|куртк|пальто)|длина\s+ниже\s+бедра/iu],['regular',/стандартн[а-я]*\s+длин|regular.length/iu]]);
 const legProfile=cat==='bottom'?find([['wide',/wide.leg|baggy|багги|широк[а-я]*\s+(?:джинс|брюк|штанин|кро[йя])|объемн[а-я]*\s+силуэт|palazzo/iu],['tapered',/заужен|tapered|carrot.fit/iu],['straight',/прям[а-я]*\s+(?:джинс|брюк|кро[йя]|силуэт|штанин)|straight/iu],['relaxed',/свободн|расслаблен|relaxed|loose.fit/iu],['flared',/клеш|flared|bootcut/iu]]):'unknown';
 const shoulder=cat==='top'||cat==='layer'||cat==='outer'?find([['structured',/укреплен[а-я]*\s+(?:лини[а-я]*\s+)?плеч|подплечник|padded.shoulder|structured.shoulder/iu],['dropped',/спущенн[а-я]*\s+(?:лини[а-я]*\s+)?плеч|приспущенн[а-я]*\s+(?:лини[а-я]*\s+)?плеч|dropped.shoulder/iu],['wide',/широк[а-я]*\s+плеч|exaggerated.shoulder/iu]]):'unknown';
 const surface=find([['shine',/атлас|сатин|лакирован|металлизирован|глянцев|satin|patent.leather|metallic/iu],['rough',/крупн[а-я]*\s+вязк|букле|вельвет|замш|фактурн|рельефн|в рубчик|текстурн|suede|ribbed|corduroy|boucle|chunky.knit/iu],['smooth',/гладк[а-я]*\s+(?:ткан|кож|фактур)|smooth.fabric|smooth.leather/iu]]);
 const fabricWeight=find([['heavy',/плотн[а-я]*\s+(?:ткан|хлоп|деним|джерси|трикотаж)|тяжел[а-я]*\s+(?:ткан|деним)|heavyweight|chunky.knit|пуховик|на\s+пуху/iu],['light',/тонк[а-я]*\s+(?:ткан|трикотаж|вязк)|легк[а-я]*\s+(?:ткан|хлоп|лен|трикотаж)|воздушн|lightweight/iu]]);
 const shoeShape=cat==='shoe'?find([['chunky',/массивн[а-я]*\s+(?:подошв|силуэт|форм)|объемн[а-я]*\s+подошв|тракторн[а-я]*\s+подошв|chunky|lug.sole|platform.sole|платформ/iu],['sleek',/зауженн[а-я]*\s+мыс|остр[а-я]*\s+мыс|тонк[а-я]*\s+подошв|узк[а-я]*\s+силуэт|slim.sole|pointed.toe|sleek/iu],['balanced',/кругл[а-я]*\s+мыс|скруглен[а-я]*\s+мыс|round.toe/iu]]):'unknown';
 const printScale=find([['bold',/крупн[а-я]*\s+(?:принт|рисунок|рисунк|логотип|клетк)|контрастн[а-я]*\s+(?:полос|рисунок|рисунк|принт)|графическ[а-я]*\s+принт|анималистич|all.over.print|bold.print|graphic.print/iu],['subtle',/тонк[а-я]*\s+полоск|мелк[а-я]*\s+(?:клетк|рисунок)|небольш[а-я]*\s+(?:логотип|вышивк)|pinstripe|micro.check/iu]]);
 const accent=find([['high',/асимметр|деконструк|архитектур[а-я]*\s+(?:кро|силуэт|склад)|фигурн[а-я]*\s+рукав|двойн[а-я]*\s+рукав|формообразующ[а-я]*\s+склад|микрокристалл|из двух видов ткани|брюки-гибрид|авторск[а-я]*\s+принт|statement|скульптур/iu],['medium',/контрастн[а-я]*\s+(?:вставк|кант|полос)|крупн[а-я]*\s+логотип|декоративн[а-я]*\s+детал|графическ[а-я]*\s+принт/iu],['low',/однотон|лаконичн[а-я]*\s+(?:кро[йя]|силуэт)|без принт|solid.color|minimalist.design/iu]]);
 const colorText=clean([p.color,p.color_family,p.name,Array.isArray(p.colors)?p.colors.join(' '):''].join(' '));
 const tone=/бордов|бордо|винн|burgundy|oxblood|пыльн|приглуш|muted|dusty|пастель|pastel|оливков|хаки/.test(colorText)?'muted':/ярк|неонов|насыщенн|electric|neon|bright/.test(colorText)?'vivid':'unknown';
 const temperature=/молочн|слонов[а-я]*\s+кост|кремов|песочн|карамель|кофейн|шоколад|camel|cream|ivory|warm.beige/.test(colorText)?'warm':/холодн|стальн|серебрист|ледян|icy|cool.gray/.test(colorText)?'cool':'unknown';
 return {fit_profile:fitProfile,hem_length:hemLength,leg_profile:legProfile,shoulder_profile:shoulder,surface_profile:surface,fabric_weight:fabricWeight,shoe_shape:shoeShape,print_scale:printScale,accent_level:accent,color_tone:tone,color_temperature:temperature,style_evidence:'text'};
}
function garmentTraits(p,cat,sub){
const clean=x=>String(x||"").replace(/<[^>]*>/g," ").replace(/&nbsp;|&#160;/g," ").replace(/ё/g,"е").toLowerCase();
const name=clean(p.name),details=clean([p.description,p.material,p.fit,p.leg_shape,p.length,p.texture,p.weight,p.neckline,p.sleeve_length,p.attributes].map(x=>typeof x==="object"?JSON.stringify(x):x||"").join(" ")),t=name+" "+details;
const fit=p.fit&&p.fit!=="unknown"?p.fit:match([["wide","(?:широк|свободн|оверсайз|oversiz|wide.leg|relaxed.fit|loose.fit)"],["fitted","притален|облега|slim.fit|skinny|fitted"],["straight","прям[а-я]* (?:кро[йя]|силуэт|штанин)|straight.fit|straight.leg"]],t)||"unknown";
const leg_shape=cat==="bottom"?(p.leg_shape||match([["tapered","заужен[а-я]* (?:книзу|низ|штанин|кро[йя])|сужа[а-я]* к низу|tapered|carrot.fit"],["wide","широк[а-я]* (?:штанин|брюк|крой)|wide.leg|palazzo"],["straight","прям[а-я]* (?:штанин|кро[йя]|силуэт)|straight.leg"],["skinny","skinny|облегающ[а-я]* штанин"],["flared","клеш|flared|bootcut"]],t)||"unknown"):"unknown";
const length=p.length||match([["short","укорочен|коротк[а-я]* (?:куртк|силуэт|длин)|cropped|short.length"],["long","удлинен|длинн[а-я]* (?:куртк|пальто|силуэт)|longline|full.length"]],t)||"unknown";
const material_family=p.material_family||match([["denim","деним|джинсов|denim"],["leather","замш|suede|натуральн[а-я]* кож|искусственн[а-я]* кож|экокож|кожан|leather"],["wool","шерст|мохер|альпак|кашемир|меринос|wool|cashmere|merino"],["linen","льнян|(?:^|[^а-я])(?:лен|льна|льном)(?:$|[^а-я])|linen"],["cotton","хлоп|хб|cotton"],["synthetic","полиэстер|нейлон|полиамид|polyester|nylon"]],clean(p.material)||t)|| (sub==="denim"?"denim":"unknown");
const texture=p.texture||match([["textured","крупн[а-я]* вязк|фактурн|рельефн|в рубчик|косами|ribbed|cable.knit|chunky.knit|boucle|букле|вельвет|corduroy"],["smooth","гладк[а-я]* ткан|гладк[а-я]* фактур|smooth.fabric"]],t)||"unknown";
const weight=p.weight||match([["heavy","плотн[а-я]* (?:ткан|хлоп|деним|трикотаж)|тяжел[а-я]* ткан|heavyweight|heavy.weight|dense.fabric"],["light","легк[а-я]* (?:ткан|хлоп|лен|трикотаж)|тонк[а-я]* (?:ткан|трикотаж)|lightweight|light.weight"]],t)||"unknown";
const neckline=p.neckline&&p.neckline!=="unknown"?p.neckline:match([["high","высок[а-я]* (?:горл|ворот)|стойк[а-я]* ворот|ворот[а-я]*[ -]стойк|с горлом|под горло|high.neck|mock.neck|turtleneck|roll.neck"],["v","v[- ]?образн|v.neck"],["crew","кругл[а-я]* вырез|crew.neck"],["open","открыт[а-я]* ворот|open.collar"]],t)||"unknown";
const sleeve_length=p.sleeve_length&&p.sleeve_length!=="unknown"?p.sleeve_length:match([["long","длинн[а-я]* рукав|long.sleeve"],["short","коротк[а-я]* рукав|рукав[а-я]*\\s*:\\s*коротк|short.sleeve"],["none","без рукав|sleeveless"]],t)||"unknown";
const rise=cat==="bottom"?(p.rise||match([["high","высок[а-я]* посадк|посадка\\s*:\\s*высок|rise\\s*:\\s*high|high.rise"],["mid","средн[а-я]* посадк|посадка\\s*:\\s*средн|rise\\s*:\\s*mid|mid.rise"],["low","низк[а-я]* посадк|посадка\\s*:\\s*низк|rise\\s*:\\s*low|low.rise"]],t)||"unknown"):"unknown";
const pockets=cat==="bottom"?(p.pockets||(/карго|cargo|много карман|множеств[а-я]* карман|накладн[а-я]* карман|карманы\s*:\s*накладн|utility.pocket|multiple.pocket/i.test(t)?"utility":/\b(?:five|5)[ -]pocket|пять карман|5 карман/.test(t)?"five":"unknown")):"unknown";
const pattern=p.pattern||match([["stripe","полоск|striped|pinstripe"],["check","клетк|checked|plaid"],["print","принт|рисунок|рисунк|графич[а-я]* узор|graphic.print"],["solid","однотон|solid.colou?r"]],t)||"unknown";
const structure=p.structure||(/структурн[а-я]* (?:кро[йя]|силуэт|куртк)|держит форму|structured|жестк[а-я]* форм/.test(t)?"structured":"unknown");
const warmth=/без утепл|неутеплен|uninsulated|not insulated|without insulation/.test(name+' '+clean(p.description))?'unknown':p.warmth||(/утеплен|на пуху|пуховик|fleece.lined|insulated|down.filled|термоизоляц/.test(t)?"warm":"unknown");
// Prefer evidence about this item, not styling suggestions about other garments.
const own=name+" "+clean([p.attributes,p.closure,p.sleeve_length,p.neckline].map(x=>typeof x==="object"?JSON.stringify(x):x||"").join(" "))+" "+clean(p.description).split(/(?:сочетайте|сочетать|носите|носить|комбинируйте|style with|pair with|wear with)/iu)[0];
const closure=cat==="layer"&&/(?:на молнии|с молнией|застежк[а-я]*\s*(?:на\s*)?молни|молния|(?:^|[^a-z])(?:zip|zipper|zipped|half.zip|quarter.zip)(?:$|[^a-z]))/iu.test(own)?"zip":p.closure||"unknown";
const standalone=cat==="layer"&&(["sweater","jumper","layer"].includes(sub)&&sleeve_length==="short"||neckline==="high"&&closure!=="zip");
const athletic_bottom=cat==="bottom"&&(sub==="jogger"||/(?:спортивн[а-я]*\s+(?:брюк|штан)|(?:брюк|штан)[а-я]*\s+спортивн|джоггер|sweatpants|sweat.pants|track.pants|joggers|athletic.pants|training.pants)/iu.test(own));
const athletic_top=cat==="top"||cat==="layer"?["tee","longsleeve","hoodie","sweatshirt"].includes(sub)||closure==="zip"||/(?:олимпийк|спортивн[а-я]*\s+(?:кофт|джемпер|толстовк)|track.jacket|sportswear)/iu.test(own):false;
// Distinctive construction needs space: do not hide or compress these upper garments.
const designerBrand=productStore(p)==="chernimcherno.com";
const construction=own.split(/обмеры|размеры\s*(?:one size|xs|s|m|l|\d)|состав\s*:/iu)[0];
const unusualStructure=/(?:асимметр|деконструк|архитектур[а-я]*\s+(?:кро|силуэт|склад)|скульптур|гиперобъем|гиперобъ[её]м|(?:укреплен|расширен|акцентир|увеличен|спущен|приспущен|выражен)[а-я]*\s+(?:лини[а-я]*\s+)?плеч|широк[а-я]*\s+(?:лини[а-я]*\s+)?(?:плеч|рукав|манжет)|(?:объемн|фигурн|формообразующ|двойн|дизайнерск|необычн|заведенн)[а-я]*\s+рукав|рукав[а-я]*\s+(?:с\s+)?(?:глубок[а-я]*\s+)?(?:формообразующ|объемн|фигурн|двойн)|эффект[а-я]*\s+двойн[а-я]*\s+рукав|декоративн[а-я]*\s+(?:фигурн[а-я]*\s+кант|составн[а-я]*\s+.*планк)|statement.sleeve|balloon.sleeve|wide.sleeve|double.sleeve|padded.shoulder|exaggerated.shoulder|dropped.shoulder|architectural.cut)/iu.test(construction);
const designerShirt=designerBrand&&cat==="top"&&sub==="shirt";
const fittedClassic=/(?:классическ[а-я]*\s+рубашк|прилегающ[а-я]*\s+кро|притален|slim.fit|fitted)/iu.test(construction);
const no_overlayer=(cat==="top"||cat==="layer")&&(unusualStructure&&(designerBrand||sub==="shirt")||designerShirt&&!fittedClassic);
const designer_statement=designerBrand&& (no_overlayer||/(?:брюки-гибрид|эффектн[а-я]*\s+архитектур|россып[а-я]*\s+микрокристалл|из двух видов ткани|авторск[а-я]*\s+принт|контрастн[а-я]*\s+(?:фигурн[а-я]*\s+кант|полос)|двуцветн[а-я]*\s+контрастн[а-я]*\s+кант)/iu.test(construction));
return {fit,leg_shape,length,material_family,texture,weight,neckline,sleeve_length,rise,pockets,pattern,structure,warmth,closure,standalone,athletic_bottom,athletic_top,no_overlayer,designer_statement,...stylePassport(p,cat,sub)};
}
// LIMÉ encodes the selected colour variant after the article ID. Ignore links to other variants.
const limeColours={cernyi:'black',chernyi:'black',belyi:'white',molocnyi:'white',kremovyi:'white',seryi:'gray',koricnevyi:'brown',tabacnyi:'brown',bezevyi:'beige',sinii:'blue',goluboi:'blue',indigo:'blue',zelenyi:'green',olivkovyi:'olive',xaki:'olive',krasnyi:'red',vinnyi:'red',granatovyi:'red',rozovyi:'pink',purpurnyi:'purple',fioletovyi:'purple',zeltyi:'yellow',oranzevyi:'orange',terrakotovyi:'orange'};
function variantColours(p){
 if(p.color||p.colors?.length||p.color_family&&p.color_family!=='unknown'||!/^https?:\/\/(?:www\.)?limestore\.com\//i.test(p.url))return [];
 const suffix=String(p.url).split(/[?#]/)[0].split('/').filter(Boolean).pop()?.toLowerCase().match(/^[0-9_-]+_([a-z_]+)$/)?.[1];
 if(!suffix)return [];
 if(suffix==='cvet_slonovoi_kosti')return ['white'];
 if(/^(?:temno|cernilnyi)_sinii(?:_|$)/.test(suffix))return ['navy'];
 return [...new Set(suffix.split('_').map(k=>Object.hasOwn(limeColours,k)?limeColours[k]:null).filter(Boolean))]
}
function productColors(p,fallback){
// Multiple colours are counted only from an explicit colour field, not arbitrary product descriptions.
const raw=Array.isArray(p.colors)?p.colors.join(" / "):String(p.color||"");const found=new Set();
for(const part of raw.split(/[/,;|+]|(?:\s+(?:и|and)\s+)|\s*[-–]\s*(?=бел|черн|красн|син|зелен|желт|black|white|red|blue|green)/iu)){const c=matchColor(part);if(c)found.add(c)}
for(const c of variantColours(p))found.add(c);if(fallback&&fallback!=='unknown')found.add(fallback);return [...found]
}
// Detect explicitly narrow/tapered jeans for contextual ranking, not catalog exclusion.
function narrowJeans(p){
 if(!p||typeof p!=='object')return false;
 const clean=v=>String(v||'').toLowerCase().replace(/ё/g,'е').replace(/<[^>]*>/g,' ');
 let slug='';try{slug=decodeURIComponent(new URL(p.url).pathname).replace(/[_-]/g,' ')}catch{}
 const name=clean(p.name),detail=clean([p.description,p.attributes,p.fit,p.leg_shape,p.productCategory].map(v=>typeof v==='object'?JSON.stringify(v):v).join(' ')).split(/(?:сочетайте|сочетать|носите|носить|pair with|wear with|style with)/iu)[0];
 const type=p.category||inspectProduct(p).type;
 if(type!=='bottom')return false;
 if(p.subtype!=='denim'&&!/джинс|(?:^|[^a-z])jeans(?:$|[^a-z])|dzhins/i.test(name+' '+slug+' '+clean(p.productCategory)))return false;
 const narrow=/(?:заужен|сужа[а-я]*\s+(?:книзу|к\s+низу)|облегающ[а-я]*\s+(?:кро[йя]|силуэт|штанин)|(?:^|[^a-z])(?:skinny|tapered|taper|slim(?:[ -]?fit)?)(?:$|[^a-z])|(?:^|[^а-я])слим(?:$|[^а-я]))/iu;
 return narrow.test(name)||narrow.test(detail)||narrow.test(slug);
}
// Product intelligence 2.1: only own garment evidence; unknown stays unknown.
const STYLIST_ENGINE_VERSION='2.9.0';
function productCharacteristics(p,cat,sub,traits={}){
 const text=v=>String(v??'').replace(/<[^>]*>/g,' ').toLowerCase().replaceAll('ё','е');
 const name=text(p.name), attrs=text(typeof p.attributes==='object'?JSON.stringify(p.attributes):p.attributes);
 // Descriptions sometimes list a whole styled look. Stop before recommendations/model details.
 const own=ownDescription(p.description).split(/(?:в образе|на модели также|образ дополнен|на фото также|дополните образ|в сочетании с|сочетать с|комбинировать с|носить с|комплект на модели)/iu)[0];
 const fields=[name,attrs,text([p.fit,p.leg_shape,p.leg_profile,p.fit_profile,p.neckline,p.material,p.pattern,p.closure].filter(Boolean).join(' ')),own];
 function evidence(rules){for(let i=0;i<fields.length;i++){for(const [value,re] of rules){if(re.test(fields[i]))return {value,source:['title','attributes','structured','description'][i]}}}return {value:'unknown',source:'unknown'}}
 const leg=cat==='bottom'?evidence([['tapered',/заужен|сужа[а-я]*\s+книзу|tapered|carrot/iu],['skinny',/skinny|скинни|облегающ[а-я]*\s+(?:кро|штанин)/iu],['slim',/slim(?:[ -]?fit)?|(?:^|[^а-я])слим(?:$|[^а-я])/iu],['flared',/клеш|bootcut|flared/iu],['wide',/wide(?:[ -]leg)?|baggy|багги|широк[а-я]*\s+(?:[а-я]+\s+){0,2}(?:штанин|кро|джинс|брюк|силуэт)|палаццо/iu],['straight',/straight|прям[а-я]*\s+(?:штанин|кро|джинс|брюк|силуэт)/iu],['relaxed',/relaxed|loose[ -]fit|свободн[а-я]*\s+(?:кро|джинс|брюк|силуэт)/iu],['regular',/regular(?:[ -]fit)?|стандартн[а-я]*\s+кро/iu]]):{value:'unknown',source:'unknown'};
 if(cat==='bottom'&&sub==='denim'&&leg.value==='unknown'&&narrowJeans(p)){leg.value='tapered';leg.source='catalog-fit'}
 const hood=['top','layer','outer'].includes(cat)?evidence([['none',/без\s+капюшон|hoodless|no.hood/iu],['detachable',/съемн[а-я]*\s+капюшон|detachable.hood/iu],['fixed',/с\s+капюшон|капюшон[а-я]*\s+(?:на|со|с\s|регулиру)|hooded|(?:^|[^a-z])hoodie(?:$|[^a-z])/iu]]):{value:'unknown',source:'unknown'};
 if(hood.value==='unknown'&&sub==='hoodie'){hood.value='fixed';hood.source='subtype'}
 const details=evidence([['contrast_panels',/контрастн[а-я]*\s+(?:рукав|вставк|панел)|рукав[а-я]*\s+(?:другого цвета|контрастн)|color.block|contrast.sleeve/iu],['distressed',/рван[а-я]*|эффект[а-я]*\s+(?:потертост|разрушен)|distressed|ripped/iu],['embellished',/заклепк|страз|пайетк|studs|rhinestone/iu],['bold_graphic',/крупн[а-я]*\s+(?:принт|логотип)|graphic.print|large.logo/iu],['plain',/однотон|без\s+(?:принта|логотипа)|solid.color/iu]]);
 const finish=evidence([['washed',/винтажн[а-я]*\s+(?:эффект|стирк)|варен[а-я]*\s+деним|washed|acid.wash|потертост/iu],['clean',/без\s+потертост|однотон|clean.finish|raw.denim/iu]]);
 const cuff=cat==='bottom'?evidence([['elastic',/манжет[а-я]*\s+(?:на резинк|по низу)|резинк[а-я]*\s+(?:внизу|по низу)|elastic.cuff|cuffed.hem/iu],['open',/без манжет|открыт[а-я]*\s+низ|open.hem/iu]]):{value:'unknown',source:'unknown'};
 const construction=evidence([['double_breasted',/двубортн|double.breasted/iu],['single_breasted',/однобортн|single.breasted/iu],['puffer',/пуховик|стеган[а-я]*\s+куртк|puffer|down.jacket/iu],['bomber',/бомбер|bomber/iu]]);
 const collar=evidence([['high',/ворот[а-я]*[ -]стойк|высок[а-я]*\s+(?:ворот|горл)|водолаз|turtleneck|mock.neck/iu],['spread',/отложн[а-я]*\s+ворот|spread.collar/iu],['v',/v[- ]?образн|v.neck/iu],['crew',/кругл[а-я]*\s+вырез|crew.neck/iu]]);
 const shade=evidence([['milk',/молочн|экрю|экру|айвори|ivory|off.white|cream/iu],['light',/светл[а-я]*\s+(?:сер|беж|голуб|син)|light.gray|light.blue/iu],['dark',/темн[а-я]*\s+(?:сер|син|корич)|графит|charcoal|dark.blue|navy/iu]]);
 const role=cat==='bottom'?(sub==='jogger'?'sport':sub==='denim'?'denim':sub==='tailored'||/чинос|chino|стрелк|защип|костюмн/.test(name+' '+own)?'tailored':'casual'):cat==='layer'?(sub==='blazer'?'tailored':['cardigan','jumper','sweater'].includes(sub)?'knit':'casual'):cat==='outer'?'outer':cat==='top'?'base':cat;
 const values={leg,hood,details,finish,cuff,construction,collar,shade}; const visual=trustedVisual({...p,category:cat,color_family:inspectProduct(p).color});
 const dna=styleDNA22(p,cat,sub,traits,{leg,hood,details,finish,construction,collar,shade},visual);
 const a23=productIntelligence23(p,cat,sub,traits,{...dna,shape:leg.value,hood:hood.value},visual);
 return {version:STYLIST_ENGINE_VERSION,role,shape:leg.value,hood:hood.value,details:details.value,finish:finish.value,cuff:cuff.value,construction:construction.value,collar:collar.value,shade:shade.value,fit:traits.fit_profile||'unknown',material:traits.material_family||'unknown',weight:traits.fabric_weight!=='unknown'&&traits.fabric_weight||traits.weight||'unknown',evidence:Object.fromEntries(Object.entries(values).map(([k,v])=>[k,v.source])),visualColor:visual?'verified-signal':'unknown',...dna,...a23,...productIntelligence24(p,cat,sub,traits,{...dna,...a23,material:traits.material_family})};
}
// Product DNA 2.2. No brand/age proxies; never infer thickness or motif
// from a photograph of the whole model. All unknowns remain neutral.
function styleDNA22(p,cat,sub,traits,previous,visual){
 const clean=v=>String(v??'').replace(/<[^>]*>/g,' ').toLowerCase().replaceAll('ё','е');
 const name=clean(p.name), attrs=clean(typeof p.attributes==='object'?JSON.stringify(p.attributes):p.attributes);
 const desc=ownDescription(p.description), fields=[name,attrs,desc];
 const detect=(rules)=>{for(let i=0;i<fields.length;i++)for(const [value,re] of rules)if(re.test(fields[i]))return {value,source:['title','attributes','description'][i]};return {value:'unknown',source:'unknown'}};
 const volume=detect([['roomy',/оверсайз|oversiz|boxy|спущенн[а-я]* (?:лини[а-я]* )?плеч|объемн[а-я]* (?:кро|силуэт)|свободн[а-я]* (?:кро|силуэт)|relaxed.fit|loose.fit/iu],['close',/полуприлегающ|притален|облегающ|прилегающ|slim.fit|fitted/iu],['regular',/прям[а-я]* (?:кро|силуэт)|regular.fit|straight.fit/iu]]);
 if(volume.value==='unknown'&&['oversize','relaxed','fitted','regular'].includes(traits.fit_profile)){volume.value=({oversize:'roomy',relaxed:'roomy',fitted:'close',regular:'regular'})[traits.fit_profile];volume.source='structured'}
 const knitDensity=cat==='layer'?detect([['fine',/тонк[а-я]* (?:вязк|трикотаж|шерст|джемпер|свитер)|тонковязан|fine.knit|fine.gauge|легк[а-я]* трикотаж/iu],['chunky',/крупн[а-я]* вязк|толст[а-я]* (?:вязк|пряж)|плотн[а-я]* трикотаж|chunky.knit|heavy.knit|плотн[а-я]* вязк/iu]]):{value:'unknown',source:'unknown'};
 if(knitDensity.value==='unknown'&&cat==='layer'&&['jumper','sweater','cardigan'].includes(sub)&&['heavy','light'].includes(traits.fabric_weight)){knitDensity.value=traits.fabric_weight==='heavy'?'chunky':'fine';knitDensity.source='structured'}
 const motif=detect([['solid',/однотон|без\s+(?:принта|рисунка|логотипа)|solid.color/iu],['character',/смешарик|персонаж[а-я]* (?:мульт|анимац)|cartoon|character.print/iu],['graphic',/принт[а-я]*|надпис[ьи]|графическ[а-я]* (?:рисунок|узор)|graphic.print|large.logo/iu],['check',/клетк|клетчат|plaid|tartan|checked/iu],['stripe',/полоск|pinstripe|striped/iu],['jacquard',/жаккард|jacquard/iu],['texture',/ромбовидн[а-я]* узор|косами|аранов|в рубчик|cable.knit/iu]]);
 if(motif.value==='unknown'&&['solid','stripe','check','print'].includes(traits.pattern)){motif.value=traits.pattern==='print'?'graphic':traits.pattern;motif.source='structured'}
 const edge=detect([['raw',/необработан[а-я]* (?:кра[йеяю][а-я]*|низ|срез)|raw.hem|raw.edge|frayed.hem/iu],['finished',/обработан[а-я]* (?:кра[йеяю][а-я]*|срез)|finished.hem/iu]]);
 const surface=detect([['fur',/экомех|искусственн[а-я]* мех|куртк[а-я]* из меха|faux.fur|teddy.fur/iu],['corduroy',/вельвет|corduroy/iu],['fleece',/флис|fleece/iu],['leather',/экокож|кожан|leather/iu],['suede',/замш|suede/iu]]);
 // Lining does not establish the external fabric.
 if(surface.value==='fur'&&!/экомех|(?:куртк|пальто|шуб)[а-я]*\s+из (?:искусственного )?меха|faux.fur (?:coat|jacket)/iu.test(name+' '+desc)){surface.value='unknown';surface.source='unknown'}
 const neck=detect([['roll',/водолаз|ворот[а-я]* (?:с отворотом|гольф)|turtleneck|roll.neck/iu],['stand',/ворот[а-я]*[ -]стойк|стойк[а-я]* ворот|stand.collar|mock.neck/iu],['high',/высок[а-я]* (?:горл|ворот)|high.neck/iu],['spread',/отложн[а-я]* ворот|spread.collar|лацкан|lapel/iu],['open',/v[- ]?образн|v.neck|открыт[а-я]* горловин/iu],['crew',/кругл[а-я]* (?:вырез|горловин)|crew.neck/iu]]);
 if(neck.value==='unknown'){const k=previous.collar.value;const n=traits.neckline;neck.value=({high:'high',spread:'spread',v:'open',crew:'crew',open:'open'})[k]||({high:'high',v:'open',crew:'crew',open:'open'})[n]||'unknown';if(neck.value!=='unknown')neck.source='structured'}
 const color=inspectProduct(p).color;const shade=previous.shade.value;
 let luminance=visual?visual.lightness:null;
 if(luminance===null){if(shade==='light'||shade==='milk'||color==='white')luminance=.85;else if(shade==='dark'||['black','navy'].includes(color))luminance=.2;else if(color==='beige')luminance=.7}
 const colors=productColors(p,color);
 const explicitMulti=colors.length>=3||/многоцвет|разноцвет|multicolou?r|colorful/iu.test(name+' '+clean(p.color)+' '+desc);
 const multicolor=explicitMulti?'yes':motif.value==='solid'?'no':'unknown';
 const bold=motif.value==='character'||(motif.value==='graphic'&&(traits.print_scale==='bold'||explicitMulti))||explicitMulti&&['jacquard','check','graphic'].includes(motif.value);
 const accent=bold?'strong':traits.accent_level==='high'||edge.value==='raw'||surface.value==='fur'||previous.details.value==='contrast_panels'?'strong':['check','stripe','jacquard','graphic'].includes(motif.value)||traits.accent_level==='medium'?'moderate':motif.value==='solid'?'quiet':'unknown';
 const scores={contemporary:0,traditional:0,streetwear:0,quiet_luxury:0,utility:0,designer:0};
 if(volume.value==='roomy')scores.contemporary+=3;
 if(volume.value==='close')scores.traditional+=3;
 if(previous.leg.value==='wide'||previous.leg.value==='relaxed')scores.contemporary+=3;
 if(previous.leg.value==='slim'||previous.leg.value==='tapered')scores.traditional+=2;
 if(edge.value==='raw'){scores.contemporary+=2;scores.designer+=3}
 if(['coat','tailored','blazer','cardigan','leather_shoe'].includes(sub))scores.traditional+=1;
 if(knitDensity.value==='fine'){scores.traditional+=2;scores.quiet_luxury+=2}
 if(knitDensity.value==='chunky'){scores.contemporary+=2;scores.quiet_luxury+=1}
 if(['hoodie','jogger','sweatshirt','sneaker'].includes(sub)){scores.streetwear+=3;scores.contemporary+=1}
 if(previous.construction.value==='puffer'){scores.streetwear+=1;scores.utility+=1}
 if(/водоотталкивающ|мембран|рипстоп|softshell|ripstop|карго/iu.test(name+' '+desc))scores.utility+=2;
 if(surface.value==='fur'){scores.designer+=3;scores.streetwear+=1}
 if(bold){scores.streetwear+=2;scores.designer+=2}
 if(/кашемир|меринос|cashmere|merino/iu.test(name+' '+attrs+' '+desc)&&!bold)scores.quiet_luxury+=2;
 if(previous.details.value==='contrast_panels')scores.designer+=2;
 if(traits.accent_level==='high')scores.designer+=2;
 if(/классическ[а-я]* (?:кро|силуэт|бомбер)|traditional.fit/iu.test(name+' '+desc))scores.traditional+=2;
 const directions=Object.keys(scores).filter(k=>scores[k]>=2).sort((a,b)=>scores[b]-scores[a]);
 return {styleDNA:directions,dnaScores:scores,volume:volume.value,knitDensity:knitDensity.value,motif:motif.value,edge:edge.value,surface:surface.value,neckShape:neck.value,multicolor,visualAccent:accent,luminance,visualScope:visual?(visual.method==='pose-region'?'garment-region-color':'isolated-garment'):'text-only',evidence22:{volume:volume.source,knitDensity:knitDensity.source,motif:motif.source,edge:edge.source,surface:surface.source,neckShape:neck.source,luminance:visual?'validated-image-region':luminance===null?'unknown':'color-family-estimate'}};
}
// Product Intelligence 2.3: garment-level roles, not brand or model-age proxies.
function productIntelligence23(p,cat,sub,traits,a,visual){
 const name=String(p.name||'').toLowerCase().replaceAll('ё','е'),own=ownDescription(p.description),t=name+' '+own+' '+String(typeof p.attributes==='object'?JSON.stringify(p.attributes):p.attributes||'').toLowerCase();
 const color=inspectProduct(p).color, neutral=['white','black','gray','navy','beige','brown','olive'].includes(color);
 const construction=/трансформируем|съемн[а-я]* (?:манжет|воротник)|асимметр|деконструк|архитектур|двойн[а-я]* (?:рукав|манжет)|акцентн[а-я]* детал|statement.sleeve/.test(t);
 const trim=/с кантом|контрастн[а-я]* (?:кант|окантов|вставк|рукав)|contrast.trim|ringer.tee/.test(t);
 const rockBottom=cat==='bottom'&&sub==='denim'&&/рван[а-я]*|заклепк|distressed|ripped|studs/.test(t);
 const rockOuter=cat==='outer'&&(/варен[а-я]*|washed|acid.wash|мехов[а-я]* воротник/.test(t)&&/бомбер|кож|bomber|leather/.test(t)||a.surface==='leather'&&/бомбер|bomber/.test(t));
 const vivid=traits.color_tone==='vivid'||['orange','yellow','pink','purple','red','green'].includes(color)&&traits.color_tone!=='muted';
 const polo=cat==='layer'&&(/(?:джемпер|свитер|кардиган)[ -]поло|polo.collar|воротник[а-я]* поло/.test(t)||a.neckShape==='spread');
 let neckShape=polo?'polo':a.neckShape;
 if(neckShape==='unknown'&&sub==='shirt')neckShape='spread';
 if(neckShape==='unknown'&&sub==='tee')neckShape='crew';
 if(neckShape==='unknown'&&sub==='turtleneck')neckShape='roll';
 if(neckShape==='unknown'&&a.hood==='fixed')neckShape='hood';
 const character=construction||rockBottom||rockOuter||a.motif==='character';
 const accent=character||trim||a.visualAccent==='strong'||vivid||a.visualAccent==='moderate';
 const basic=cat==='top'&&['tee','longsleeve'].includes(sub)&&!accent;
 const role=character?'character':accent?'accent':basic?'base':cat==='top'&&['shirt','polo','turtleneck'].includes(sub)?'standalone':cat==='layer'||cat==='outer'?'standalone':'base';
 const dns={modern_minimalism:0,relaxed_casual:0,quiet_luxury:0,classic_smart:0,streetwear:0,rock_grunge:0,workwear:0,gorpcore:0,athleisure:0,avant_garde:0};
 if(neutral&&!accent)dns.modern_minimalism+=2;
 if(a.volume==='roomy'||['wide','relaxed'].includes(a.shape)){dns.relaxed_casual+=3;dns.modern_minimalism+=2;dns.streetwear+=1}
 if(['tee','longsleeve','denim','jumper','sweater','cardigan'].includes(sub)&&!accent)dns.relaxed_casual+=2;
 if(a.dnaScores?.quiet_luxury)dns.quiet_luxury+=a.dnaScores.quiet_luxury;
 if(['shirt','tailored','coat','blazer','leather_shoe','cardigan','polo'].includes(sub))dns.classic_smart+=2;
 if(a.volume==='close'||['slim','tapered','skinny'].includes(a.shape))dns.classic_smart+=2;
 if(a.knitDensity==='fine')dns.classic_smart+=2;
 if(a.dnaScores?.streetwear)dns.streetwear+=a.dnaScores.streetwear;
 if(rockBottom||rockOuter)dns.rock_grunge+=5;
 if(a.edge==='raw')dns.rock_grunge+=2;
 if(sub==='denim'&&!rockBottom)dns.workwear+=2;
 if(sub==='cargo'||/накладн[а-я]* карман|workwear|канвас/.test(t))dns.workwear+=3;
 if(/мембран|водоотталкивающ|рипстоп|softshell|ripstop|треккинг/.test(t))dns.gorpcore+=4;
 if(['jogger','hoodie','sweatshirt','sneaker'].includes(sub))dns.athleisure+=3;
 if(construction)dns.avant_garde+=5;
 if(a.motif==='character'||a.surface==='fur')dns.avant_garde+=2;
 const directions=Object.keys(dns).filter(k=>dns[k]>=2).sort((x,y)=>dns[y]-dns[x]);
 // Geometry can only be used if the upstream classifier supplied a matching isolated-garment signal.
 // No measurements are invented from the model's body or the photo frame.
 const shoulder=traits.shoulder_profile||'unknown',body=a.volume,hem=traits.hem_length||'unknown';
 const density=a.knitDensity!=='unknown'?a.knitDensity:traits.fabric_weight||'unknown';
 return {visualRole:role,accentStrength:character?'strong':accent?'moderate':basic?'quiet':'unknown',designComplexity:construction||rockBottom||rockOuter?'high':trim||accent?'medium':basic?'low':'unknown',layerVisibility:cat==='top'&&construction?'needs-visible-details':basic?'can-hide':'contextual',standaloneValue:character?'high':accent||role==='standalone'?'medium':basic?'low':'unknown',detailVisibility:construction?'sleeve-and-collar':trim?'edge':rockBottom?'leg':rockOuter?'outer-surface':'unknown',neckShape,neckEvidence:polo?'garment-collar':a.evidence22?.neckShape,shoulderVolume:shoulder,bodyWidth:body,hemLength:hem,legWidth:a.shape,density,geometryEvidence:'catalog-text',colorAccent:vivid?'vivid':'unknown',trim:trim?'contrast':'unknown',rockSignal:rockBottom||rockOuter,styleDNA23:directions,dna23Scores:dns};
}
// 2.4: independent garment evidence. Do not attribute a styled companion garment to this SKU.
function ownFacts24(p){
 const desc=String(p.description||'').replace(/<[^>]*>/g,' ').replaceAll('ё','е').toLowerCase();
 const sentences=desc.split(/[.!?;\n]+/).filter(s=>!/(?:сочета(?:йте|ется|ть)|комбиниру|носите с|носить с|в образе|на модели|дополните|в комплекте с|wear with|pair with|style with|параметры модели|рост модели|размер на модели|обмеры)/iu.test(s));
 return [p.name,typeof p.attributes==='object'?JSON.stringify(p.attributes):p.attributes,...sentences].filter(Boolean).join(' ').toLowerCase().replaceAll('ё','е');
}
function productIntelligence24(p,cat,sub,traits,a){
 const t=ownFacts24(p),name=String(p.name||'').toLowerCase().replaceAll('ё','е'),color=inspectProduct(p).color;
 const has=r=>r.test(t),neutral=['black','white','gray','navy','beige','brown','olive'].includes(color);
 let volume=a.bodyWidth,leg=a.legWidth,neck=a.neckShape,knit=a.knitDensity;
 if(cat==='bottom'){
  if(/заужен|slim.fit|skinny|tapered/i.test(name))leg=/skinny|облега/.test(name)?'skinny':'tapered';
  else if(/багги|baggy|широк[а-я]* (?:джинс|брюк|штан)|(?:джинс[а-я]*|брюк[а-я]*|штан[а-я]*) широк[а-я]*|wide.leg/i.test(name))leg='wide';
  else if(leg==='unknown'&&has(/заужен[а-я]* (?:книзу|силуэт|штанин|кро)|slim.fit|skinny/))leg='tapered';
 }
 if(['top','layer','outer'].includes(cat)){
  if(volume==='unknown'&&has(/оверсайз|свободн[а-я]* (?:кро|силуэт)|спущенн[а-я]* (?:лини[а-я]* )?плеч|oversize/))volume='roomy';
  if(volume!=='roomy'&&has(/притален|полуприлегающ|облегающ|облегает тело|slim.fit/))volume='close';
  if(cat==='layer'&&has(/(?:джемпер|свитер|кардиган)[ -]поло|отложн[а-я]* воротник/))neck='polo';
  else if(has(/воротник[а-я]*[- ]сто[йя]к|ворот[а-я]* с высоким горлом|высок[а-я]* воротник/))neck='stand';
  else if(cat==='layer'&&has(/(?:молния|застежка[- ]молния|молни[ия]) (?:на|по) горловин|горловин[а-я]* на молнии|quarter.zip|half.zip/))neck='zip-neck';
  else if(has(/v[- ]?образн|v[- ]?вырез|треугольн[а-я]* вырез/))neck='open';
  else if(has(/кругл[а-я]* (?:вырез|горловин)/))neck='crew';
 }
 if(cat==='layer'&&knit==='unknown'){
  if(has(/груб[а-я]* вязк|крупн[а-я]* вязк|плотн[а-я]* трикотаж|толст[а-я]* пряж/))knit='chunky';
  else if(has(/тонк[а-я]* (?:трикотаж|вязк|пряж)|fine.knit/))knit='fine';
 }
 const camo=has(/камуфляж|маскировочн[а-я]* (?:принт|рисунок)|(?:принт|рисунок)[а-я]*\s+(?:в стиле\s+)?хаки|camouflage|camo.print/iu);
 let patternKind=camo?'camouflage':a.motif,patternIntensity=camo?'strong':a.visualAccent==='strong'?'strong':['check','stripe','graphic','jacquard'].includes(patternKind)?'moderate':patternKind==='solid'?'quiet':'unknown';
 if(has(/варен[а-я]* эффект|винтажн[а-я]* (?:эффект|стирк)|washed/))patternKind=patternKind==='unknown'?'washed':patternKind;
 const henley=cat==='top'&&sub==='tee'&&has(/на пуговицах|henley|планк[а-я]* с пуговиц/);
 const cuffs=cat==='top'&&has(/контрастн[а-я]* манжет|манжет[а-я]* из рубашечн|съемн[а-я]* манжет/);
 const decorativeBottom=cat==='bottom'&&has(/атласн[а-я]* вставк|графичн[а-я]* акцент|декоративн[а-я]* вставк|асимметр/);
 const lapels=cat==='layer'&&sub==='cardigan'&&has(/лацкан|пиджачн[а-я]* кро/);
 const spread=cat==='outer'&&has(/отложн[а-я]* воротник/);
 if(spread)neck='spread';
 if(lapels)neck='lapel';
 const classicEvidence=(lapels?3:0)+(volume==='close'?2:0)+(knit==='fine'?2:0)+(cat==='bottom'&&sub==='tailored'?2:0);
 const modernEvidence=(volume==='roomy'?3:0)+(['wide','relaxed'].includes(leg)?3:0)+(a.hemLength==='cropped'?2:0)+(decorativeBottom||a.edge==='raw'?2:0);
 const dna={...a.dna23Scores};if(camo){dna.gorpcore=(dna.gorpcore||0)+4;dna.streetwear=(dna.streetwear||0)+3;dna.modern_minimalism=0;}if(lapels)dna.classic_smart=(dna.classic_smart||0)+3;if(decorativeBottom)dna.avant_garde=(dna.avant_garde||0)+3;
 const visualRole=camo||cuffs||decorativeBottom?'character':a.visualRole;
 const baseSimple=cat==='top'&&['tee','longsleeve'].includes(sub)&&neutral&&!henley&&!cuffs&&!['contrast','strong'].includes(a.trim)&&!['strong','moderate'].includes(patternIntensity)&&a.visualRole!=='character';
 return {visualVolume:volume,legWidth:leg,knitThickness:knit,collarType:neck,collarComplexity:['stand','zip-neck','roll','polo','spread','lapel','high'].includes(neck)?'raised':neck==='crew'||neck==='open'?'simple':'unknown',patternKind,patternIntensity,visualMaturity:modernEvidence>=3&&classicEvidence<3?'contemporary':classicEvidence>=3&&modernEvidence<3?'traditional':'unknown',styleCompatibility:Object.keys(dna).filter(k=>dna[k]>=2).sort((x,y)=>dna[y]-dna[x]),dna24Scores:dna,visualRole,layerVisibility:cuffs?'needs-visible-details':a.layerVisibility,baseSimple,henley,decorativeBottom,lapels,visualEvidence24:'catalog-text',geometryEvidence:'catalog-text'};
}
const baseValue24=new WeakMap();
function prepareValue24(items){
 const groups=new Map();
 for(const p of items){baseValue24.delete(p);const a=p.characteristics;if(!a?.baseSimple||!['white','black','gray','navy','beige','brown'].includes(p.color_family)||!['cotton','wool','linen','synthetic'].includes(a.material))continue;
  const key=[p.color_family,a.material].join('|');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(p)
 }
 for(const v of groups.values()){
  // Only the cheapest eligible tee matters; retain two distinct URLs for self exclusion.
  const cheapest=(allowClose)=>{const best=[];for(const q of v){if(q.subtype!=='tee'||!q.characteristics.baseSimple||!allowClose&&q.characteristics.visualVolume==='close')continue;const same=best.findIndex(x=>x.url===q.url);if(same>=0){if(q.price>=best[same].price)continue;best.splice(same,1)}best.push(q);best.sort((a,b)=>a.price-b.price);if(best.length>2)best.pop()}return best};
  const any=cheapest(true),nonClose=cheapest(false);
  for(const p of v){const q=(p.characteristics.visualVolume==='roomy'?nonClose:any).find(x=>x.url!==p.url);if(q&&q.price<p.price*.7)baseValue24.set(p,q.price)}
 }
 return items;
}
// Evidence-specific correction. Hard constraints remain in evaluate; quality severity is graded, not an absolute ban.
function stylist24Review(items,prefs){
 const b=items.find(p=>p.category==='bottom'),t=items.find(p=>p.category==='top'),l=items.find(p=>p.category==='layer'),o=items.find(p=>p.category==='outer'),c=p=>p?.characteristics||{},B=c(b),T=c(t),L=c(l),O=c(o);
 const classic=['classic','smart'].includes(prefs.direction)||prefs.fit==='regular',bold=prefs.expression==='bold'||prefs.direction==='street',roomy=x=>x.visualVolume==='roomy',wide=x=>['wide','relaxed','flared'].includes(x.legWidth),narrow=x=>['tapered','slim','skinny'].includes(x.legWidth),raised=x=>['stand','zip-neck','high','roll','polo','spread','lapel'].includes(x.collarType);
 const knit=l&&['cardigan','jumper','sweater'].includes(l.subtype),rock=B.rockSignal&&O.rockSignal,utility=prefs.direction==='utility'||[B,L].some(x=>(x.dna24Scores?.gorpcore||0)>=4||(x.dna24Scores?.workwear||0)>=4),quiet=[B,L,T].filter(x=>x.visualRole).every(x=>x.patternIntensity!=='strong'&&x.visualRole!=='character');
 let points=0,severity=0,rules=[];const add=(yes,n,r,s=0)=>{if(yes){points+=n;rules.push(r);severity+=s}};
 add(o&&roomy(O)&&narrow(B)&&!classic,-12,'S24-severe-proportion',2);
 add(o&&roomy(O)&&B.legWidth==='straight'&&L.visualVolume==='close'&&!classic,-9,'S24-straight-slim-stack',1);
 add(o&&roomy(O)&&wide(B),7,'S24-wide-balance');
 add(o&&roomy(O)&&knit&&roomy(L),7,'S24-knit-volume');
 add(o&&roomy(O)&&knit&&(L.knitThickness==='fine'||L.visualVolume==='close')&&!classic,-12,'S24-fine-under-volume',1);
 add(o&&roomy(O)&&L.lapels&&!classic,-13,'S24-tailored-cardigan-urban',1);
 add(o&&roomy(L)&&O.visualVolume==='close',-12,'S24-layer-compression',1);
 add(l&&o&&raised(L)&&['spread','stand','zip-neck'].includes(O.collarType),-15,'S24-collar-collision',2);
 // A turtleneck is usually better worn on its own or under outerwear than under a plain pullover.
 const turtleneck=t&&(t.subtype==='turtleneck'||T.collarType==='roll');
 const pullover=l&&['jumper','sweater'].includes(l.subtype);
 const openPullover=pullover&&(['crew','open'].includes(L.collarType)||(['crew','v'].includes(l.neckline)&&(!L.collarType||L.collarType==='unknown')));
 add(turtleneck&&openPullover,-20,'S24-turtleneck-under-open-knit',1);
 // A missing neckline is not proof of an open neckline; apply only a small preference for a tee.
 add(turtleneck&&pullover&&!openPullover&&(!L.collarType||L.collarType==='unknown')&&(!l.neckline||l.neckline==='unknown'),-8,'S24-turtleneck-unknown-knit');
 add(t&&l&&T.collarType==='roll'&&!openPullover&&['polo','spread','open','zip-neck','stand'].includes(L.collarType),-14,'S24-inner-collar',1);
 add(t&&l&&T.henley&&['open','zip-neck','polo','spread','lapel'].includes(L.collarType),-9,'S24-placket-collision');
 add(l&&o&&raised(L)&&O.hood==='fixed',-5,'S24-hood-neck-load');
 add(t&&l&&T.henley&&L.visualRole!=='base'&&!bold,-5,'S24-busy-base');
 add(t&&l&&T.baseSimple&&t.subtype==='tee'&&t.color_family==='white'&&L.patternIntensity!=='strong',5,'S24-neutral-tee');
 add(t&&l&&t.subtype==='longsleeve'&&T.layerVisibility==='needs-visible-details',-12,'S24-hidden-cuffs');
 add(o&&O.patternKind==='camouflage'&&!utility&&!bold&&quiet,-26,'S24-camo-style-conflict',2);
 add(o&&O.patternKind==='camouflage'&&utility&&quiet,7,'S24-camo-utility');
 add(o&&O.patternKind==='camouflage'&&[B,L].some(x=>x.patternIntensity==='strong'),-12,'S24-pattern-conflict',1);
 add([B,L].some(x=>x.patternKind==='camouflage')&&!bold&&[O,T].some(x=>x.visualMaturity==='traditional'||x.lapels),-18,'S24-camo-formality',1);
 add([B,L,O].filter(x=>x.patternIntensity==='strong').length>1&&!bold&&!rock,-15,'S24-competing-patterns',1);
 add(l&&o&&L.visualMaturity==='traditional'&&O.visualMaturity==='contemporary'&&!classic&&!bold&&!rock&&L.lapels,-9,'S24-style-gap');
 const ref=t&&baseValue24.get(t);if(l&&ref&&t.price>ref*1.6)add(true,-Math.min(11,Math.round(Math.log2(t.price/ref)*5)),'S24-hidden-price');
 add(rock&&[t,l].filter(Boolean).every(p=>['black','gray','navy','white'].includes(p.color_family)),5,'S24-rock-coherence');
 return {points:Math.max(-55,Math.min(23,points)),severity:Math.min(6,severity),rules};
}
// Stable model identity across feed URLs and size variants, not across unrelated generic product names.
function modelIdentity24(p){
 if(p.modelIdentity24)return p.modelIdentity24;
 const host=productStore(p),cat=p.category||'',norm=v=>String(v||'').toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9]+/g,' ').trim();
 let code=p.model||p.modelId||p.model_id||p.vendorCode;let path='';
 try{path=new URL(p.url).pathname; if(!code&&host==='befree.ru')code=path.match(/\/product\/([^/]+)/i)?.[1];if(!code&&host==='sela.ru')code=path.match(/\/(SL[^/_]+)_/i)?.[1]}catch{}
 const name=norm(p.name),specific=name.split(' ').length>=3||host==='gate31.ru';
 return [host,cat,code?'id:'+norm(code):specific?'name:'+name:'url:'+path].join('|');
}
function historyLook24(o){return {items:(o.items||[]).map(p=>({url:p.url,category:p.category,subtype:p.subtype,fit:p.fit,leg_shape:p.leg_shape,length:p.length,color_family:p.color_family,colors:p.colors,modelIdentity24:modelIdentity24(p)}))}}

const valueComparisons23=new WeakMap();
function prepareValue23(items){
 // Same subtype, color, fit, material and role; require actual alternatives and known color.
 // Median is catalogue-relative, never a brand-wide price judgment.
 const buckets=new Map(),key=p=>{const a=p.characteristics||{};return [p.category,p.subtype,p.color_family,a.bodyWidth,a.material,a.visualRole,a.neckShape,a.legWidth,a.density].join('|')};
 for(const p of items){valueComparisons23.delete(p);if(p.color_family==='unknown'||!Number.isFinite(p.price)||p.price<=0||p.characteristics?.material==='unknown')continue;const k=key(p);if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(p)}
 for(const group of buckets.values()){
  const byModel=new Map();for(const p of group){const key=String(p.name||'').toLowerCase().replace(/ё/g,'е')+'|'+productStore(p);if(!byModel.has(key)||byModel.get(key)>p.price)byModel.set(key,p.price)}
  const prices=[...byModel.values()].sort((a,b)=>a-b);if(prices.length<3)continue;
  const median=(prices[Math.floor((prices.length-1)/2)]+prices[Math.floor(prices.length/2)])/2;
  for(const p of group)valueComparisons23.set(p,{median,count:prices.length});
 }
 return prepareValue24(items);
}
function stylist23Review(items,prefs){
 const b=items.find(p=>p.category==='bottom'),t=items.find(p=>p.category==='top'),l=items.find(p=>p.category==='layer'),o=items.find(p=>p.category==='outer'),c=p=>p?.characteristics||{},B=c(b),T=c(t),L=c(l),O=c(o);
 const isClassic=prefs.direction==='classic'||prefs.direction==='smart'||prefs.fit==='regular',bold=prefs.expression==='bold'||prefs.direction==='street';
 const high=x=>['roll','stand','high'].includes(x.neckShape),collar=x=>['polo','spread','stand','roll','high'].includes(x.neckShape),roomy=x=>x.bodyWidth==='roomy',wide=x=>['wide','relaxed','straight','flared'].includes(x.legWidth),narrow=x=>['slim','skinny','tapered'].includes(x.legWidth);
 const basic=t?.subtype==='tee'&&T.visualRole==='base',white=basic&&t.color_family==='white',accent=x=>['accent','character'].includes(x.visualRole),knit=l&&['cardigan','jumper','sweater'].includes(l.subtype);
 let points=0,rules=[];const add=(yes,n,r)=>{if(yes){points+=n;rules.push(r)}};
 const rock=B.rockSignal&&O.rockSignal&&[t,l].filter(Boolean).every(p=>['black','gray','white','navy'].includes(p.color_family)&&!accent(c(p)));
 const statementHidden=t&&l&&T.layerVisibility==='needs-visible-details';
 add(statementHidden,-19,'S23-hidden-character');
 add(t&&T.layerVisibility==='needs-visible-details'&&!l,10,'S23-visible-character');
 add(l&&basic&&L.neckShape!=='roll'&&L.neckShape!=='high',5,'S23-clean-base');
 add(l&&white&&(accent(L)||L.neckShape==='polo'||L.neckShape==='spread'),8,'S23-accent-base');
 add(l&&t?.subtype==='longsleeve'&&L.neckShape==='polo'&&!isClassic,-4,'S23-polo-long-sleeve');
 add(l&&T.trim==='contrast',-8,'S23-hidden-trim');
 add(t&&l&&high(T)&&['polo','spread'].includes(L.neckShape),-24,'S23-stacked-collars');
 add(t&&l&&T.neckShape==='spread'&&['polo','spread'].includes(L.neckShape),-16,'S23-stacked-shirt-collars');
 add(l&&o&&O.hood==='fixed'&&collar(L),-13,'S23-hood-collar');
 add(l&&o&&O.hood==='fixed'&&L.neckShape==='crew',5,'S23-hood-clearance');
 add(!l&&o&&O.hood==='fixed'&&T.neckShape==='polo',-8,'S23-hood-polo');
 add(l&&o&&roomy(O)&&roomy(L)&&wide(B),6,'S23-relaxed-volume');
 add(o&&roomy(O)&&narrow(B)&&!isClassic,-6,'S23-volume-gap');
 add(o&&roomy(L)&&O.bodyWidth==='close',-12,'S23-compressed-knit');
 add(o&&knit&&L.knitDensity==='fine'&&roomy(O)&&!isClassic,-6,'S23-fine-volume');
 add(!isClassic&&narrow(B)&&!rock,-4,'S23-narrow-default');
 add(isClassic&&narrow(B)&&O.bodyWidth!=='roomy',3,'S23-classic-proportion');
 add(rock,15,'S23-coherent-rock');
 add(accent(L)&&accent(O)&&!rock&&!bold&&L.colorAccent==='vivid'&&O.designComplexity==='high',-8,'S23-conflicting-focus');
 const topDirection=c(o||l||t).styleDNA23||[],bottomDirection=B.styleDNA23||[];
 const visible=[b,l,o,!l?t:null].filter(Boolean).map(c),dnaKeys=['quiet_luxury','streetwear','workwear','gorpcore','athleisure','modern_minimalism'];
 const shared=dnaKeys.find(k=>visible.filter(a=>(a.dna23Scores?.[k]||0)>=3).length>=2);
 add(shared,5,'S23-shared-dna');
 const strongDNA=a=>Object.entries(a.dna23Scores||{}).filter(([,n])=>n>=4).map(([k])=>k);
 const bottomDNA=strongDNA(B),outerDNA=strongDNA(O);
 add(!rock&&!bold&&!isClassic&&bottomDNA.includes('classic_smart')&&outerDNA.includes('rock_grunge')&&!outerDNA.includes('classic_smart'),-10,'S23-style-conflict');
 add(topDirection.includes('avant_garde')&&bottomDirection.includes('avant_garde'),5,'S23-designer-dna');
 add(topDirection.includes('classic_smart')&&bottomDirection.includes('classic_smart')&&isClassic,4,'S23-classic-dna');
 add(topDirection.includes('relaxed_casual')&&bottomDirection.includes('relaxed_casual')&&!isClassic,4,'S23-casual-dna');
 if(t&&l&&T.visualRole==='base'){
  const ref=valueComparisons23.get(t);if(ref){add(t.price>ref.median*1.65,-7,'S23-cost-hidden-base');add(t.price<=ref.median*.85,3,'S23-efficient-base')}
 }
 for(const p of items){if(p===t&&l)continue;const ref=valueComparisons23.get(p);if(ref&&p.price<ref.median*.75&&c(p).visualRole!=='character'){add(true,1,'S23-similar-value');break}}
 return {points:Math.max(-46,Math.min(32,points)),rules:[...new Set(rules)]};
}

function stylist22Review(items,prefs){
 const b=items.find(p=>p.category==='bottom'),base=items.find(p=>p.category==='top'),l=items.find(p=>p.category==='layer'),o=items.find(p=>p.category==='outer');
 const c=p=>p?.characteristics||{},B=c(b),T=c(base),L=c(l),O=c(o);
 const isClassic=prefs.direction==='classic'||prefs.fit==='regular',isBold=prefs.expression==='bold'||prefs.direction==='street';
 const roomy=x=>x.volume==='roomy',wide=x=>['wide','relaxed','straight'].includes(x.shape),narrow=x=>['tapered','slim','skinny'].includes(x.shape);
 const knit=['cardigan','jumper','sweater'].includes(l?.subtype),white=p=>p?.color_family==='white',neutral=p=>p&&['black','white','gray','beige','navy','brown'].includes(p.color_family);
 const high=x=>['roll','stand','high'].includes(x.neckShape),strong=x=>x.visualAccent==='strong';
 const near=(a,b)=>Number.isFinite(a.luminance)&&Number.isFinite(b.luminance)&&Math.abs(a.luminance-b.luminance)<.18;
 const light=x=>Number.isFinite(x.luminance)&&x.luminance>=.65,dark=x=>Number.isFinite(x.luminance)&&x.luminance<=.35;
 const visualBase=base&&l&&(l.subtype==='cardigan'||l.closure==='zip'||['open','v','crew','spread'].includes(L.neckShape));
 const classicKnit=knit&&(L.knitDensity==='fine'||L.volume==='close'||(L.dnaScores?.traditional||0)>=3);
 const outerUrban=roomy(O)||O.surface==='fur'||(O.dnaScores?.streetwear||0)>=3;
 let points=0,rules=[];const add=(ok,n,r)=>{if(ok){points+=n;rules.push(r)}};
 add(visualBase&&light(L)&&white(base),9,'S22-light-on-light');
 add(visualBase&&light(L)&&dark(T)&&!isBold,-8,'S22-dark-under-light');
 add(visualBase&&dark(L)&&white(base),6,'S22-visible-contrast');
 add(visualBase&&near(T,L)&&!white(base)&&!isClassic&&L.neckShape!=='crew',-4,'S22-flat-layer-color');
 add(roomy(O)&&wide(B),9,'S22-volume-balance');
 add(roomy(O)&&narrow(B)&&!isClassic,-15,'S22-volume-disconnect');
 add(outerUrban&&classicKnit&&!isClassic&&!isBold,-10,'S22-fine-knit-urban');
 add(outerUrban&&knit&&(roomy(L)||L.knitDensity==='chunky'),8,'S22-relaxed-knit');
 add(l?.subtype==='cardigan'&&o?.subtype==='coat',10,'S22-cardigan-coat');
 add(l?.subtype==='cardigan'&&O.surface==='fur'&&!isBold,-16,'S22-fur-cardigan');
 add((L.dnaScores?.traditional||0)>=3&&(O.dnaScores?.traditional||0)>=2&&isClassic,6,'S22-classic-coherence');
 add((B.dnaScores?.contemporary||0)>=3&&(O.dnaScores?.traditional||0)>=3&&!isClassic&&!isBold,-9,'S22-silhouette-style-gap');
 add(B.edge==='raw'&&O.surface==='fur'&&!isBold,-5,'S22-competing-textures');
 add(high(L)&&high(O),-16,'S22-double-high-neck');
 add(high(T)&&high(L),-12,'S22-inner-neck');
 add(high(T)&&['open','crew','spread'].includes(L.neckShape)&&L.volume!=='close',5,'S22-neck-clearance');
 add(strong(O)&&[T,L,B].every(x=>!strong(x))&&[base,l,b].filter(Boolean).every(p=>neutral(p)||p.subtype==='denim'),8,'S22-statement-outer');
 add(L.motif==='character'&&o&&strong(O),-12,'S22-competing-print');
 add(L.motif==='character'&&o&&!neutral(o)&&!isBold,-9,'S22-graphic-color-competition');
 add(L.multicolor==='yes'&&o&&O.multicolor==='yes'&&!isBold,-10,'S22-multiple-color-fields');
 add(strong(L)&&[T,O,B].every(x=>!strong(x))&&(!o||neutral(o)),4,'S22-single-print');
 // Bounded extra score, preserving hard constraints and avoiding duplicate-rule overreaction.
 return {points:Math.max(-45,Math.min(40,points)),rules};
}

function stylist21Review(items,prefs){
 const b=items.find(p=>p.category==='bottom'),base=items.find(p=>p.category==='top'),layer=items.find(p=>p.category==='layer'),outer=items.find(p=>p.category==='outer');
 const info=p=>p?.characteristics||{};const B=info(b),L=info(layer),O=info(outer),T=info(base);
 const knit=['cardigan','jumper','sweater'].includes(layer?.subtype),card=layer?.subtype==='cardigan',tailored=B.role==='tailored'||b?.subtype==='tailored',denim=b?.subtype==='denim',sport=b?.subtype==='jogger';
 const dark=p=>p&&['black','navy','brown','gray'].includes(p.color_family)&&info(p).shade!=='light';
 const light=p=>p&&(p.color_family==='white'||p.color_family==='beige'||info(p).shade==='light');
 const quiet=base&&['white','black','gray','beige','navy','brown'].includes(base.color_family)&&!guide(base).loud;
 const wide=['wide','relaxed','straight'].includes(B.shape),slim=['tapered','skinny','slim'].includes(B.shape),basic=prefs.expression!=='bold'&&prefs.direction!=='street';
 let points=0,rules=[];const add=(ok,n,r)=>{if(ok){points+=n;rules.push(r)}};
 add(knit&&quiet,7,'S21-neutral-knit-base');
 add(knit&&dark(layer)&&light(base)&&['tee','longsleeve'].includes(base?.subtype),9,'S21-light-base-contrast');
 add(card&&base&&!quiet&&base.color_family!=='unknown'&&basic,-16,'S21-cardigan-accent-base');
 add(card&&tailored&&basic,13,'S21-cardigan-tailoring');
 add(card&&denim&&B.finish==='washed'&&basic,-10,'S21-cardigan-washed-denim');
 add(card&&denim&&['blue','navy'].includes(b.color_family)&&slim,-18,'S21-narrow-blue-denim');
 add(card&&base?.subtype==='turtleneck'&&basic,-12,'S21-cardigan-high-neck');
 add((layer?.subtype==='blazer'||outer?.subtype==='coat')&&base?.subtype==='turtleneck',7,'S21-tailored-high-neck');
 add((card||outer?.subtype==='coat')&&denim&&B.details==='distressed',-17,'S21-distressed-tailoring');
 add(wide&&prefs.fit!=='regular'&&basic,7,'S21-relaxed-bottom');
 add(slim&&prefs.fit!=='regular'&&basic,-10,'S21-narrow-bottom');
 add(outer?.subtype==='coat'&&tailored&&basic,9,'S21-coat-tailoring');
 add(L.hood==='fixed'&&O.hood==='fixed',-34,'S21-double-hood');
 add(L.hood==='fixed'&&O.hood==='detachable',-8,'S21-detachable-hood');
 add(O.construction==='puffer'&&sport&&wide&&['black','gray'].includes(b.color_family),13,'S21-puffer-relaxed-sport');
 add(O.construction==='puffer'&&sport&&(slim||B.cuff==='elastic')&&prefs.fit!=='regular',-19,'S21-puffer-narrow-sport');
 add(O.details==='contrast_panels'&&basic,-14,'S21-contrast-panel-outer');
 add(outer&&O.details==='contrast_panels'&&[base,layer,b].filter(Boolean).some(p=>guide(p).loud),-12,'S21-competing-design');

 return {points,rules};
}

const privateRows=new WeakSet();
// 2.9: classify structural subtype within the category, independently of feed labels.
function subtype29(p,category,fallback){
 const n=String(p.name||'').toLowerCase().replaceAll('ё','е')
  .replace(/(?:marc o['’ ]?polo|polo ralph lauren|u\.?s\.? polo assn\.?|tommy jeans|guess jeans|iceberg jeans)/gi,'');
 const rules={
 top:[['tee',/футболк|\bt[- ]?shirt\b|\btee\b/],['longsleeve',/лонгслив|long[ -]?sleeve/],['turtleneck',/водолаз|turtleneck/],['polo',/поло(?![а-я])|\bpolo\b/],['shirt',/рубашк|\bshirt\b/]],
 layer:[['overshirt',/овер[ -]?шерт|overshirt|shirt jacket|рубашк[а-я]*[- ]куртк|куртк[а-я]*[- ]рубашк/],['blazer',/пиджак|\bblazer\b/],['cardigan',/кардиган|cardigan/],['sweatshirt',/свитшот|\bsweatshirt\b/],['hoodie',/худи|\bhoodie\b/],['jumper',/джемпер|пуловер|jumper|pullover/],['sweater',/свитер|\bsweater\b/],['turtleneck',/водолаз|turtleneck/]],
 outer:[['puffer',/пуховик|\bpuffer\b|down jacket/],['coat',/пальто|тренч|\bcoat\b|\btrench\b/],['bomber',/бомбер|\bbomber\b/],['parka',/\bparka\b|(?:^|[^а-я])парк[аиу](?:$|[^а-я])/],['jacket',/куртк|ветровк|анорак|\bjacket\b|windbreaker|anorak/]],
 bottom:[['jogger',/джоггер|спортивн[а-я]*\s+(?:брюк|штан)|track[ -]?pants|sweatpants|joggers?/],['denim',/джинс|\bjeans\b/],['cargo',/карго|\bcargo\b/],['chino',/чинос|\bchinos?\b/],['tailored',/костюмн|со стрелк|\btailored\b/]],
 shoe:[['sandal',/сандал|\bsandals?\b/],['leather_shoe',/лофер|дерби|туфл|мокасин|оксфорд|монк|loafer|derby|moccasin|oxford|monk/],['boot',/ботин|челси|сапог|\bboots?\b/],['sneaker',/кроссов|кед|sneaker|trainer/]]
 };
 return (rules[category]||[]).find(([,re])=>re.test(n))?.[0]||fallback;
}
const passportCache29=new WeakMap();
function passport29(p){
 if(!p)return {};
 if(passportCache29.has(p))return passportCache29.get(p);
 const c=p.characteristics||{},g=garment27(p),f=facts26(p),ed=editorialFacts25(p);
 const own=ownDescription([p.name,p.attributes&&typeof p.attributes==='object'?JSON.stringify(p.attributes):p.attributes,p.material,p.description].filter(Boolean).join(' '));
 const first=(...vs)=>vs.find(v=>v!=null&&v!==''&&v!=='unknown')||'unknown';
 const explicitSummer=/летн[а-я]*\s+(?:брюк|куртк|рубашк|пальто|ботин|кроссов|джемпер|одежд)|(?:сезон|season)\s*[:=]\s*(?:только\s+)?(?:лето|summer)(?:$|[;,.\s])|summer.only/.test(own);
 const boldPrint=!/однотонн|без принт/.test(own)&&(/крупн[а-я]*\s+(?:контрастн[а-я]*\s+)?(?:принт|рисунок|логотип|клетк)|графическ[а-я]*\s+принт|all.over.print|bold.print|large.logo|камуфляж|camouflage/.test(own)||p.print_scale==='bold');
 const width=p.category==='bottom'?first(c.legWidth,p.leg_profile,p.leg_shape):first(c.visualVolume,c.bodyWidth,c.volume);
 const length=first(p.hem_length,c.hemLength,p.length==='short'?'cropped':p.length);
 const density=first(g.heavy?'heavy':g.light?'light':null,p.fabric_weight,p.weight,c.knitThickness==='chunky'?'heavy':c.knitThickness==='fine'?'light':null);
 const hood=first(/без капюшон|hoodless|without (?:a )?hood/.test(own)?'none':null,c.hood,g.hood?'fixed':null);
 const collar=first(c.collarType,c.neckShape,p.neckline);
 const shoeMass=p.category==='shoe'?first(p.shoe_shape,/массивн[а-я]*\s+подошв|lug.sole|chunky/.test(own)?'chunky':null):'unknown';
 const role=p.category==='bottom'?'foundation':p.category==='shoe'?'footwear':p.category==='outer'?'shell':p.subtype==='overshirt'?'open-mid':p.subtype==='blazer'?'tailoring':p.category==='layer'?(g.sleeve==='short'||p.standalone?'standalone':'mid'):c.layerVisibility==='can-hide'?'base':'standalone';
 const warmth=f.warm?'warm':f.thin||explicitSummer?'light':'unknown';
 const result={version:STYLIST_ENGINE_VERSION,subtype:p.subtype,role,styles:[...f.modes],formality:p.formality,fit:first(p.fit_profile,c.fit,p.fit),width,length,density,warmth,collar,hood,sleeves:g.sleeve,pattern:first(c.patternKind,p.pattern),boldPrint,accent:f.accent?'strong':first(c.accentStrength,c.visualAccent),shoeMass,explicitSummer,evidence:{width:c.evidence?.leg||c.evidence22?.volume||'catalog',density:c.evidence22?.knitDensity||'catalog',image:c.visualScope||'text-only'}};
 passportCache29.set(p,result);return result;
}
// Prioritize explicit garment cuts over generic catalog defaults or styling suggestions.
const cutCache31=new WeakMap();
function garmentCut31(p){
 if(!p||p.category==='shoe')return {};
 if(cutCache31.has(p))return cutCache31.get(p);
 const bottom=p.category==='bottom',q=passport29(p);
 const title=ownDescription(p.name),details=ownDescription(p.description).split(/сочетается|сочетаются|подойдет к|дополните|можно носить|рекомендуем|комбинируется/)[0];
 function read(s){
  if(bottom&&/скинни|\bskinny\b|суперузк|super[ -]?slim/.test(s))return 'skinny';
  if(/\bslim(?:[ -]?fit)?\b|приталенн|облегающ(?:ая|его|ий|ие|ей) (?:кро|силуэт|модел)|узкого кроя/.test(s))return 'close';
  if(bottom&&/зауженн|сужающ.{0,8} книзу|\btaper(?:ed)?\b/.test(s))return 'taper';
  if(/свободн[а-я]* (?:силуэт|кро|посадк)|широкие (?:джинсы|брюки|штанины)|оверсайз|\b(?:wide[ -]leg|relaxed|loose|boxy|oversized?)\b/.test(s))return 'roomy';
  if(/прям[а-я]* (?:силуэт|кро|фасон|брюки|джинсы|штанины)|\bstraight\b/.test(s))return 'straight';
  if(/\bregular[ -]?fit\b|стандартн[а-я]* (?:кро|силуэт)/.test(s))return 'regular';
 }
 const width=read(title)||read(details)||q.width;
 const decorated=/контрастн[а-я]* (?:воротник|манжет|окантовк|вставк|планк)|с (?:эффектом потертост|нашивкой логотипа|принтом)|рваные джинсы|крупн[а-я]* логотип/.test(title);
 const cut={decorated,close:['skinny','slim','close','fitted'].includes(width),skinny:width==='skinny',taper:width==='taper'||width==='tapered',
  straight:width==='straight',regular:width==='regular',roomy:['relaxed','roomy','wide','oversize'].includes(width),
  short:q.length==='cropped'||/укороченн[а-я]* (?:кро|силуэт|модел|длин|брюк|джинс)|\bcropped\b/.test(title+' '+details),
  low:bottom&&/(?:низк|заниженн)[а-я]* (?:посадк|лини[яей] тали)|low[ -]rise/.test(title+' '+details)};
 cutCache31.set(p,cut);return cut
}
function cutWeight31(p,prefs){
 if(p.category==='shoe'||prefs.fit==='regular'||['classic','smart'].includes(prefs.direction))return 0;
 const c=garmentCut31(p);
 if(p.category==='bottom')return (c.skinny?-22:c.close?-13:c.taper?-3:c.straight?6:c.roomy?4:0)-(c.low?6:0);
 return c.close?(p.category==='top'?-3:-8):c.straight?7:c.regular?4:c.roomy?(c.short?8:4):0
}
// Separate whole-look silhouette, coherence and layer assessments. Unknown isn't a hard conflict.
function stylist29Review(items,prefs,season,palette){
 const t=items.find(p=>p.category==='top'),l=items.find(p=>p.category==='layer'),b=items.find(p=>p.category==='bottom'),o=items.find(p=>p.category==='outer'),s=items.find(p=>p.category==='shoe');
 const T=passport29(t),L=passport29(l),B=passport29(b),O=passport29(o),S=passport29(s);
 const visible=[l||t,b,o,s].filter(Boolean).map(passport29),modern=prefs.fit!=='regular'&&!['classic','smart'].includes(prefs.direction);
 const wide=['wide','relaxed','flared'].includes(B.width),narrow=['tapered','skinny','slim','fitted'].includes(B.width);
 const upper=o?O:l?L:T,roomy=upper.width==='roomy'||upper.fit==='oversize'||upper.fit==='relaxed',close=upper.width==='close'||upper.fit==='fitted';
 let silhouette=72,cohesion=75,layers=85,seasonal=85,issues=0,blocked=false,rules=[];
 const adjust=(yes,k,n,id,sev=0)=>{if(!yes)return;if(k==='silhouette')silhouette+=n;else if(k==='cohesion')cohesion+=n;else if(k==='layers')layers+=n;else seasonal+=n;issues+=sev;rules.push('S29-'+id)};
 const reject=(yes,id)=>{if(yes){blocked=true;rules.push('S29-'+id)}};
 // Clearly evidenced conflicts, never guesses based on photos or absent attributes.
 reject(l&&o&&L.hood==='fixed'&&O.hood==='fixed','double-fixed-hood');
 reject(visible.filter(p=>p.boldPrint).length>=2,'competing-large-prints');
 reject((season==='winter'||prefs.temperature!=null&&prefs.temperature<=0)&&[B,L,O,S].some(p=>p.explicitSummer),'summer-item-in-cold');
 reject(t&&l&&T.density==='heavy'&&L.width==='close','heavy-under-close-layer');
 // Check the indoor silhouette even when a coat masks the inner layers.
 if(modern&&b&&(l||t)){
  const leg=garmentCut31(b),body=garmentCut31(l||t);
  const tight=leg.close||leg.taper,clean=leg.straight||leg.regular;
  if(!['street','utility'].includes(prefs.direction)&&!['accent','bold'].includes(prefs.expression)){
   adjust((leg.decorated&&tight)||(body.decorated&&body.close),'cohesion',-14,'fitted-with-trim',1);
   adjust(leg.decorated&&body.decorated,'cohesion',-12,'competing-trim',1);
   adjust((prefs.direction==='minimal'||prefs.expression==='base')&&(leg.decorated||body.decorated),'cohesion',-14,'busy-minimal',1);
  }
  adjust(leg.skinny,'silhouette',-18,'skinny-foundation',1);
  adjust(tight&&body.close,'silhouette',-24,'close-on-close',2);
  adjust(tight&&(leg.low||leg.short),'silhouette',-15,'compressed-leg',1);
  adjust(tight&&body.roomy&&(o||!narrow||!roomy),'silhouette',-16,'indoor-top-heavy',1);
  adjust(clean&&(body.straight||body.regular||body.roomy)&&(!body.roomy||(l?L:T).length!=='long'),'silhouette',10,'clean-indoor-line');
  adjust(leg.roomy&&(body.short||body.close||body.regular),'silhouette',9,'defined-waist');
  adjust(leg.roomy&&body.roomy&&(l?L:T).length==='long'&&o,'silhouette',-15,'indoor-long-volume',1);
  adjust(l&&t&&body.close&&garmentCut31(t).roomy,'layers',-20,'constricted-midlayer',1);
 }
 adjust(wide&&upper.length==='cropped','silhouette',16,'wide-with-short-upper');
 adjust(wide&&roomy&&upper.length==='long','silhouette',-16,'wide-long-volume',2);
 adjust(wide&&roomy&&upper.length!=='long','silhouette',9,'balanced-relaxed');
 adjust(wide&&close,'silhouette',5,'wide-defined-upper');
 adjust(modern&&narrow&&roomy,'silhouette',-22,'narrow-roomy-imbalance',2);
 adjust(modern&&narrow&&upper.density==='heavy','silhouette',-9,'narrow-heavy-upper',1);
 adjust(wide&&S.shoeMass==='sleek','silhouette',-13,'wide-sleek-shoe',1);
 adjust(wide&&S.shoeMass==='chunky','silhouette',9,'wide-grounded-shoe');
 adjust(narrow&&S.shoeMass==='chunky'&&roomy,'silhouette',-6,'narrow-heavy-shoe',1);
 adjust(['straight','regular'].includes(B.width)&&upper.width==='regular','silhouette',7,'straight-balanced');
 const affinity=visible.filter(x=>x.styles?.some(y=>y!=='casual'));
 const common=['minimal','smart','classic','street','work','tech','sport'].map(k=>affinity.filter(p=>p.styles.includes(k)).length);
 const consensus=Math.max(0,...common);
 adjust(affinity.length>=2&&consensus===affinity.length,'cohesion',12,'shared-style');
 adjust(affinity.length>=3&&consensus/affinity.length<.6,'cohesion',-18,'no-style-anchor',2);
 const accents=visible.filter(p=>p.accent==='strong').length;
 adjust(accents===1,'cohesion',8,'one-focus');
 adjust(accents>1,'cohesion',-12*(accents-1),'competing-focus',1);
 adjust(t&&l&&T.accent==='strong'&&T.role!=='base','layers',-13,'hidden-focus',1);
 adjust(l&&o&&L.density==='heavy'&&O.width==='close','layers',-18,'tight-shell-over-heavy-knit',2);
 adjust(l&&o&&L.hood==='fixed'&&O.collar==='stand','layers',-7,'hood-stand-crowding',1);
 adjust(season==='winter'&&o&&O.warmth==='warm','seasonal',10,'warm-shell');
 adjust(prefs.temperature!=null&&prefs.temperature>=15&&o&&O.warmth==='warm','seasonal',-16,'warm-shell-mild',1);
 const cap=x=>Math.round(Math.max(0,Math.min(100,x)));
 const colorCheck=palette||paletteTraits(items,new Set(items.flatMap(p=>p.colors?.length?p.colors:p.color_family==='unknown'?[]:[p.color_family])));
 const color=cap(76+Math.min(16,colorCheck.score)-Math.min(16,(colorCheck.unknown||0)*4));
 const dimensions={silhouette:cap(silhouette),cohesion:cap(cohesion),layers:cap(layers),season:cap(seasonal),color};
 const quality=Math.round((dimensions.silhouette*.35+dimensions.cohesion*.30+dimensions.layers*.15+dimensions.season*.10+dimensions.color*.10)*10)/10;
 return {blocked,quality,dimensions,issues,rules};
}
function classify(p){if(privateRows.has(p))return p;if(!p||typeof p!=='object')return null;const name=String(p.name||''),n=name.toLowerCase().replaceAll('ё','е'),s=n+' '+ownDescription(p.description),{type:cat,color}=inspectProduct(p),price=Number(String(p.price).replace(/\s/g,'').replace(',','.'));if(!TYPES.some(([k])=>k===cat)||color!=='unknown'&&!COLORS.some(([k])=>k===color)||!Number.isFinite(price)||price<=0)return null;try{if(!['http:','https:'].includes(new URL(p.url).protocol))return null}catch{return null}let sub=(p.category===cat?p.subtype:null)||match([['turtleneck','водолаз|turtleneck'],['sweater','свитер|sweater|sviter'],['longsleeve','лонгслив|long.?sleeve|longsliv'],['jumper','джемпер|jumper|dzhemper'],['sweatshirt','свитшот|sweatshirt'],['tee','футбол|t-shirt|tee'],['polo','поло|(?:^|[^a-z])polo(?:$|[^a-z])'],['shirt','рубаш|(?<!sweat)shirt|rubash'],['hoodie','худи|толстов|hoodie'],['jogger','джоггер|спортивн.*(?:брюк|штан)|(?:брюк|штан).*спортивн|jogger|sweatpants|track.pants'],['shorts','шорт|shorts'],['denim','джинс|jeans'],['cargo','карго|cargo'],['tailored','костюмн|со стрелк|tailored'],['sneaker','кроссов|кед|sneaker|trainer|krossov'],['boot','ботин|челси|сапог|boot|botink'],['sandal','сандал|sandal'],['leather_shoe','лофер|дерби|туфл|мокасин|loafer|derby|moccasin'],['cardigan','кардиган|cardigan'],['coat','пальто|coat'],['blazer','пиджак|blazer']],n)||cat;
 sub=subtype29(p,cat,sub);
 // A collar or fabric descriptor does not replace the item's structural role.
 if(cat==='layer'){
  const type=match([['cardigan','кардиган|cardigan'],['hoodie','худи|толстовк|hoodie'],['sweatshirt','свитшот|sweatshirt'],['jumper','джемпер|пуловер|jumper|pullover'],['sweater','свитер|sweater'],['blazer','пиджак|blazer']],n);
  if(type)sub=type;
  // Generic merchant title «толстовка» does not prove a hood. Use the item's own construction.
  const d=ownDescription(p.description);
  if(sub==='hoodie'&&!/худи|\bhoodie\b|hooded|с капюшоном/.test(n)&&/свитшот|\bsweatshirt\b/.test(d)&&!/с капюшоном|капюшон[а-я]* (?:на|со|с|из|регулиру)|hooded|\bhoodie\b/.test(d))sub='sweatshirt';
 }
 if(cat==='outer'&&['blazer','shirt','denim','cargo','tee','polo','jumper','sweater'].includes(sub))sub=/пальто|coat/.test(n)?'coat':'outer';
 if(cat==='bottom'&&/джоггер|jogger/.test(n))sub='jogger';
 const ed=editorialFacts25(p);
 if(cat==='layer'&&garment27(p).overshirt)sub='overshirt';
 if(cat==='layer'&&(ed.knitVest||ed.waistcoat))sub=ed.knitVest?'knit_vest':'waistcoat';
 if(cat==='outer'&&ed.outerVest)sub='outer_vest';
 if(cat==='top'&&(ed.polo||garment27(p).polo))sub='polo';
 if(cat==='top'&&/^джинсов[а-я]* рубашк|^denim shirt/i.test(n))sub='shirt';
 if(cat==='bottom'&&ed.pocketReviewed)sub='jogger';
 const allowedSubs={top:['top','tee','shirt','polo','turtleneck','longsleeve'],layer:['layer','cardigan','jumper','sweater','hoodie','sweatshirt','blazer','knit_vest','waistcoat','overshirt','turtleneck'],outer:['outer','coat','outer_vest','jacket','bomber','parka','puffer'],bottom:['bottom','denim','cargo','tailored','jogger','shorts','chino','chinos'],shoe:['shoe','sneaker','boot','sandal','leather_shoe']};
 if(!allowedSubs[cat]?.includes(sub))sub=cat;
 const traits=garmentTraits({...p,description:ownDescription(p.description)},cat,sub);
 const passport27=garment27(p);if(passport27.sleeve!=='unknown')traits.sleeve_length=passport27.sleeve;
 if(ed.knitVest||ed.waistcoat){traits.sleeve_length='none';traits.standalone=false}
 if(ed.outerVest)traits.sleeve_length='none';
 if(cat==='bottom'&&ed.pocketReviewed)traits.athletic_bottom=true;
if(cat==='top'&&(ed.polo||garment27(p).polo))sub='polo';else if(cat==='top'&&sub==='polo'&&!ed.polo&&/футболк|t-shirt|tee/i.test(n))sub='tee';if(cat==='bottom'&&traits.athletic_bottom)sub='jogger';if(cat==='bottom'&&traits.pockets==='utility'&&sub==='bottom')sub='cargo';const formal=p.category===cat&&Number.isFinite(p.formality)?p.formality:['tailored','leather_shoe','blazer','shirt','coat'].includes(sub)?3:['jogger','hoodie'].includes(sub)?0:['denim','cargo','sneaker','tee'].includes(sub)?1:2;const tags=new Set(p.category===cat&&Array.isArray(p.style_tags)?p.style_tags:[]);if(NEUTRAL.has(color)&&sub!=='jogger')tags.add('minimal');if(formal>=2){tags.add('classic');tags.add('soft_tailoring')}if(['black','gray','navy'].includes(color))tags.add('dark_minimal');if(sub==='denim'||['brown','olive'].includes(color)||/карго|кожа|деним|cargo|leather/i.test(s))tags.add('utility');if(['layer','outer'].includes(cat)||['denim','tailored','turtleneck','shirt','leather_shoe'].includes(sub)||cat==='bottom'&&sub!=='shorts')tags.add('winter_layered');if(cat!=='outer'&&!['hoodie','sweater','coat'].includes(sub))tags.add('summer_relaxed');const result={...p,...traits,characteristics:productCharacteristics({...p,description:ownDescription(p.description)},cat,sub,traits),garment_profile27:{sleeve:traits.sleeve_length,density:passport27.heavy?'heavy':passport27.light?'light':traits.fabric_weight||'unknown',layerRole:passport27.overshirt?'overshirt':cat,hood:passport27.hood,neck:passport27.raised?'raised':passport27.open?'open':traits.neckline,evidence:passport27.review.sleeve?'reviewed-sku':'catalog'},name,category:cat,color_family:color,colors:productColors(p,color),price,subtype:sub,formality:formal,style_tags:[...tags]};result.stylistProfile=passport29(result);return result}
// Colour families: subdued denim blue and burgundy are handled separately from vivid accents.
const PALETTE_BASE=new Set(['black','white','gray','beige','brown','navy','olive']);
const MUTED_PAIRS=new Set(['beige|blue','blue|brown','blue|navy','blue|olive']);
function paletteTraits(items,colors){
 const accents=new Set(),unknown=items.filter(p=>p.color_family==='unknown').length;
 for(const p of items){
  const explicit=String([p.color,Array.isArray(p.colors)?p.colors.join(' '):'',p.name].filter(Boolean).join(' ')).toLowerCase();
  for(const c of p.colors?.length?p.colors:[p.color_family]){
   if(!c||c==='unknown')continue;
   const mutedBlue=c==='blue'&&(p.subtype==='denim'||/деним|джинс|приглуш|пыльн|голуб|denim|muted|dusty|light.blue/i.test(explicit))&&!/ярк|electric|bright|кобальт/i.test(explicit);
   const mutedRed=c==='red'&&/бордо|бордов|винн|burgundy|wine|oxblood/i.test(explicit);
   if(!PALETTE_BASE.has(c)&&!mutedBlue&&!mutedRed)accents.add(c);
  }
 }
 if(accents.size>1)return {ok:false,score:0,unknown};
 let score=0;const cs=[...colors].sort();
 if(cs.every(c=>PALETTE_BASE.has(c)))score+=8;
 if(cs.every(c=>['black','white','gray','navy'].includes(c)))score+=5;
 if(cs.every(c=>['beige','brown','olive','white'].includes(c)))score+=5;
 if(cs.length===2&&MUTED_PAIRS.has(cs.join('|')))score+=4;
 if(accents.size===1){const a=[...accents][0];const supporters=cs.filter(c=>c!==a);if(supporters.every(c=>['black','white','gray','navy','beige'].includes(c)))score+=3;else score-=12;}
 if(cs.length===3&&accents.size===1)score-=3;
 if(cs.includes('red')&&cs.includes('olive'))score-=12;
 if(cs.includes('orange')&&cs.includes('purple'))return {ok:false,score:0,unknown};
 return {ok:true,score,unknown};
}
function layeringAllowed(items){
 if(!layering27(items))return false;
 const base=items.find(p=>p.category==='top'),layer=items.find(p=>p.category==='layer'),bottom=items.find(p=>p.category==='bottom'),outer=items.find(p=>p.category==='outer');
 const B=editorialFacts25(bottom),T=editorialFacts25(base),L=editorialFacts25(layer),O=editorialFacts25(outer);
 if(layer&&['knit_vest','waistcoat'].includes(layer.subtype)&&(!base||!['tee','longsleeve','shirt'].includes(base.subtype)))return false;
 // A knit polo has its own collar; avoid a second collar, character tee or another knitted vest.
 if(layer&&L.polo&&base&&(T.polo||base.subtype==='shirt'||T.characterPrint))return false;
 if(bottom&&B.streetBottom&&(L.polo||T.polo||O.formalOuter||layer?.subtype==='blazer'||base?.subtype==='shirt'||items.some(p=>p.subtype==='leather_shoe')))return false;
 if(outer&&O.formalOuter&&layer&&L.characterPrint&&bottom&&B.streetBottom)return false;
 if(outer&&items.some(p=>p.subtype==='blazer'||(p.category==='layer'&&/пиджак|blazer|suit.jacket/i.test(p.name))))return false;
 if(base?.no_overlayer&&(layer||outer))return false;
 if(layer?.no_overlayer&&outer)return false;
 if(base&&layer){
  if(base.subtype==='polo'||layer.standalone)return false;
  if(layer.neckline==='high'&&base.subtype==='shirt')return false;
  if(layer.closure==='zip'&&!['tee','longsleeve'].includes(base.subtype))return false;
  if(base.subtype==='turtleneck'&&layer.subtype==='shirt')return false;
 }
 if(bottom?.athletic_bottom||bottom?.subtype==='jogger'){
  if(items.some(p=>['shirt','polo','tailored','blazer','coat','leather_shoe'].includes(p.subtype)))return false;
  if(items.some(p=>['top','layer'].includes(p.category)&&!p.athletic_top))return false;
 }
 return true;
}
// Soft stylistic ranking, not blanket prohibitions. Missing evidence is neutral.
function trustedVisual(p){
 const v=p.visual_profile;if(!v||!['alpha','packshot','pose-region'].includes(v.method)||!['high','medium'].includes(v.confidence)||v.category!==p.category||!Array.isArray(v.rgb)||v.rgb.length!==3||!v.rgb.every(x=>Number.isFinite(x)&&x>=0&&x<=255)||!['lightness','saturation','contrast','texture_signal'].every(k=>Number.isFinite(v[k])&&v[k]>=0&&v[k]<=1))return null;
 const images=[p.image,...(Array.isArray(p.imageAlternatives)?p.imageAlternatives:[])];if(!images.includes(v.image))return null;
 if(v.declared_color!==p.color_family||v.method==='pose-region'&&(p.color_family==='unknown'||v.confidence!=='medium'))return null;
 return v
}
function styleHarmony(items,style){
 const bottom=items.find(p=>p.category==='bottom'),base=items.find(p=>p.category==='top'),layer=items.find(p=>p.category==='layer'),outer=items.find(p=>p.category==='outer'),shoe=items.find(p=>p.category==='shoe'),upper=outer||layer||base;
 let score=0,rules=[];const add=(ok,n,r)=>{if(ok){score+=n;rules.push(r)}};
 const broad=p=>p&&(['wide','relaxed'].includes(p.leg_profile)||['oversize','relaxed'].includes(p.fit_profile)||p.leg_shape==='wide'||p.fit==='wide');
 const compact=p=>p&&(['regular','fitted'].includes(p.fit_profile)||['straight','fitted','compact'].includes(p.fit));
 const cropped=p=>p&&(p.hem_length==='cropped'||p.length==='short');
 const extended=p=>p&&(p.hem_length==='long'||p.length==='long');
 const wideBottom=broad(bottom),wideTop=broad(upper);
 add(wideBottom&&cropped(upper),11,'S-proportion-crop');
 add(wideBottom&&compact(upper)&&!extended(upper),8,'S-proportion-balance');
 add(wideBottom&&wideTop&&extended(upper)&&!outer,-14,'S-proportion-long-wide');
 add(wideBottom&&wideTop&&!extended(upper)&&!cropped(upper),-2,'S-proportion-volume');
 add(wideBottom&&wideTop&&cropped(upper)&&['structured','wide'].includes(upper?.shoulder_profile),4,'S-proportion-structure');
 add(bottom?.leg_profile==='tapered'&&wideTop&&extended(upper),-5,'S-proportion-taper');
 if(base&&layer){add(broad(base)&&compact(layer),-10,'S-layer-volume');add(cropped(layer)&&extended(base)&&!['tee','longsleeve'].includes(base.subtype),-6,'S-layer-length')}
 if(outer){const inner=layer||base;add(broad(inner)&&compact(outer),-9,'S-outer-volume')}
 add(wideBottom&&shoe?.shoe_shape==='chunky',7,'S-shoe-volume');
 add(wideBottom&&shoe?.shoe_shape==='sleek',-8,'S-shoe-sleek');
 add(bottom?.leg_profile==='straight'&&shoe?.shoe_shape==='balanced',4,'S-shoe-balance');
 add(bottom?.leg_profile==='tapered'&&shoe?.shoe_shape==='chunky',-5,'S-shoe-taper');
 const textured=items.filter(p=>p.surface_profile==='rough'||p.texture==='textured'),smooth=items.filter(p=>p.surface_profile==='smooth'||p.texture==='smooth'),shine=items.filter(p=>p.surface_profile==='shine');
 add(textured.length>0&&smooth.length>0,6,'S-texture-contrast');
 add(textured.length>=3,-5,'S-texture-overload');
 add(shine.length>=2,-9,'S-shine-overload');
 const heavy=items.filter(p=>p.fabric_weight==='heavy'||p.weight==='heavy'),light=items.filter(p=>p.fabric_weight==='light'||p.weight==='light');
 add(heavy.length>=2&&light.length===0&&wideBottom&&wideTop,-5,'S-weight-volume');
 add(bottom?.fabric_weight==='light'&&upper?.fabric_weight==='heavy'&&!outer,-4,'S-weight-mismatch');
 const strong=items.filter(p=>p.accent_level==='high'||p.designer_statement||p.print_scale==='bold'),medium=items.filter(p=>p.accent_level==='medium'&&!strong.includes(p));
 add(strong.length===1&&medium.length===0,6,'S-accent-focus');
 add(strong.length>1,-16*(strong.length-1),'S-accent-conflict');
 add(strong.length>=1&&medium.length>=1,-6*medium.length,'S-accent-support');
 const patterns=items.filter(p=>p.print_scale==='bold'||['stripe','check','print'].includes(p.pattern));
 add(patterns.length>=2&&patterns.some(p=>p.print_scale==='bold'),-9,'S-pattern-conflict');
 add(patterns.length>=2&&patterns.every(p=>p.print_scale==='subtle'),4,'S-pattern-subtle');
 const vivid=items.filter(p=>p.color_tone==='vivid'),muted=items.filter(p=>p.color_tone==='muted');
 add(vivid.length>=2,-7,'S-tone-vivid');
 add(muted.length>=2&&vivid.length===0,4,'S-tone-muted');
 add(vivid.length&&muted.length&&new Set([...vivid,...muted].map(p=>p.color_family)).size>1,-4,'S-tone-contrast');
 const warm=items.filter(p=>p.color_temperature==='warm'),cool=items.filter(p=>p.color_temperature==='cool');
 add(warm.length>=2&&!cool.length,4,'S-tone-warm');add(cool.length>=2&&!warm.length,4,'S-tone-cool');
 // Photo signals only refine rankings; never override catalog color or mandatory rules.
 const visual=items.map(p=>({p,v:trustedVisual(p)})).filter(x=>x.v);
 const isolatedVisual=visual.filter(({v})=>v.method!=='pose-region');
 const strongVisual=isolatedVisual.filter(({v})=>v.saturation>.52&&v.contrast>.24);
 add(strongVisual.length>1,-5,'V-accent');
 add(visual.length>=2&&visual.every(({v})=>v.saturation<.28)&&visual.some(({v})=>v.lightness>.55)&&visual.some(({v})=>v.lightness<.35),3,'V-tonal-contrast');
 add(isolatedVisual.some(({v})=>v.texture_signal>.075)&&isolatedVisual.some(({v})=>v.texture_signal<.025),3,'V-texture-contrast');
 return {score,rules}
}
// Local taste model: bounded, reversible feedback, no user identity or external service.
const TASTE_DAY=86400000,TASTE_MAX_EVENTS=240,TASTE_HALF_LIFE=60;
function tasteFeatures(p){
 if(!p||typeof p!=='object')return [];
 const features=new Map(),add=(k,v,w)=>{if(typeof v==='string'&&v&&v!=='unknown'&&v.length<=120)features.set(k+':'+v,w)};
 const cat=p.category||'';
 for(const c of (p.colors?.length?p.colors:[p.color_family])){add('color',c,.8);add(cat+':color',c,1)}
 const f=p.fit_profile&&p.fit_profile!=='unknown'?p.fit_profile:({wide:'relaxed',straight:'regular',fitted:'fitted'}[p.fit]||'unknown');
 if(cat!=='shoe'){add('fit',f,.8);add(cat+':fit',f,1.3)}
 add(cat+':shape',p.leg_profile,1.3);add(cat+':length',p.hem_length,.7);add(cat+':type',p.subtype,1.2);
 add(cat+':material',p.material_family,.65);add(cat+':texture',p.surface_profile,.5);
 add(cat+':pattern',p.print_scale&&p.print_scale!=='unknown'?p.print_scale:p.pattern,.65);
 add(cat+':accent',p.accent_level,.55);add(cat+':shoe',p.shoe_shape,1);add('brand',productStore(p),.45);
 return [...features];
}
function normalizeTaste(value,now=Date.now()){
 const raw=value&&typeof value==='object'?value:{},events=[],seen=new Set();
 for(const ev of (Array.isArray(raw.events)?raw.events:[]).slice(-TASTE_MAX_EVENTS)){
  if(!ev||typeof ev.id!=='string'||ev.id.length>2000||seen.has(ev.id)||!Number.isFinite(ev.at)||ev.at>now+TASTE_DAY||now-ev.at>180*TASTE_DAY||!Array.isArray(ev.signals))continue;
  const signals=ev.signals.filter(x=>Array.isArray(x)&&typeof x[0]==='string'&&x[0].length<=160&&Number.isFinite(x[1])&&Math.abs(x[1])<=20).slice(0,100);
  if(signals.length){events.push({id:ev.id,at:ev.at,signals});seen.add(ev.id)}
 }
 return {enabled:raw.enabled!==false,events}
}
function updateTaste(value,id,actions,now=Date.now()){
 const state=normalizeTaste(value,now);if(!state.enabled)return state;
 if(typeof id!=='string'||!id||id.length>2000)return state;
 // Null actions remove the exact earlier lock event, not an unrelated preference.
 if(actions===null)return {...state,events:state.events.filter(ev=>ev.id!==id)};
 if(state.events.some(ev=>ev.id===id))return state;
 const signals=new Map();
 for(const action of (Array.isArray(actions)?actions:[])){
  const items=Array.isArray(action.items)?action.items:[],weight=Number(action.weight);
  if(!items.length||!Number.isFinite(weight)||Math.abs(weight)>5)continue;
  const part=new Map();
  for(const item of items)for(const [key,w] of tasteFeatures(item))part.set(key,Math.max(part.get(key)||0,w));
  // One outfit is one signal per feature, even if several garments share it.
  for(const [key,w] of part)signals.set(key,(signals.get(key)||0)+w*weight);
 }
 const clean=[...signals].filter(([,n])=>Math.abs(n)>.01).map(([k,n])=>[k,Math.max(-20,Math.min(20,n))]);
 if(!clean.length)return state;
 return {...state,events:[...state.events,{id,at:now,signals:clean}].slice(-TASTE_MAX_EVENTS)}
}
function tasteWeights(value,now=Date.now()){
 const state=normalizeTaste(value,now),weights=Object.create(null);if(!state.enabled)return weights;
 for(const ev of state.events){const decay=Math.pow(.5,Math.max(0,now-ev.at)/(TASTE_HALF_LIFE*TASTE_DAY));for(const [key,w] of ev.signals)weights[key]=(weights[key]||0)+w*decay}
 for(const key of Object.keys(weights))weights[key]=Math.max(-12,Math.min(12,weights[key]));
 return weights
}
function tasteAdjustment(p,weights,prefs){
 if(!weights)return 0;let n=0,total=0;
 for(const [key,w] of tasteFeatures(p)){
  // Explicit choices override learning in their own dimension.
  if(prefs.fit!=='any'&&key.endsWith(':fit:'+ (p.fit_profile||'')))continue;
  if(prefs.fit!=='any'&&(key.startsWith('fit:')||key.includes(':fit:')))continue;
  if((prefs.preferred.length||prefs.excluded.length)&&(key.startsWith('color:')||key.includes(':color:')))continue;
  n+=(Number(weights[key])||0)*w;total+=w;
 }
 return total?Math.max(-5,Math.min(5,n/total*.7)):0
}
// Evidence used for ranking. Keep measurements out of products, shared links and saved filters.
const styleDirections={auto:'Любой стиль',classic:'Классика',smart:'Смарт-кэжуал',casual:'Повседневный',street:'Стритвир',minimal:'Минимализм',utility:'Утилитарный'};
const expressions={mix:'Разные',base:'Базовые',accent:'С акцентом',bold:'Смелые'};
function ownDescription(text){
 return String(text||'').replace(/<[^>]*>/g,' ').toLowerCase().replaceAll('ё','е')
 .replace(/(?:без (?:утеплителя|утепления)|неутеплен[а-я]*)/g,'демисезонный')
 .split(/сочетайте|сочетать с|комбинируйте|комбинировать с|носите с|носить с|идеально сочетается|на модели также|образ дополнен|на фото также|дополните образ|в сочетании с|комплект на модели|style with|pair with|wear with|параметры модели|размер на модели|рост модели|обмеры изделия/iu)[0].replace(/(?:без|отсутстви[ея])\s+(?:(?:броск[а-я]*|крупн[а-я]*|контрастн[а-я]*|ярк[а-я]*|графическ[а-я]*)\s+)?(?:принт[а-я]*|рисунк[а-я]*|логотип[а-я]*)/g,'однотонный')
}
function primaryType(n){
 const first=n.match(/(?:^|[^а-яa-z])(рубашк[а-я]*|футболк[а-я]*|поло|лонгслив[а-я]*|брюк[а-я]*|джинсы|штан[а-я]*|джоггер[а-я]*|пиджак[а-я]*|куртк[а-я]*|кардиган[а-я]*|джемпер[а-я]*|свитер[а-я]*|худи|свитшот[а-я]*|кед[ыа]|кроссовки|пальто|лоферы|ботинки|бомбер|пуховик|толстовк[а-я]*)(?=$|[^а-яa-z])/iu);
 return first?match(TYPES,first[1]):null
}
const garmentCache=new WeakMap();
function guide(p){
 let g=garmentCache.get(p);if(g)return g;
 const t=ownDescription([p.name,p.material,p.attributes,p.description].map(v=>typeof v==='object'?JSON.stringify(v):v).join(' ')),sub=p.subtype;
 const rough=/фланел|вельвет|замш|твид|букле|косами|рубчик|вязан|вязк|suede|corduroy|flannel|tweed/.test(t)||p.surface_profile==='rough';
 const rigid=/деним|канвас|вельвет|твил|canvas|denim|corduroy/.test(t)||sub==='denim';
 const airy=/льнян|(?:^|[^а-я])(?:лен|льна|льном)(?:$|[^а-я])|муслин|сирсакер|linen|seersucker/.test(t)||p.material_family==='linen';
 const winter=p.warmth==='warm'||/зимн[ияе]|подкладк[аи] из меха|на меху|шерпа|с начесом|пуховик|утеплител/.test(t)||p.category==='outer'&&/дубленк|shearling|sheepskin coat/.test(ownDescription(p.name))&&!/демисезонн|без подкладки|unlined|lightweight/.test(t);
 const heavy=p.weight==='heavy'||p.fabric_weight==='heavy'||winter||/крупн[а-я]* вязк|драп[а-я]* пальто|плотн[а-я]* футер/.test(t);
 const fine=/поплин|оксфордск|меринос|кашемир|гладк[а-я]* (?:кож|шерст|ткан)|worsted|poplin|merino/.test(t)||p.surface_profile==='smooth';
 const relaxed=p.fit_profile==='oversize'||p.fit_profile==='relaxed'||p.leg_profile==='wide'||p.leg_shape==='wide'||p.fit==='wide';
 const cropped=p.hem_length==='cropped'||p.length==='short',long=p.hem_length==='long'||p.length==='long';
 const sports=p.category==='bottom'&&/футер|флисов|трико из|для трениров/.test(t)||['jogger','hoodie','sweatshirt'].includes(sub)||p.athletic_bottom||/спортивн[а-я]* (?:брюк|костюм|куртк)|олимпийк|беговы[ех] кроссов/.test(t);
 const work=sub==='cargo'||p.pockets==='utility'||/карго|парка|анорак|рипстоп|карман[а-я]* с клапан|утилитар|ripstop|utility|workwear|накладн[а-я]* боков[а-я]* карман/.test(t);
 const tailoring=/чинос|чинoс|chino|защип|со складк|стрелк|костюмн|шерст|классическ/.test(t);
 const dress=['blazer','tailored','leather_shoe','coat'].includes(sub)||/со стрелк|костюмн|делов[а-я]+ (?:рубаш|брюк)|двубортн|оксфорды|смокинг/.test(t);
 const print=editorialFacts25(p).characterPrint||p.print_scale==='bold'||p.pattern==='print'||/граффит|крупн[а-я]* логотип|контрастн[а-я]* вышивк|тай.дай|камуфляж|tie.dye/.test(t);
 const loud=print||p.characteristics?.motif==='character'||p.characteristics?.multicolor==='yes'||/mnogocvetnyi|raznocvetnyi|разноцветн|многоцветн/.test(t+' '+String(p.url).split(/[?#]/)[0])||p.designer_statement||p.accent_level==='high'||p.color_tone==='vivid'||p.surface_profile==='shine'||/рван[а-я]* джинс|стразы|пайетк|деконструк|неонов/.test(t);
 const accent=loud||p.accent_level==='medium'||(p.colors?.length?p.colors:[p.color_family]).some(c=>!['unknown','blue'].includes(c)&&!PALETTE_BASE.has(c));
 const street=sports||work||p.fit_profile==='oversize'||p.shoe_shape==='chunky'||print||/бомбер|варсити|багги|скейт|boxy|baggy/.test(t);
 const basic=['tee','longsleeve','polo','denim','shirt','sneaker','jumper','cardigan','sweater','turtleneck'].includes(sub)||/чинос|чиносы|chino/.test(t);
 const fitted=p.fit_profile==='fitted'||p.fit==='fitted';
 const tech=/мембран|проклеенн[а-я]* шв|софтшелл|штормовк|softshell|gore.tex/.test(t);
 const light=p.fabric_weight==='light'||p.weight==='light'||airy;
 const streetBottom=p.category==='bottom'&&relaxed&&!dress;
 const direction={
 classic:sports||work||loud||/бомбер|ветровк|багги|байкер|олимпийк|дутые/.test(t)||sub==='sneaker'||sub==='denim'||sub==='sandal'||tech||p.fit_profile==='oversize'?-100:dress||tailoring?9:sub==='shirt'||p.material_family==='wool'?6:['tee','longsleeve'].includes(sub)?-5:0,
 smart:sports||loud||tech||work||/рваные|багги/.test(t)?-100:dress||['polo','shirt','cardigan','jumper'].includes(sub)?7:basic?3:0,
 casual:basic?6:dress?-4:sports?2:0,
 street:sub==='leather_shoe'||sub==='blazer'?-100:street?9:streetBottom||sub==='sneaker'?6:dress?-7:fitted?-4:0,
 minimal:loud||work||p.pattern==='check'?-100:p.pattern==='stripe'?-4:basic||fine?5:0,
 utility:sub==='leather_shoe'||sub==='blazer'||sub==='tailored'?-100:work||tech?10:rigid||sub==='boot'?6:dress?-8:0
 };
 g={t,tailoring,rough,rigid,airy,winter,heavy,fine,relaxed,cropped,long,sports,work,dress,print,loud,accent,street,basic,fitted,tech,light,streetBottom,direction};
 garmentCache.set(p,g);return g
}
function sizeTokens(s,shoe){
 const tokens=String(s??'').trim().toUpperCase().replace(/(\d),(\d)/g,'$1.$2').split(/[\s/|;,]+/);
 return tokens.filter(x=>shoe?/^(?:EU)?\d{2}(?:\.5)?$/.test(x):/^(?:XXS|XS|S|M|L|XL|XXL|XXXL|[2-6]XL|W\d{2}|\d{2})$/.test(x)).map(x=>x.replace(/^EU/,'').replace(/^2XL$/,'XXL').replace(/^3XL$/,'XXXL'))
}
let stylistProfile={},sizingCache=new WeakMap();
function setStylistProfile(data={}){
 const num=(v,a,b)=>{const n=Number(String(v||'').replace(',','.'));return n>=a&&n<=b?n:null};
 stylistProfile={height:num(data.height,135,230),weight:num(data.weight,35,230),shoes:sizeTokens(data.shoes,true),top:sizeTokens(data.top,false),bottom:sizeTokens(data.bottom,false)};
 sizingCache=new WeakMap()
}
function fitEvidence(p){
 if(privateRows.has(p))return {points:0};
 const cached=sizingCache.get(p);if(cached)return cached;
 const g=guide(p),shoe=p.category==='shoe',leg=p.category==='bottom',want=stylistProfile[shoe?'shoes':leg?'bottom':'top']||[];
 const range=p.personal?undefined:p.availableSizes??p.available_sizes??p.inStockSizes;
 // Compare only like-for-like systems. A model's size does not represent stock.
 const stock=Array.isArray(range)?range.filter(x=>x!=null&&x.available!==false&&x.inStock!==false).flatMap(x=>sizeTokens(typeof x==='object'?x.label??x.size:x,shoe)):[];
 const matched=want.some(x=>stock.includes(x)),family=x=>/^\d/.test(x)?'numeric':x.startsWith('W')?'waist':'letter';
 const mismatch=!matched&&Array.isArray(range)&&range.length>0&&(range.every(x=>x?.available===false||x?.inStock===false)||want.some(x=>stock.some(y=>family(x)===family(y))));
 let points=matched?12:mismatch?-30:0;
 const {height:h,weight:w}=stylistProfile;
 // Relative sizing cues only. No inference of chest, waist, inseam or exact size from weight.
 if(!shoe&&h){
  if(h<171)points+=leg?(p.rise==='high'?4:p.rise==='low'?-3:0):g.cropped?4:g.long&&g.relaxed?-4:0;
  if(h>187)points+=g.cropped?-3:g.long?3:0;
  if(w){const room=w/(h*h/10000);
   if(room>=26)points+=g.fitted?-4:p.fit_profile==='regular'||p.fit_profile==='relaxed'?3:0;
   if(room<21)points+=p.shoulder_profile==='structured'||g.rigid?2:0
  }
 }
 const out={points,matched,mismatch};sizingCache.set(p,out);return out
}
function directionScore(p,prefs){return guide(p).direction[prefs.direction]||0}
function capsuleBase(p){
 const a=guide(p);
 return (a.basic?3:0)+(PALETTE_BASE.has(p.color_family)||p.subtype==='denim'?5:0)-(a.loud?18:a.accent?8:0)-(p.color_family==='unknown'?6:0)-(a.long&&a.relaxed?3:0)
}
function styleReview(items,prefs,season){
 const bottom=items.find(p=>p.category==='bottom'),base=items.find(p=>p.category==='top'),layer=items.find(p=>p.category==='layer'),outer=items.find(p=>p.category==='outer'),shoe=items.find(p=>p.category==='shoe');
 const traits=items.map(guide),b=guide(bottom),u=guide(outer||layer||base),s=shoe&&guide(shoe);
 const d=prefs.direction,accent=traits.filter(g=>g.accent).length,statement=traits.filter(g=>g.loud).length;
 if(base?.subtype==='shirt'&&layer&&/кардиган[- ]поло|воротник[а-я]* поло|polo collar/.test(guide(layer).t))return null;
 const coherentRock=bottom?.characteristics?.rockSignal&&outer?.characteristics?.rockSignal&&[base,layer].filter(Boolean).every(p=>['black','gray','white','navy'].includes(p.color_family)&&!['accent','character'].includes(p.characteristics?.visualRole));
 if((statement>1&&prefs.expression!=='bold'&&!coherentRock)||items.some(p=>!seasonAllows(p,season,prefs)))return null;
 if(d==='classic'&&(!items.some(p=>p.category!=='shoe'&&(guide(p).dress||guide(p).tailoring||['shirt','turtleneck','polo'].includes(p.subtype)))||['tee','longsleeve'].includes(base?.subtype)&&(!layer||layer.subtype==='blazer')))return null;
 if(d==='smart'&&!traits.some(g=>g.dress&&g!==s)&&!items.some(p=>['polo','shirt','jumper','cardigan','turtleneck'].includes(p.subtype)))return null;
 if(d==='street'&&!traits.some(g=>g.street)&&!(b.streetBottom&&shoe?.subtype==='sneaker'))return null;
 if(d==='street'&&outer?.subtype==='coat'&&!traits.some(g=>g.sports||g.print||g.work))return null;
 if(d==='utility'&&!traits.some(g=>g.work||g.tech)&&!(b.rigid&&shoe?.subtype==='boot'&&traits.some(g=>g.rough&&g!==b)))return null;
 if(d==='casual'&&(!traits.some(g=>g.basic||g.sports)||traits.filter(g=>g.dress).length>=3))return null;
 if(d==='minimal'&&traits.some(g=>g.accent||g.sports&&g===b))return null;
 if(layer&&!base&&['blazer','cardigan'].includes(layer.subtype))return null;
 if(base&&layer&&guide(base).heavy&&guide(layer).fitted||outer&&layer&&guide(layer).heavy&&u.fitted)return null;
 if(b.sports&&(s?.dress||u.dress)||b.dress&&traits.some(g=>g.sports)&&d!=='street'&&prefs.expression!=='bold')return null;
 let points=0,rules=[];
 function add(test,n,rule){if(test){points+=n;rules.push(rule)}}
 const contrast=traits.some(g=>g.rough&&traits.some(q=>q!==g&&(q.fine||q.rigid)));
 const scale=b.relaxed&&(u.cropped||u.fine&&!u.long||!!s&&shoe.shoe_shape==='chunky');
 const expressive=accent||scale||contrast||traits.some(g=>g.work||g.cropped||g.streetBottom);
 add(season==='winter'&&outer&&u.winter,18,'warm-outer');
 add(season==='winter'&&outer&&!u.winter&&u.light,-23,'thin-outer');
 add(season==='winter'&&shoe&&s.winter,14,'warm-shoes');
 add(season==='winter'&&shoe&&/полуботин|низк[а-я]* кед/.test(s.t)&&!s.winter,-18,'low-shoes');
 add(season==='summer'&&base&&['tee','shirt','polo'].includes(base.subtype)&&base.sleeve_length!=='long',9,'light-base');
 add(season==='summer'&&traits.some(g=>g.airy)&&!traits.some(g=>g.heavy),6,'summer-weight');
 add(d==='classic'&&b.tailoring,11,'tailoring');
 add(d==='street'&&b.relaxed&&shoe?.subtype==='sneaker',13,'street-volume');
 add(d==='utility'&&traits.some(g=>g.work),16,'workwear');
 add(contrast,7,'fabric-depth');
 add(b.rigid&&traits.some(g=>g!==b&&(g.rough||g.work)),6,'denim-texture');
 add(b.airy&&traits.some((g,i)=>items[i].category!=='bottom'&&items[i].category!=='shoe'&&(g.light||g.airy)),7,'summer-fabrics');
 add(b.dress&&s?.dress&&!s.heavy,6,'formal-line');
 add(b.relaxed&&u.cropped&&bottom.rise==='high',8,'waist-line');
 add(b.relaxed&&u.long&&bottom.rise==='low',-12,'low-long');
 add(b.airy&&traits.some(g=>g.winter)||b.heavy&&u.airy,-17,'season-clash');
 add(outer&&u.light&&layer&&guide(layer).heavy,-13,'layer-weight');
 add(outer&&u.tech&&b.dress,-10,'contrast-formality');
 add(traits.some(g=>g.work)&&traits.some(g=>g.rigid||g.tech)&&s&&!s.dress,6,'utility-line');
 add(accent===1,6,'single-focus');
 add(accent>1,-14,'busy');
 add(items.some(p=>p.color_family==='unknown'),-4,'verify-colour');

 const patterned=items.filter(p=>p.print_scale==='bold'||['stripe','check','print'].includes(p.pattern));
 if(patterned.length>1){
  if(prefs.expression!=='bold'&&patterned.some(p=>guide(p).print)&&patterned.every(p=>p.print_scale!=='subtle'))return null;
  add(patterned.every(p=>p.print_scale==='subtle'),-8,'pattern-scale')
 }
 if(prefs.expression==='accent')points+=accent===1?42:contrast?9:-12;
 if(prefs.expression==='bold')points+=(statement===1?38:accent===1?24:expressive?0:-14)+(scale?19:0)+(contrast?8:0);
 return {points,rules,mood:accent?'accent':expressive?'detail':'base'}
}

const normalizedPrefs27=new WeakSet();
function normalizePreferences(value){
 if(value&&typeof value==='object'&&normalizedPrefs27.has(value))return value;
 const p=value&&typeof value==='object'?value:{},colors=new Set(COLORS.map(([k])=>k));
 const list=v=>[...new Set(Array.isArray(v)?v.filter(x=>colors.has(x)):[])].sort();
 const excluded=list(p.excluded);const temperature=p.temperature!==null&&p.temperature!==undefined&&p.temperature!==''&&Number.isFinite(Number(p.temperature))?Math.max(-60,Math.min(60,Number(p.temperature))):null;const result={temperature,recentProductUrls:[...new Set(Array.isArray(p.recentProductUrls)?p.recentProductUrls.filter(x=>typeof x==='string'):[])].slice(-240),includeShoes:p.includeShoes!==false,ignoreProfile:p.ignoreProfile===true,direction:Object.hasOwn(styleDirections,p.direction)?p.direction:'auto',expression:Object.hasOwn(expressions,p.expression)?p.expression:'mix',fit:['regular','relaxed','oversize'].includes(p.fit)?p.fit:'any',preferred:list(p.preferred).filter(c=>!excluded.includes(c)),excluded};normalizedPrefs27.add(result);return result;
}
function preferenceAllowed(p,prefs){
 if(p.category==='top'&&!p.personal&&/(?:нательн|бельев)[а-яё]*\s+(?:футболк|майк)|(?:футболка|майка)\s+(?:нательная|бельевая)|\bundershirts?\b/i.test(p.name))return false;
 if(prefs.includeShoes===false&&p.category==='shoe')return false;
 if(directionScore(p,prefs)<=-100||fitEvidence(p).mismatch||prefs.expression==='base'&&guide(p).accent)return false;
 if(!prefs.excluded.length)return true;
 const colors=p.colors?.length?p.colors:[p.color_family];
 // Unknown colors cannot be certified against an explicit exclusion.
 return p.color_family!=='unknown'&&!colors.some(c=>prefs.excluded.includes(c));
}
// Review from the first twenty editorial outfits. Hard conflicts are handled in layeringAllowed;
 // these bounded scores improve ranking without banning a store or an entire style.
function stylist25Review(items,prefs,season){
 const b=items.find(p=>p.category==='bottom'),t=items.find(p=>p.category==='top'),l=items.find(p=>p.category==='layer'),o=items.find(p=>p.category==='outer'),
 B=editorialFacts25(b),T=editorialFacts25(t),L=editorialFacts25(l),O=editorialFacts25(o),bc=b?.characteristics||{},lc=l?.characteristics||{},oc=o?.characteristics||{};
 let points=0,severity=0,rules=[];
 const add=(yes,n,r,sev=0)=>{if(yes){points+=n;rules.push(r);severity+=sev}};
 const street=prefs.direction==='street'||prefs.direction==='utility',classic=['classic','smart'].includes(prefs.direction);
 const wide=['wide','relaxed'].includes(bc.legWidth)||['wide','relaxed'].includes(b?.leg_profile)||b?.fit==='wide';
 const straight=bc.legWidth==='straight'||b?.leg_profile==='straight'||b?.leg_shape==='straight';
 const slimpants=['skinny','slim','tapered'].includes(bc.legWidth)||['skinny','tapered'].includes(b?.leg_shape);
 const cropped=o&&(o.length==='short'||o.hem_length==='cropped'||/бомбер|bomber/i.test(o.name));
 const technical=O.technical, cleanTop=!T.graphic&&!L.graphic, colors=new Set(items.flatMap(p=>p.colors?.length?p.colors:[p.color_family]));
 const earthy=[...colors].every(c=>['brown','beige','olive','green','white','black','gray','unknown'].includes(c));
 const quietOuter=o&&!O.graphic&&!O.technical&&!O.formalOuter;
 add(wide&&!classic,13,'S25-relaxed-bottom');
 add(straight&&!classic,7,'S25-straight-bottom');
 add(slimpants&&!classic,-13,'S25-narrow-bottom');
 add(wide&&cropped,12,'S25-relaxed-crop');
 add(wide&&l&&oc.visualVolume==='close'&&lc.visualVolume==='roomy',-17,'S25-tight-outer',2);
 add(B.pocketReviewed||B.cuff&&B.sportBottom,street?2:-8,'S25-sport-cuff');
 add(B.skate&&technical&&cleanTop,10,'S25-skate-coherence');
 add(L.polo&&technical,-20,'S25-polo-technical',2);
 add(o&&O.formalOuter&&l&&L.graphic&&!street,-21,'S25-formal-graphic',2);
 add(o&&O.formalOuter&&l&&l.subtype==='hoodie',-15,'S25-formal-hoodie',1);
 add(o&&quietOuter&&l&&L.characterPrint,-10,'S25-quiet-outer-graphic',1);
 add(t&&T.graphic&&l,-10,'S25-hidden-print');
 add(t&&T.graphic&&l&&L.graphic,-16,'S25-double-print',1);
 add(l&&o&&(L.hood||l.subtype==='hoodie')&&O.hood,-7,'S25-double-hood');
 add(t&&t.subtype==='shirt'&&technical&&!street&&t.fit_profile!=='relaxed',-10,'S25-formal-technical',1);
 add(l&&L.polo&&B.streetBottom,-25,'S25-polo-sport',2);
 add(l&&l.subtype==='knit_vest'&&t?.subtype==='shirt',8,'S25-knit-vest-shirt');
 add(l&&l.subtype==='knit_vest'&&t?.subtype==='tee'&&!T.graphic,6,'S25-knit-vest-tee');
 add(earthy&&colors.has('brown')&&(colors.has('green')||colors.has('olive')||colors.has('white'))&&cleanTop,10,'S25-earthy-harmony');
 add(earthy&&b?.color_family==='brown'&&l?.color_family==='brown'&&o&&cleanTop,10,'S25-tonal-brown');
 add(wide&&b?.subtype==='denim'&&o&&cleanTop,8,'S25-denim-modern');
 add(season==='winter'&&o&&!O.padded&&!guide(o).winter,-9,'S25-warmth-unverified');
 return {points:Math.max(-80,Math.min(45,points)),severity:Math.min(6,severity),rules};
}
function editorialStoreWeight25(p,prefs){
 const f=editorialFacts25(p),h=productStore(p),c=p.characteristics||{},relaxed=['wide','relaxed','straight'].includes(c.legWidth)||['wide','straight','relaxed'].includes(p.leg_profile)||['wide','straight'].includes(p.leg_shape);
 // Small evidence-based prior; user filters and actual compatibility still dominate.
 let value=0;
 if(h==='stockmann.ru'&&p.category==='bottom'&&relaxed&&!f.sportBottom&&!f.cuff)value+=3;
 if(h==='stockmann.ru'&&p.category==='layer'&&['jumper','cardigan','sweater'].includes(p.subtype)&&!f.graphic)value+=2;
 if(h==='superstep.ru'&&(['street','utility'].includes(prefs.direction)||prefs.direction==='auto')&&(f.skate||f.technical||p.subtype==='hoodie')&&!f.characterPrint)value+=3;
 if(h==='snowqueen.ru'&&((p.category==='bottom'&&relaxed&&!f.sportBottom)||(p.category==='layer'&&!f.graphic&&['jumper','cardigan','sweater'].includes(p.subtype))))value+=3;
 return value;
}
// Editorial decisions from reviewed outfits; exact URL identities, not prices or partner status.
const REVIEW26=Object.freeze({
 'stockmann.ru/product/5375566-kurtka-dzhinsovaya-dunst':{role:'outer',denimOuter:true},
 'stockmann.ru/product/5312713-dzhinsy-john-richmond':{vivid:true},
 'stockmann.ru/product/5696180-dzhinsy-levi-s':{wide:true,prior:3},
 'stockmann.ru/product/5773175-dzhinsy-levi-s':{wide:true,prior:3},
 'stockmann.ru/product/5784127-kurtka-uteplennaya-lerros':{work:true,warm:true,prior:3},
 'stockmann.ru/product/5362423-kurtka-dzhinsovaya-colorplay':{denimOuter:true,prior:2},
 'superstep.ru/product/an852428608_1':{training:true,sheer:true},
 'superstep.ru/product/an852416504_1':{sport:true,cuff:true},
 'superstep.ru/product/an852547321_1':{sport:true,cuff:true},
 'superstep.ru/product/an872538508_1':{work:true,wide:true,prior:2},
 'superstep.ru/product/an872538508_2':{work:true,wide:true,prior:2}
});
const memo26=new WeakMap();
function facts26(p){
 if(!p)return {};
 const cached=memo26.get(p);if(cached)return cached;
 const key=String(p.url||'').replace(/^https?:\/\/(?:www\.)?/i,'').split(/[?#]/)[0].replace(/\/$/,'').toLowerCase(),review=REVIEW26[key]||{};
 const name=String(p.name||'').toLowerCase(),own=ownDescription([p.name,p.description].join(' ')),ed=editorialFacts25(p),g=guide(p),c=p.characteristics||{},v=trustedVisual(p);
 const narrow=['slim','skinny','tapered'].includes(c.legWidth)||['slim','skinny','tapered'].includes(c.shape)||['skinny','tapered'].includes(p.leg_shape)||/заужен|slim.fit|skinny|tapered|сужение штанин/.test(own)||review.cuff||garment27(p).review.narrow;
 const wide=!narrow&&(review.wide||['wide','relaxed'].includes(c.legWidth)||['wide','relaxed'].includes(c.shape)||['wide','relaxed'].includes(p.leg_profile)||p.fit==='wide'||/baggy|широк[а-я]* (?:брюк|джинс|брючин|штанин)/.test(own));
 const straight=!narrow&&!wide&&(c.legWidth==='straight'||c.shape==='straight'||p.leg_shape==='straight'||p.leg_profile==='straight');
 const hue=String([p.color,p.color_family,p.color_tone,p.name].join(' ')).toLowerCase();
 const vivid=!!(review.vivid||p.color_tone==='vivid'||/ярко[- ]?|кобальт|электрик|неонов|electric|cobalt|bright|vivid/.test(hue)||/ярко[- ]?(?:син|зелен|красн|желт)|насыщенн[а-я]* (?:син|зелен|красн)|cobalt|electric.blue/.test(own)||v&&v.confidence==='high'&&v.saturation>=.72&&v.lightness>.20);
 const denimOuter=p.category==='outer'&&(review.denimOuter||/джинсов[а-я]* куртк|denim jacket/.test(own)||p.material_family==='denim');
 const training=p.category==='outer'&&(review.training||/тренировочн|для трениров|бегов[а-я]* |running jacket|training jacket|полупрозрачн|прозрачн[а-я]* (?:ткан|ветровк)/.test(own));
 const sport=p.category==='bottom'&&(review.sport||ed.sportBottom||/кросс.тренинг|tracksuit|для трениров/.test(own));
 const cuff=p.category==='bottom'&&(review.cuff||ed.cuff||c.cuff==='elastic');
 const graphic=ed.graphic||g.print||c.details==='bold_graphic'||c.motif==='character';
 const shine=p.surface_profile==='shine'||/глянцев|лакирован|лак\. |glossy|patent leather/.test(own);
 const formal=p.category==='outer'&&ed.formalOuter||p.subtype==='tailored'||p.subtype==='blazer'||p.category==='bottom'&&/чинос|chino|костюмн|со стрелк/.test(own);
 const work=review.work||g.work||denimOuter;
 const technical=(ed.technical||garment27(p).review.technical)&&!training;
 const modes=new Set(['casual']);
 if(!graphic&&!sport&&!training&&!technical&&!vivid&&!shine){modes.add('minimal');if(formal||['cardigan','jumper','shirt','polo','sweater'].includes(p.subtype))modes.add('smart')}
 if(formal&&!graphic&&!sport)modes.add('classic');
 if(wide||graphic||sport||training||technical||work||['hoodie','sweatshirt','denim'].includes(p.subtype)||/бомбер|bomber|варсити/.test(name))modes.add('street');
 if(work||p.subtype==='denim'||wide)modes.add('work');
 if(technical||training||work)modes.add('tech');
 if(sport||training||['hoodie','sweatshirt'].includes(p.subtype))modes.add('sport');
 const thin=ed.lightOuter||training||/ультралегк[а-я]* утеплен|тонк[а-я]* утепл|летн[а-я]* куртк|lightweight insulation/.test(own);
 const warm=!!(review.warm||ed.padded||g.winter||p.warmth==='warm')&&!thin;
 const accent=vivid||graphic||shine||p.designer_statement||p.accent_level==='high';
 const facts={review,wide,straight,narrow,vivid,denimOuter,training,sport,cuff,graphic,shine,formal,work,technical,modes,thin,warm,accent,visual:!!v};
 memo26.set(p,facts);return facts;
}
const roleValid26=new WeakMap();
function validRole26(p){
 if(!p||typeof p!=='object')return false;if(roleValid26.has(p))return roleValid26.get(p);
 const actual=titleRole26(p.name),category=p.category;
 // Distinguish merchandise errors from ordinary top/layer ambiguity (knits, turtlenecks).
 const correct=category==='layer'&&garment27(p).overshirt||actual===category||!actual||(['top','layer'].includes(actual)&&['top','layer'].includes(category));
 const ok=correct&&['top','layer','outer','bottom','shoe'].includes(category);
 roleValid26.set(p,ok);return ok;
}
function stylist26Review(items,prefs,season){
 const b=items.find(p=>p.category==='bottom'),o=items.find(p=>p.category==='outer'),l=items.find(p=>p.category==='layer'),t=items.find(p=>p.category==='top');
 const B=facts26(b),O=facts26(o),L=facts26(l),T=facts26(t),visible=items.filter(p=>p!==t||!l),f=visible.map(facts26);
 const accents=f.filter(x=>x.accent).length,colors=new Set(items.map(p=>p.color_family)),street=prefs.direction==='street'||prefs.direction==='utility',bold=prefs.expression==='bold'||prefs.expression==='accent';
 let dimensions={style:20,shape:19,color:17,modern:11,season:12},rules=[],severity=0,blocked=false;
 const adj=(k,n,r,sev=0)=>{dimensions[k]+=n;rules.push('S26-'+r);severity+=sev};
 const reject=r=>{blocked=true;rules.push('S26-'+r);severity+=4};
 const navyEarth=colors.has('brown')||colors.has('olive');
 const tailored=B.formal||b?.subtype==='tailored';
 if(O.training&&tailored)reject('training-tailoring');
 if(O.training&&l&&['jumper','sweater','cardigan'].includes(l.subtype)&&!L.graphic&&!B.sport){if(O.review.sheer)reject('sheer-training-knit');else adj('style',-15,'training-knit',3)}
 if(B.sport&&B.cuff&&O.shine&&L.graphic)reject('cuffed-shiny-graphic');
 if(B.vivid&&navyEarth) {if(!bold)reject('vivid-earth-clash');else adj('color',-9,'vivid-earth',2)}
 if(B.vivid&&!bold&&!street)adj('color',-13,'vivid-bottom-default',2);
 if(accents>1)adj('style',-Math.min(18,9*(accents-1)),'competing-accents',accents>2?3:1);
 if(O.formal&&L.graphic)adj('style',-11,'formal-graphic',2);
 if(O.formal&&l&&['hoodie','sweatshirt'].includes(l.subtype))adj('style',-10,'coat-sport',2);
 if(O.formal&&l?.subtype==='hoodie'&&B.narrow)adj('style',-12,'coat-hoodie-narrow',3);
 if(B.narrow&&prefs.fit==='any'&&!['classic','smart'].includes(prefs.direction))adj('shape',-9,'narrow-default',1);
 if(B.narrow&&o&&(O.formal||O.shine||o.characteristics?.construction==='puffer'))adj('shape',-8,'narrow-heavy-outer',2);
 if(B.wide||B.straight){adj('shape',5,'modern-bottom');adj('modern',4,'modern-silhouette')}
 if(B.wide&&o&&(o.length==='short'||o.hem_length==='cropped'||/бомбер|bomber/i.test(o.name)))adj('shape',3,'wide-crop');
 const anchor=visible.filter(p=>p.category!=='top'&&p.category!=='shoe').map(facts26);
 const modes=['minimal','smart','street','work','tech','sport','classic'];
 if(anchor.length>=2){const consensus=Math.max(...modes.map(m=>anchor.filter(x=>x.modes.has(m)).length));if(consensus===anchor.length)adj('style',5,'coherent-direction');else if(consensus===1&&anchor.length>=3)adj('style',-7,'mixed-directions',1)}
 if(B.work&&O.work&&!L.graphic)adj('style',5,'workwear-denim');
 if(B.wide&&b?.subtype==='denim'&&O.formal&&!L.graphic)adj('style',4,'relaxed-denim-coat');
 if(b?.subtype==='denim'&&O.denimOuter&&(b.color_family!==o.color_family||/голуб|light.blue/i.test(String(o.color))&&!/голуб|light.blue/i.test(String(b.color))||/голуб|light.blue/i.test(String(b.color))&&!/голуб|light.blue/i.test(String(o.color)))&&!L.graphic)adj('style',4,'double-denim-contrast');
 if(colors.has('brown')&&(colors.has('white')||colors.has('beige'))&&!B.vivid&&!L.graphic)adj('color',3,'brown-tonal');
 if(B.vivid&&accents===1&&bold&&!navyEarth)adj('color',3,'intentional-color');
 if(T.graphic&&l)adj('modern',-9,'hidden-graphic',1);
 const g27=garment27(l),t27=garment27(t);
 const bulky=o&&(O.warm||O.shine||o.characteristics?.construction==='puffer'||o.characteristics?.visualVolume==='roomy'||o.fit_profile==='oversize'||/ma[- ]?1|бомбер|bomber|парка|parka|кожан|leather/.test(garment27(o).own));
 if(B.narrow&&bulky&&prefs.fit!=='regular')adj('shape',-13,'narrow-bulky-outer',3);
 if(O.technical&&l&&['jumper','sweater','cardigan'].includes(l.subtype)&&B.formal)adj('style',-12,'technical-smart',2);
 if(t27.shirt&&l&&t27.light&&g27.open)adj('style',3,'light-shirt-open-knit');
 if(season==='mid'&&l&&!insulatingLayer27(l))adj('season',-5,'not-warm-layer',1);
 if(season==='mid'&&O.warm&&prefs.temperature==null)adj('season',-2,'warm-outer-unspecified-mid');
 if(season==='winter'&&o&&!O.warm)adj('season',-6,'unconfirmed-winter-outer',2);
 if(prefs.temperature!=null&&prefs.temperature>5&&prefs.temperature<18&&l&&o&&O.warm)adj('season',-5,'excess-warmth',1);
 if(t&&l&&['tee','longsleeve'].includes(t.subtype)&&!T.graphic&&season==='mid'&&l.subtype!=='cardigan'&&l.closure!=='zip'&&!g27.overshirt)adj('modern',-4,'optional-hidden-base');
 if(season==='winter'&&o){if(O.thin)reject('winter-light-shell');else if(O.warm)adj('season',3,'verified-warmth');else adj('season',-5,'warmth-unknown',1)}
 if(season==='mid'&&O.warm&&prefs.temperature!==null&&prefs.temperature>14)adj('season',-7,'warm-outer-mild-weather',1);
 if(prefs.temperature!==null&&prefs.temperature<=-8&&o&&!O.warm)adj('season',-7,'cold-warmth-unknown',2);
 const caps={style:25,shape:25,color:20,modern:15,season:15};
 const quality=Object.entries(dimensions).reduce((sum,[k,v])=>sum+Math.max(0,Math.min(caps[k],v)),0);
 return {blocked,quality,points:Math.max(-90,Math.min(35,(quality-72)*2)),severity:Math.min(10,severity),rules};
}
// Editorial audit 2.8: contextual quality, not additive votes for the same trait.
function stylist28Review(items,prefs,season,previousReview,severity){
 const t=items.find(p=>p.category==='top'),l=items.find(p=>p.category==='layer'),b=items.find(p=>p.category==='bottom'),o=items.find(p=>p.category==='outer'),s=items.find(p=>p.category==='shoe');
 const T=facts26(t),L=facts26(l),B=facts26(b),O=facts26(o),S=facts26(s);
 const c=p=>p?.characteristics||{},g=p=>p?garment27(p):{},G=g(l),TG=g(t),OG=g(o);
 const modern=!['classic','smart'].includes(prefs.direction)&&prefs.fit!=='regular',bold=['bold','accent'].includes(prefs.expression),street=['street','utility'].includes(prefs.direction);
 const close=p=>c(p).visualVolume==='close'||p?.fit_profile==='fitted';
 const roomy=p=>c(p).visualVolume==='roomy'||p?.fit_profile==='oversize'||p?.fit_profile==='relaxed';
 const bulky=o&&(roomy(o)||c(o).construction==='puffer'||/пуховик|дут[а-я]* куртк|puffer|oversized bomber/.test(OG.own));
 const knit=l&&['jumper','sweater','cardigan'].includes(l.subtype);
 const tall=p=>['stand','zip-neck','roll','polo','high'].includes(c(p).collarType)||p?.neckline==='high';
 const formalS=s?.subtype==='leather_shoe',trainingS=s&&/для бега|беговы[а-я]* кроссов|для трениров|running shoes|training shoes|trail running/.test(g(s).own);
 const quiet=p=>!p||!facts26(p).graphic&&!facts26(p).vivid&&!facts26(p).shine;
 const visible=[l||t,b,o,s].filter(Boolean);
 let delta=0,issues=0,rules=[];
 const adjust=(yes,n,id,sev=0)=>{if(yes){delta+=n;rules.push('S28-'+id);issues+=sev}};
 adjust(modern&&B.narrow&&bulky,-10,'volume-taper-mismatch',2);
 adjust(modern&&bulky&&knit&&(close(l)||c(l).knitThickness==='fine')&&B.narrow,-9,'three-way-volume-mismatch',2);
 adjust(modern&&bulky&&knit&&close(l)&&!B.narrow,-5,'fine-knit-puffer',1);
 adjust(modern&&(B.wide||B.straight)&&o&&roomy(o)&&!L.graphic,4,'balanced-relaxed');
 adjust(modern&&B.wide&&o&&/бомбер|bomber|укорочен|cropped/.test(OG.own),3,'short-outer-wide-leg');
 adjust(l&&o&&G.hood&&OG.hood,-9,'double-hood',1);
 adjust(l&&o&&tall(l)&&['stand','zip-neck','spread'].includes(c(o).collarType),-8,'neckline-crowding',1);
 adjust(t&&l&&TG.raised&&['jumper','sweater','cardigan','hoodie','sweatshirt'].includes(l.subtype),-9,'hidden-high-neck',1);
 adjust(t&&l&&T.graphic,-10,'hidden-statement',1);
 adjust(t&&l&&t.subtype==='longsleeve'&&l.subtype!=='overshirt'&&!G.open&&!T.graphic,-3,'unnecessary-long-sleeve');
 adjust(t&&l&&t.subtype==='tee'&&quiet(t)&&t.color_family==='white'&&!L.graphic,3,'clean-neutral-underlayer');
 adjust(t&&l&&TG.shirt&&TG.light&&G.open,3,'deliberate-shirt-layer');
 adjust(B.sport&&o&&O.formal,-12,'sport-formal-outer',2);
 adjust(trainingS&&(B.formal||O.formal)&&!street,-11,'performance-shoe-tailoring',2);
 adjust(formalS&&(B.sport||O.training),-12,'formal-shoe-performance',2);
 adjust(o&&O.training&&knit&&!B.sport,-10,'performance-shell-knit',2);
 adjust(o&&O.technical&&B.formal&&!street,-8,'technical-tailoring',1);
 const accents=visible.filter(p=>facts26(p).accent);
 adjust(accents.length>1&&!bold,-Math.min(15,7*(accents.length-1)),'focus-conflict',accents.length>2?2:1);
 adjust(accents.length===1&&visible.filter(p=>p!==accents[0]).every(quiet),3,'one-visible-focus');
 const patterned=visible.filter(p=>c(p).patternIntensity==='strong'||facts26(p).graphic);
 adjust(patterned.length>1&&!bold&&!visible.some(p=>c(p).rockSignal),-8,'pattern-competition',1);
 adjust(o&&c(o).patternKind==='camouflage'&&!street&&!bold&&[b,l||t].some(p=>c(p).visualMaturity==='traditional'||facts26(p).formal),-12,'camo-tailoring',2);
 adjust(prefs.temperature!=null&&prefs.temperature>=12&&prefs.temperature<23&&o&&l&&O.warm,-10,'overheated-stack',2);
 adjust(season==='winter'&&s&&s.subtype==='sneaker'&&prefs.temperature!=null&&prefs.temperature<=0&&!guide(s).winter,-10,'unverified-cold-footwear',2);
 adjust(season==='winter'&&o&&!O.warm,-5,'unverified-winter-shell',1);
 const unknown=visible.filter(p=>p.color_family==='unknown').length;
 adjust(unknown>0,-Math.min(12,4*unknown),'unknown-visible-color');
 const temp=prefs.temperature;
 adjust(b&&guide(b).airy&&temp!=null&&temp<=10,-8,'airy-trousers-cold-weather',2);
 const declaredSummer=b&&/сезон\s*[:=]\s*(?:весна\s*[/,–-]\s*)?лето(?:$|[;,.])/i.test(String(b.attributes||''));
 adjust(declaredSummer&&temp!=null&&temp<=5,-8,'summer-trousers-cold',1);
 adjust(visible.some(p=>/колор.блок|color.block/.test(g(p).own)&&/три|3|четыре|4|несколько|контрастн[а-я]* оттенк/.test(g(p).own)&&(p.colors||[]).length<2),-7,'unverified-colorblock',1);
 // Missing silhouette evidence reduces confidence, never excludes a product by itself.
 const uncertain=Number(!!b&&!B.wide&&!B.straight&&!B.narrow)+Number(!!l&&c(l).visualVolume==='unknown')+Number(!!o&&c(o).visualVolume==='unknown')+Number(!!o&&season==='winter'&&!O.warm);
 const confidence=uncertain===0&&unknown===0?'higher':uncertain+unknown>=3?'limited':'moderate';
 // The earlier editorial dimensions are already bounded; don't sum repeated legacy bonuses into the UI score.
 const quality=Math.round(Math.max(0,Math.min(100,previousReview.quality*.88+3+Math.max(-45,Math.min(7,delta))-Math.min(12,severity*1.5)-Math.min(8,uncertain*2)))*10)/10;
 return {quality,issues,rules,confidence};
}

function editorialWeight26(p,prefs){
 const f=facts26(p);let points=f.review.prior||0;
 if(p.category==='bottom'&&(f.wide||f.straight)&&!f.vivid&&!f.sport)points+=5;
 if(p.category==='bottom'&&f.narrow&&prefs.fit==='any')points-=!['classic','smart'].includes(prefs.direction)&&p.subtype==='denim'?18:5;
 if(f.vivid&&!['bold','accent'].includes(prefs.expression))points-=14;
 if(f.training&&!['street','utility'].includes(prefs.direction))points-=10;
 if(f.sport&&f.cuff&&!['street','utility'].includes(prefs.direction))points-=8;
 return points;
}
function preferenceWeight(p,prefs){
 let n=cutWeight31(p,prefs)+directionScore(p,prefs)+fitEvidence(p).points+editorialStoreWeight25(p,prefs)+editorialWeight26(p,prefs);const colors=p.colors?.length?p.colors:[p.color_family];
 if(colors.some(c=>prefs.preferred.includes(c)))n+=9;
 if(prefs.fit!=='any'&&p.category!=='shoe'){
  const f=p.fit_profile!=='unknown'&&p.fit_profile?p.fit_profile:({wide:'relaxed',straight:'regular',fitted:'fitted'}[p.fit]||'unknown');
  if(f===prefs.fit)n+=12;
  else if(f==='unknown')n+=0;
  else if(prefs.fit==='oversize'&&f==='relaxed'||prefs.fit==='relaxed'&&f==='oversize'||prefs.fit==='regular'&&f==='fitted')n+=4;
  else n-=5;
 }
 return n
}
function evaluate(items,style,season,budget,preferences,learnedWeights){const prefs=normalizePreferences(preferences);if(items.some(p=>!preferenceAllowed(p,prefs)||!validRole26(p)||!seasonAllows(p,season,prefs)))return null;const cats=new Set(items.map(p=>p.category)),subs=new Set(items.map(p=>p.subtype)),colors=new Set(items.flatMap(p=>p.colors?.length?p.colors:p.color_family==='unknown'?[]:[p.color_family])),total=items.reduce((s,p)=>s+Math.round(p.price*100),0)/100,has=(...x)=>x.every(v=>subs.has(v)),any=(...x)=>x.some(v=>subs.has(v)),subset=(x,y)=>[...x].every(v=>y.has(v));if(total>budget||colors.size>3||cats.size!==items.length||items.length<2||!cats.has('bottom')||!['top','layer'].some(v=>cats.has(v))||(has('shorts') && !['summer','any'].includes(season)))return null;if(!layeringAllowed(items))return null;const paletteCheck=paletteTraits(items,colors);if(!paletteCheck.ok)return null;const editorial29=stylist29Review(items,prefs,season,paletteCheck);if(editorial29.blocked)return null;if(has('jogger')&&any('leather_shoe','tailored','blazer','coat','shirt'))return null;if(has('shirt')&&(has('turtleneck')||items.some(p=>p.category==='layer'&&(p.neckline==='high'||p.subtype==='sweater'&&p.neckline==='unknown'))))return null;if(season==='winter'&&has('shirt')&&!cats.has('layer'))return null;if(season==='summer'&&(cats.has('outer')||any('hoodie','coat','turtleneck','boot')))return null;if(season==='winter'&&items.some(p=>p.category==='shoe'&&!['boot','sneaker'].includes(p.subtype)))return null;if(season==='mid'&&any('sandal'))return null;if(style==='classic'&&any('jogger','hoodie'))return null;if(season==='summer'&&items.some(p=>p.weight==='heavy'||p.warmth==='warm'))return null;if(style==='dark_minimal'&&(items.some(p=>p.color_family==='unknown')||!subset(colors,new Set(['black','gray','navy','white']))))return null;const matches=style==='auto'?1:items.filter(p=>p.style_tags.includes(style)).length/items.length;
const unknownColors=items.filter(p=>p.color_family==='unknown').length;
const minimalWithUnverifiedColor=style==='minimal'&&unknownColors>0&&
 subset(colors,NEUTRAL)&&!any('jogger')&&
 items.every(p=>!['stripe','check','print'].includes(p.pattern))&&
 matches+unknownColors/items.length>=.5;
if(style!=='auto'&&matches<.5&&!minimalWithUnverifiedColor)return null;
let score=45+30*matches-16*unknownColors+paletteCheck.score,rules=[];if(paletteCheck.score>0)rules.push('C-harmony');if(paletteCheck.score<0)rules.push('C-contrast');const statements=items.filter(p=>p.designer_statement).length;if(statements===1){score+=5;rules.push('D01')}if(statements>1){score-=18*(statements-1);rules.push('D02')}const add=(ok,n,r)=>{if(ok){score+=n;rules.push(r)}};add(subset(colors,NEUTRAL),12,'C01');add(colors.size===1,3,'C03');add(colors.size===1&&new Set(items.map(p=>p.texture).filter(t=>t&&t!=='unknown')).size>1,3,'C03-texture');add(subset(colors,new Set(['beige','brown','olive','white'])),4,'C02');add(has('tailored','leather_shoe'),5,'F01');add(has('sneaker')&&items.some(p=>p.category==='bottom'&&['denim','cargo'].includes(p.subtype)&&(p.fit==='wide'||['wide','straight'].includes(p.leg_shape))),5,'F02');add(has('shirt')&&items.some(p=>p.category==='layer'&&['cardigan','jumper','sweater'].includes(p.subtype)&&p.neckline!=='high'),4,'L01');add(items.some(p=>p.category==='bottom'&&p.fit==='wide')&&items.some(p=>['top','outer'].includes(p.category)&&['compact','short','fitted'].includes(p.fit)),4,'P01');const bottom=items.find(p=>p.category==='bottom'),base=items.find(p=>p.category==='top'),layer=items.find(p=>p.category==='layer'),outer=items.find(p=>p.category==='outer');const wide=bottom&&(bottom.leg_shape==='wide'||bottom.fit==='wide');add(wide&&outer?.length==='short'&&outer.structure==='structured',6,'P03');add(wide&&[base,layer,outer].some(p=>p?.fit==='wide')&&['auto','utility','summer_relaxed','minimal','dark_minimal'].includes(style),2,'P02');add(base?.color_family==='white'&&['tee','longsleeve'].includes(base.subtype)&&base.fit==='fitted'&&layer?.length==='short'&&base.length==='long',3,'L02');add(bottom?.texture==='smooth'&&[base,layer,outer].some(p=>p?.texture==='textured'),5,'M01');add(style==='utility'&&items.some(p=>p.material_family==='denim')&&items.some(p=>p.material_family==='leather'||p.material_family==='cotton'&&p.weight==='heavy'),5,'M02');if(items.filter(p=>['stripe','check','print'].includes(p.pattern)).length>1){score-=7;rules.push('C-pattern')}if(colors.size===3&&[...colors].filter(c=>!NEUTRAL.has(c)).length>=2){score-=8;rules.push('C-accent')}if(bottom?.pockets==='utility'&&style==='classic'){score-=7;rules.push('F-utility')}if(bottom?.leg_shape==='tapered'&&outer?.length==='short'&&outer.fit==='wide'&&style==='classic'){score-=3;rules.push('P-tapered')}const review=styleReview(items,prefs,season);if(!review)return null;score+=review.points;rules.push(...review.rules);const harmony=styleHarmony(items,style);score+=harmony.score;rules.push(...harmony.rules);const second=stylist21Review(items,prefs);score+=second.points;rules.push(...second.rules);const third=stylist22Review(items,prefs);score+=third.points;rules.push(...third.rules);const fourth=stylist23Review(items,prefs);score+=fourth.points;rules.push(...fourth.rules);const fifth=stylist24Review(items,prefs);score+=fifth.points;rules.push(...fifth.rules);const sixth=stylist25Review(items,prefs,season);score+=sixth.points;rules.push(...sixth.rules);const seventh=stylist26Review(items,prefs,season);if(seventh.blocked)return null;score+=seventh.points;rules.push(...seventh.rules);if(season==='mid'&&base&&layer&&['tee','longsleeve'].includes(base.subtype)&&layer.subtype!=='cardigan'&&layer.closure!=='zip'&&!garment27(layer).overshirt)score-=23;score+=items.reduce((n,p)=>n+preferenceWeight(p,prefs),0);score+=Math.max(-18,Math.min(18,items.reduce((n,p)=>n+tasteAdjustment(p,learnedWeights,prefs),0)));let f=items.map(p=>p.formality);score-=Math.max(0,Math.max(...f)-Math.min(...f)-2)*4;const severity=Math.min(10,fifth.severity+sixth.severity+seventh.severity),audit=stylist28Review(items,prefs,season,seventh,severity);rules.push(...audit.rules,...editorial29.rules);const quality=Math.round((audit.quality*.55+editorial29.quality*.45)*10)/10;return {items,total,temperature:prefs.temperature,mood:review.mood,editorialQuality:quality,editorialDimensions:editorial29.dimensions,editorialConfidence:audit.confidence,styleSeverity:Math.min(10,severity+audit.issues+editorial29.issues),score:quality,styleScore:Math.round((quality*2+Math.max(-25,Math.min(25,(score-100)*.12)))*10)/10,rules}}
function outfitKey(items){return JSON.stringify(items.map(p=>p.url).sort())}
function effectiveSeason(style,season){return season==='any'?(style==='winter_layered'?'winter':style==='summer_relaxed'?'summer':'any'):season}
const seasonCache26=new WeakMap();
function seasonAllows(p,season,prefs={}){
 let map=seasonCache26.get(p);if(!map){map=new Map();seasonCache26.set(p,map)}
 const temp=prefs.temperature;const key=season+'|'+(temp==null?'unknown':temp< -10?'deep':temp<=0?'cold':temp<5?'cool':temp<10?'mild':temp<18?'warm':'hot');
 if(map.has(key))return map.get(key);
 const ok=seasonCheck26(p,season,prefs);map.set(key,ok);return ok;
}
function seasonCheck26(p,season,prefs={}){
 const g=guide(p),ed=editorialFacts25(p);
 if(season==='winter'&&p.category==='outer'&&(ed.outerVest||ed.lightOuter||facts26(p).thin))return false;
 if(p.category==='outer'&&prefs.temperature!=null&&prefs.temperature>=18&&facts26(p).warm)return false;
 if(season==='winter'&&p.category==='layer'&&!insulatingLayer27(p))return false;
 if(season==='winter'&&p.category==='top'&&garment27(p).shirt&&garment27(p).sleeve!=='long')return false;
 if(season==='winter'&&p.category==='top'&&garment27(p).polo&&garment27(p).sleeve!=='long')return false;
 if(p.category==='outer'&&prefs.temperature!=null&&prefs.temperature<=0&&facts26(p).thin)return false;
 if(p.category==='outer'&&prefs.temperature!=null&&prefs.temperature< -10&&!facts26(p).warm)return false;

 if(season==='summer'&&(g.heavy||/флис|футер с начесом|шерпа/.test(g.t)||p.category==='layer'&&p.sleeve_length!=='short'||p.material_family==='wool'&&!/летн[а-я]* шерст|тонк[а-я]* шерст|тропическ|tropical wool/.test(g.t)))return false;
 if((season==='winter'&&g.airy&&p.category!=='shoe')||(season==='summer'&&g.winter)||(/термобель|пижам|домашн[а-я]* (?:брюк|футболк|штаны)|кальсон|трусы|боксеры/.test(g.t.split(' ').slice(0,5).join(' '))))return false;
 return !(season==='summer'&&(p.weight==='heavy'||p.warmth==='warm'||p.category==='outer'||['hoodie','coat','turtleneck','boot'].includes(p.subtype)))&&!(season==='winter'&&(p.category==='shoe'&&!['boot','sneaker'].includes(p.subtype)))&&!(season==='mid'&&p.subtype==='sandal')}
function catalogGroups(products,preferences,classificationCache){const prefs=normalizePreferences(preferences);const groups={top:[],bottom:[],shoe:[],layer:[],outer:[]},seen=new Set();for(const p of products.slice(0,20000)){let x;if(classificationCache&&p&&typeof p==='object'){if(!classificationCache.has(p))classificationCache.set(p,classify(p));x=classificationCache.get(p)}else x=classify(p);if(x&&!seen.has(x.url)&&x.available!==false&&preferenceAllowed(x,prefs)){seen.add(x.url);groups[x.category].push(x)}}prepareValue23(Object.values(groups).flat());return groups}
function seasonalMinimums(groups,season,prefs={}){
 return Object.fromEntries(Object.entries(groups).map(([category,items])=>[
   category,items.reduce((min,item)=>seasonAllows(item,season,prefs)?Math.min(min,item.price):min,Infinity)
 ]));
}
function outfitDetails(o,minimums,effective,budget,includeShoes=o.includeShoes!==false){
o.includeShoes=includeShoes;
if(!Number.isFinite(budget)||budget<=0)throw Error('Укажите положительный бюджет');
const items=o.items,warm=insulatingLayer27;const cats=new Set(items.map(p=>p.category));let missing=[];if(includeShoes&&!cats.has('shoe'))missing.push('shoe');if(effective==='winter'){if(!items.some(warm))missing.push('layer');if(o.temperature!=null&&o.temperature<=0&&!items.some(p=>p.category==='outer'&&facts26(p).warm))missing.push('outer');for(const k of ['top','layer','outer'])if(!cats.has(k)&&!(k==='top'&&items.some(p=>p.category==='layer'&&p.standalone)))missing.push(k)}else if(effective==='mid'&&!items.some(warm)&&!(o.temperature!=null&&o.temperature>=10&&cats.has('top')&&cats.has('outer')))missing.push('layer');if(!cats.has('top')&&!cats.has('layer')&&effective!=='winter')missing.push('top');o.missing=[...new Set(missing)];o.complete=!o.missing.length;o.season=effective;const shoe=items.find(p=>p.category==='shoe');const hasWarm=items.some(warm);const selfContained=items.some(p=>p.category==='layer'&&p.standalone);const hasOuter=cats.has('outer');const hasBase=cats.has('top')||cats.has('layer');o.priority=effective==='winter'?(hasWarm?8:0)+(hasOuter?4:0)+(hasWarm&&cats.has('layer')&&(cats.has('top')||selfContained)?2:0)+(shoe?1:0):effective==='mid'?(o.temperature!=null&&o.temperature>=14?(hasWarm||hasOuter?8:0):(hasWarm?8:0)+(hasOuter?4:0))+(shoe?1:0):effective==='summer'?(shoe?1:0):(hasBase?4:0)+(shoe?1:0);if(o.complete)o.priority+=16;o.shoeBonus=shoe?(effective==='winter'?(shoe.subtype==='boot'?22:0):effective==='mid'?(shoe.subtype==='boot'?0:8):0):0;
const labels={shoe:'обувь',top:'базовый верх',layer:'утепляющий слой',outer:'верхняя одежда'};
o.notes=o.missing.map(k=>{const min=minimums[k];return min===Infinity?'В загруженном ассортименте не найдено: '+labels[k]+'.':o.total+min>budget?'В этот комплект в заданном бюджете не помещается: '+labels[k]+'.':'Не удалось добавить совместимый элемент: '+labels[k]+'.'});if(items.some(p=>p.color_family==='unknown'))o.notes.push('Цвет некоторых вещей не указан магазином и требует проверки по фото.');if(items.some(p=>p.no_overlayer)&&!cats.has('outer')&&['winter','mid'].includes(effective))o.notes.push('Дизайнерский верх выбран самостоятельным: верхний слой не добавлен, проверьте соответствие погоде.');if(effective==='winter'&&items.some(p=>p.category==='outer'&&!guide(p).winter))o.notes.push('Проверьте утепление верхней одежды в карточке магазина.');if(effective==='winter'&&shoe?.subtype==='sneaker')o.notes.push('Кеды или кроссовки вместо зимних ботинок: вариант для мягкой погоды, утепление не подтверждено.');return o}
function productStore(p){try{return new URL(p.url).hostname.toLowerCase().replace(/^www\./,'')}catch{return ''}}
function outfitStoreCount(items){return new Set(items.map(productStore).filter(Boolean)).size}
// Exact cheapest valid foundation in the available catalog; full seasonal outfit is a separate metric.
function minimumOutfitPrice(products,season='any',preferences,classificationCache){
 // For unique positive-price catalogues no item costing more than a valid
 // pair can improve its price. Keep the full path for imports and duplicates.
 if(products.length>512&&products.length<=20000&&products.every(p=>Number.isFinite(p?.price)&&p.price>0)&&new Set(products.map(p=>p.url)).size===products.length){
  const sorted=products.slice().sort((a,b)=>a.price-b.price),cache=classificationCache||new WeakMap();
  const first=minimumOutfitPrice(sorted.slice(0,384),season,preferences,cache);
  if(first!=null&&first<=sorted[384].price)return first;
  const pool=first==null?sorted:sorted.filter(p=>p.price<=first);
  return foundationPrice(pool,season,preferences,cache)
 }
 return foundationPrice(products,season,preferences,classificationCache)
}
function foundationPrice(products,season,preferences,classificationCache){
 const prefs=normalizePreferences(preferences),groups=catalogGroups(products,prefs,classificationCache);
 const tops=[...groups.top,...groups.layer].filter(p=>seasonAllows(p,season,prefs)).sort((a,b)=>a.price-b.price),bottoms=groups.bottom.filter(p=>seasonAllows(p,season,prefs)).sort((a,b)=>a.price-b.price);
 let best=Infinity;
 for(const top of tops){if(!bottoms.length||top.price+bottoms[0].price>=best)break;for(const bottom of bottoms){const price=(Math.round(top.price*100)+Math.round(bottom.price*100))/100;if(price>=best)break;if(evaluate([top,bottom],'auto',season,price,prefs)){best=price;break}}}
 return Number.isFinite(best)?best:null
}
// V9.1: conservative evidence-based editorial ranking. Only the opted-in V9 worker invokes this.
function createEditorial91(prefs,season,rt){
 const cache=new WeakMap(),clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
 const direction=prefs.direction||'auto',modern=['auto','minimal','casual'].includes(direction)&&prefs.fit!=='regular';
 const quiet=['auto','minimal','smart','classic','casual'].includes(direction)&&!['accent','bold'].includes(prefs.expression);
 function traits(p){
  if(!p)return {};if(cache.has(p))return cache.get(p);
  const title=ownDescription(p.name),text=ownDescription([p.name,p.attributes&&typeof p.attributes==='object'?JSON.stringify(p.attributes):p.attributes,p.description].filter(Boolean).join(' '));
  const f=facts26(p),ed=editorialFacts25(p),g=garment27(p),cut=garmentCut31(p),pass=passport29(p),q=rt.rank.get(p);
  const knownShoe=/^(?:мокасин|лофер|кроссов|кед[ыа]|ботин|туфл|дерби|челси|сандал|сапог|sneakers?|loafers?|boots?|moccasins?)/i.test(title);
  const role=knownShoe?'shoe':titleRole26(title);
  const roleOK=validRole26(p)&&(!role||role===p.category||p.category==='layer'&&g.overshirt||['top','layer'].includes(role)&&['top','layer'].includes(p.category));
  const big=pass.boldPrint||p.print_scale==='bold'||/крупн[а-я]* (?:контрастн[а-я]* )?(?:логотип|надпис|принт|рисунок)|(?:логотип|надпись|принт) (?:на всю грудь|по всему воротнику)|large.logo|bold.graphic|all.over.print/.test(text);
  // A brand name by itself is not evidence of a logo; small embroidery is not a large print.
  const small=/небольш[а-я]* логотип|маленьк[а-я]* логотип|small.logo|subtle.logo|тональн[а-я]* логотип/.test(text);
  const graphic=big||!small&&(f.graphic||/с (?:принтом|надписью|графическим рисунком)|graphic.tee|logo.print/.test(text));
  const logo=big||!small&&/логотип[а-я]* (?:на груди|на воротнике|по воротнику)|с логотипом|брендированн[а-я]* (?:воротник|надпись)|logo.print/.test(text);
  const sportBottom=p.category==='bottom'&&(f.sport||p.subtype==='jogger'||/спортивн[а-я]* (?:брюк|штан)|джоггер|sweatpants|track.?pants/.test(text)||f.cuff&&/футер|флис|спортивн|трикотаж/.test(text));
  const sportOuter=p.category==='outer'&&(f.training||/тренировочн[а-я]*|олимпийк|track.jacket|running.jacket|спортивн[а-я]* ветровк/.test(text)||/adidas|адидас/.test(title)&&/три полос|3.stripes|спортивн|олимпийк/.test(text));
  const sportMid=p.category==='layer'&&['hoodie','sweatshirt'].includes(p.subtype);
  const classicMid=p.category==='layer'&&['jumper','sweater','cardigan','turtleneck','polo'].includes(p.subtype)&&!graphic;
  const tailored=(p.category==='bottom'||p.category==='outer')&&f.formal||p.subtype==='tailored'||p.subtype==='blazer';
  const narrow=p.category==='bottom'&&(cut.skinny||cut.close||cut.taper||f.narrow);
  const roomy=!!(cut.roomy||p.category==='bottom'&&f.wide||/\bbaggy\b|багги/.test(title));
  const straight=!narrow&&(cut.straight||f.straight);
  const warm=!!f.warm,light=!!f.thin||p.category==='outer'&&/без утеплител|без утепления|неутеплен|uninsulated|lightweight insulation/.test(String([p.name,p.description,p.attributes].join(' ')).toLowerCase().split(/сочетайте|носите с|на модели также|wear with/)[0]);
  const heavyWinter=p.category==='outer'&&!light&&(/зимн[а-я]* (?:куртк|пуховик|парка|пальто)|пуховик|down.filled|winter.jacket/.test(title)||/температур[а-я]*.{0,18}-(?:1[5-9]|[2-5]\d)/.test(text));
  const shoeMass=pass.shoeMass,shoeSport=p.category==='shoe'&&(p.subtype==='sneaker'&&/бегов|running|training|трениров/.test(text));
  const result={roleOK,big,graphic,logo,sportBottom,sportOuter,sportMid,classicMid,tailored,narrow,roomy,straight,cut,pass,warm,light,heavyWinter,shoeMass,shoeSport,q,hood:g.hood,overshirt:g.overshirt};
  cache.set(p,result);return result;
 }
 function visual(p,capsule=false){
  const q=traits(p).q;if(!q||!['auto','minimal','casual','smart','classic','street','utility'].includes(direction))return 0;
  const [m,b,v]=q.scores,classic=['smart','classic'].includes(direction);
  return capsule?clamp(.17*(b-75)+.12*(v-75)+(classic?0:.08*(m-75)),-9,9):
   clamp((classic?.08*(b-75):.20*(m-75))+.06*(v-75)+(quiet?.06*(b-75):0)-(modern&&q.risk>=.65?2:0),-10,10);
 }
 function pre(p,capsule=false){
  const a=traits(p);let n=visual(p,capsule);
  if(modern&&p.category==='bottom')n+=a.narrow?-10:a.roomy?6:a.straight?5:0;
  if(quiet||capsule)n-=a.big?10:a.graphic?6:a.logo?3:0;
  if(quiet&&direction!=='casual'&&(a.sportBottom||a.sportOuter))n-=5;
  if(p.category==='outer'){
   if(season==='winter')n+=a.light?-12:a.warm?4:0;
   if(season==='mid'&&prefs.temperature!=null&&prefs.temperature>=10&&a.heavyWinter)n-=10;
   else if(season==='mid'&&prefs.temperature==null&&a.heavyWinter)n-=3;
  }
  return clamp(n,-22,18);
 }
 function review(items){
  const t=items.find(p=>p.category==='top'),l=items.find(p=>p.category==='layer'),b=items.find(p=>p.category==='bottom'),o=items.find(p=>p.category==='outer'),s=items.find(p=>p.category==='shoe');
  const T=traits(t),L=traits(l),B=traits(b),O=traits(o),S=traits(s),U=l?L:T;
  // Deltas supplement the existing validated editorial quality, rather than replacing it.
  let cohesion=0,silhouette=0,proportion=0,details=0,thermal=0;const rules=[];
  const add=(axis,n,rule)=>{if(axis==='cohesion')cohesion+=n;else if(axis==='silhouette')silhouette+=n;else if(axis==='proportion')proportion+=n;else if(axis==='details')details+=n;else thermal+=n;rules.push('V91-'+rule)};
  if(l&&b&&L.classicMid&&B.sportBottom)add('cohesion',-18,'sport-bottom-knit');
  if(l&&o&&L.classicMid&&O.sportOuter)add('cohesion',-16,'training-shell-knit');
  if(B.tailored&&O.sportOuter)add('cohesion',-18,'training-shell-tailoring');
  if(B.sportBottom&&o&&O.tailored)add('cohesion',-12,'sport-tailoring');
  if(B.sportBottom&&L.sportMid&&!O.sportOuter&&o&&O.pass?.role==='shell'&&O.tailored)add('cohesion',-8,'sport-formal-shell');
  if(l&&B.sportBottom&&L.sportMid&&(!o||O.sportOuter))add('cohesion',5,'coherent-sport');
  if(B.tailored&&S.shoeSport)add('cohesion',-8,'running-tailoring');
  if(modern&&b){
   if(B.narrow)add('silhouette',-12,'narrow-default');
   else if(B.straight||B.roomy)add('silhouette',8,'modern-foundation');
   if(B.narrow&&U.cut?.close)add('proportion',-12,'close-indoor');
   if(B.roomy&&U.roomy&&U.pass?.length==='long')add('proportion',-10,'excess-indoor-volume');
   if(B.roomy&&(U.cut?.short||U.cut?.regular||U.cut?.straight))add('proportion',6,'balanced-indoor');
   if(B.narrow&&o&&O.roomy)add('proportion',-8,'top-heavy-outdoor');
   if(B.narrow&&S.shoeMass==='chunky')add('proportion',-5,'narrow-chunky-shoe');
   if(B.roomy&&o&&O.cut?.short)add('proportion',5,'balanced-outdoor');
  }
  if(t&&l&&T.roomy&&L.cut?.close)add('proportion',-12,'tight-over-roomy');
  if(l&&o&&L.roomy&&O.cut?.close)add('proportion',-12,'tight-shell-over-roomy');
  if(l&&o&&L.hood&&O.hood)add('proportion',-8,'double-hood');
  if(l&&o&&L.overshirt&&O.cut?.close)add('proportion',-8,'overshirt-tight-shell');
  const visible=[l||t,b,o,s].filter(Boolean).map(traits);
  if(quiet){
   for(const a of visible){if(a.big)add('details',-10,'bold-visible-print');else if(a.graphic)add('details',-6,'visible-print');else if(a.logo)add('details',-3,'visible-logo')}
   // A hidden base is a smaller penalty, but should also work when the midlayer is removed.
   if(t&&l&&(T.big||T.graphic))add('details',-5,'printed-base');
  }
  if(visible.filter(a=>a.big||a.graphic||a.logo).length>1)add('details',-9,'competing-details');
  if(o&&season==='winter'){if(O.light)add('thermal',-18,'light-shell-winter');else if(O.warm)add('thermal',6,'warm-shell')}
  if(o&&season==='mid'&&O.heavyWinter){if(prefs.temperature!=null&&prefs.temperature>=10)add('thermal',-14,'winter-shell-mild');else if(prefs.temperature==null)add('thermal',-4,'winter-shell-mid')}
  // No invented fit or logo predictions: only exact catalog/visual score matches participate.
  const garments=[l||t,b,o].filter(Boolean),rated=garments.filter(p=>traits(p).q);
  const imageScore=rated.length?garments.reduce((n,p)=>n+visual(p),0)/garments.length:0;
  const delta=clamp(.34*cohesion+.25*silhouette+.20*proportion+.14*details+.07*thermal+imageScore*.65,-22,14);
  return {delta,rules,cohesion,silhouette,proportion,details,thermal,rated:rated.length};
 }
 return {traits,pre,review,valid:p=>traits(p).roleOK};
}
function visualCapsuleGuard91(base,pick,opts,rt){
 if(!rt.active||!pick.changed)return pick;
 const ed=createEditorial91(normalizePreferences(opts.preferences),opts.season==='any'?'mid':opts.season,rt);
 const mean=c=>c.looks?.length?c.looks.reduce((n,o)=>n+ed.review(o.items).delta,0)/c.looks.length:0;
 // Retain every existing capsule safety/price/coverage constraint and require coherent looks.
 return mean(pick.chosen)+.25<mean(base)?{chosen:base,changed:false,reason:'v91_cohesion_guard'}:pick;
}
function generate(products,style,budget,season='any',previous=[],locked=[],minBudget=0,preferences,taste,onProgress,visualRuntime){const prefs=normalizePreferences(preferences),learnedWeights=tasteWeights(taste);
if(!Number.isFinite(budget)||budget<=0)throw Error('Укажите положительный бюджет');
if(!Number.isFinite(minBudget)||minBudget<0||minBudget>budget)throw Error('Некорректный диапазон бюджета');
const effective=effectiveSeason(style,season),groups=catalogGroups(products.slice(0,20000).filter(p=>!Number.isFinite(p?.price)||p.price<=budget),prefs),seasonal=p=>seasonAllows(p,effective,prefs);
const editorial91=visualRuntime?.active?createEditorial91(prefs,effective,visualRuntime):null;
const lockedUrls=new Set(locked.map(p=>typeof p==='string'?p:p.url)),lockedByCategory=new Map();
for(const url of lockedUrls){const p=Object.values(groups).flat().find(x=>x.url===url);if(!p||!seasonal(p)||lockedByCategory.has(p.category)||editorial91&&!editorial91.valid(p))return [];lockedByCategory.set(p.category,p)}
if([...lockedByCategory.values()].reduce((sum,p)=>sum+p.price,0)>budget)return [];
const weights=new Map(),tasteScores=new Map();
function cachedScore(cache,p,fn){if(!cache.has(p))cache.set(p,fn(p));return cache.get(p)}
const weight=p=>cachedScore(weights,p,q=>preferenceWeight(q,prefs)),tasteScore=p=>cachedScore(tasteScores,p,q=>tasteAdjustment(q,learnedWeights,prefs));
const lists=Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,v.filter(p=>p.price<=budget&&seasonal(p)).sort((a,b)=>weight(b)-weight(a)||tasteScore(b)-tasteScore(a)||Number(b.style_tags.includes(style))-Number(a.style_tags.includes(style))||a.price-b.price)]));
const visualWeights91=new WeakMap();const visualWeight91=p=>{if(!visualWeights91.has(p))visualWeights91.set(p,weight(p)+editorial91.pre(p)*1.5);return visualWeights91.get(p)};
// Generate clothing foundations first, then all permitted additions. Outerwear never replaces the foundation.
const patterns=[];
for(const base of [['top','bottom'],['layer','bottom']]){
 const extras=(effective==='summer'?['shoe']:['outer','shoe']).filter(k=>prefs.includeShoes||k!=='shoe');
 for(let mask=0;mask<(1<<extras.length);mask++)patterns.push([...base,...extras.filter((_,i)=>mask&(1<<i))]);
}
if(effective!=='summer'){const extras=prefs.includeShoes?['outer','shoe']:['outer'];for(let mask=0;mask<(1<<extras.length);mask++)patterns.push(['top','layer','bottom',...extras.filter((_,i)=>mask&(1<<i))]);}
const minimums=seasonalMinimums(groups,effective,prefs);
const candidates=[],visualPlans91=[],keys=new Set(previous.map(o=>outfitKey(o.items))),patternSeen=new Set();let seed=71+previous.length*7919;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
function visit(items){if(editorial91&&items.some(p=>!editorial91.valid(p)))return;if(preferences?.requirePersonal&&!items.some(p=>p.personal))return;if(items.reduce((v,p)=>v+p.price,0)>budget+.001)return;const key=outfitKey(items);if(keys.has(key))return;keys.add(key);const o=evaluate(items,style,effective,budget,prefs,learnedWeights);if(!o||o.total<minBudget)return;const detail=outfitDetails(o,minimums,effective,budget,prefs.includeShoes);detail.storeCount=outfitStoreCount(items);candidates.push(detail)}
for(const [patternIndex,pattern] of patterns.entries()){onProgress?.({phase:'patterns',fraction:patternIndex/Math.max(1,patterns.length)*.7});if([...lockedByCategory.keys()].some(k=>!pattern.includes(k)))continue;const pk=pattern.slice().sort().join('|');if(patternSeen.has(pk))continue;patternSeen.add(pk);const pools=pattern.map(k=>lockedByCategory.has(k)?[lockedByCategory.get(k)]:lists[k]);if(pools.some(p=>!p.length))continue;const combinations=pools.reduce((n,p)=>n*p.length,1);if(combinations<=3500){const walk=(i,arr,total)=>{if(total>budget)return;if(i===pools.length){visit(arr);return}for(const p of pools[i])walk(i+1,[...arr,p],total+p.price)};walk(0,[],0)}else{
 // Sample owned anchors before the global top five are selected, even in a large store.
 if(preferences?.requirePersonal){
  const anchors=pools.flatMap((pool,j)=>pool.filter(p=>p.personal).map(p=>[j,p]));
  if(!anchors.length)continue;
  const affordable=pools.map(pool=>pool.reduce((a,b)=>a.price<=b.price?a:b));
  for(const [j,p] of anchors){
   visit(affordable.map((q,k)=>k===j?p:q));
   for(let n=0;n<Math.max(4,Math.floor(360/anchors.length));n++)
    visit(pools.map((pool,k)=>k===j?p:pool[Math.floor(rand()*pool.length)]))
  }
 }
 // Explore both the affordable end and high-scoring garments before uniform sampling.
 const cheap=pools.map(a=>a.slice().sort((a,b)=>a.price-b.price).slice(0,6));
 if(editorial91)visualPlans91.push(pools);
 for(let i=0;i<2800;i++){
  const items=i<120?cheap.map(a=>a[Math.floor(rand()*a.length)]):pools.map(a=>a[Math.floor(rand()*(i<460?Math.min(14,a.length):a.length))]);
  visit(items)
 }
 // Shape-stratified sampling avoids only looking at the cheapest or dominant fit.
 const strata=pools.map(pool=>{const buckets=new Map();for(const p of pool){const q=passport29(p),k=[q.width,q.length,q.role].join('|');if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(p)}return [...buckets.values()]});
 for(let i=0;i<240;i++){visit(strata.map(buckets=>{const a=buckets[Math.floor(rand()*buckets.length)];return a[Math.floor(rand()*a.length)]}))}
 for(let i=0;i<Math.min(900,Math.max(...pools.map(p=>p.length)));i++)visit(pools.map((p,j)=>p[(i+j)%p.length]));visit(pools.map(p=>p.reduce((a,b)=>a.price<b.price?a:b)));const byStore=pools.map(pool=>{const map=new Map();for(const p of pool){const host=productStore(p);if(!map.has(host))map.set(host,[]);map.get(host).push(p)}return map});if(new Set(byStore.flatMap(map=>[...map.keys()])).size>1){for(let i=0;i<600;i++){const used=new Set(),items=[];const order=pools.map((_,j)=>j).sort((a,b)=>byStore[a].size-byStore[b].size||((a+i)%pools.length)-((b+i)%pools.length));for(const j of order){const map=byStore[j],fresh=[...map.keys()].filter(h=>!used.has(h)),hosts=fresh.length?fresh:[...map.keys()],host=hosts[Math.floor(rand()*hosts.length)],pool=map.get(host);used.add(host);items[j]=pool[Math.floor(rand()*pool.length)]}visit(items)}}}}
// Explicit store assignments: equal search opportunity even for very small catalogs.
const storeKeyCache=new Map();
const hostOf=p=>{if(!storeKeyCache.has(p.url))storeKeyCache.set(p.url,productStore(p));return storeKeyCache.get(p.url)};
if(new Set(Object.values(lists).flat().map(hostOf)).size>1){
 for(const [patternIndex,pattern] of patterns.entries()){
  onProgress?.({phase:'stores',fraction:.7+patternIndex/Math.max(1,patterns.length)*.25});
  if([...lockedByCategory.keys()].some(k=>!pattern.includes(k)))continue;
  const pools=pattern.map(k=>lockedByCategory.has(k)?[lockedByCategory.get(k)]:lists[k]);
  if(pools.some(p=>!p.length))continue;
  const maps=pools.map(pool=>{const m=new Map();for(const p of pool){const h=hostOf(p);if(!m.has(h))m.set(h,[]);m.get(h).push(p)}return m});
  const assignments=[];
  function assign(i,hosts){if(i===maps.length){if(new Set(hosts).size>1)assignments.push(hosts);return}for(const h of maps[i].keys())assign(i+1,[...hosts,h])}
  // The UI allows up to three stores. Bound assignment enumeration for imported catalogs.
  if(new Set(maps.flatMap(m=>[...m.keys()])).size>3)continue;
  assign(0,[]);
  assignments.sort((a,b)=>new Set(b).size-new Set(a).size);
  for(const hosts of assignments){
   const parts=hosts.map((h,i)=>maps[i].get(h));
   const cheapest=parts.map(p=>p.reduce((a,b)=>a.price<=b.price?a:b));
   if(cheapest.reduce((sum,p)=>sum+p.price,0)>budget)continue;
   visit(cheapest);
   const combinations=parts.reduce((n,p)=>n*p.length,1);
   if(combinations<=400){
    function walk(i,arr,total){if(total>budget)return;if(i===parts.length){visit(arr);return}for(const p of parts[i])walk(i+1,[...arr,p],total+p.price)}
    walk(0,[],0);
   }else{
    // Anchor each item from the smallest pool, pairing it with affordable items in other stores.
    const anchor=parts.reduce((a,p,i)=>p.length<parts[a].length?i:a,0);
    const samples=Math.min(112,Math.max(28,parts[anchor].length*3));
    for(let i=0;i<samples;i++){
     const items=cheapest.slice();items[anchor]=parts[anchor][i%parts[anchor].length];
     let remaining=budget-items.reduce((sum,p)=>sum+p.price,0);
     if(remaining<0)continue;
     for(let k=0;k<parts.length;k++){const j=(k+i)%parts.length;if(j===anchor)continue;const pool=parts[j],max=items[j].price+remaining;let pick=pool[Math.floor(rand()*pool.length)];if(pick.price>max){const affordable=pool.filter(p=>p.price<=max);pick=affordable[Math.floor(rand()*affordable.length)]||items[j]}remaining+=items[j].price-pick.price;items[j]=pick}
     visit(items);
    }
   }
  }
 }
}
// Preserve the original search and select a reference batch from exactly its candidates.
const originalCandidates91=editorial91?candidates.slice():null;
if(editorial91){
 let extraSeed=191+previous.length*7919;const extraRand=()=>((extraSeed=Math.imul(extraSeed,1664525)+1013904223|0)>>>0)/4294967296;
 const sorted91=new WeakMap();
 const preferred91=a=>{if(!sorted91.has(a))sorted91.set(a,a.filter(p=>editorial91.valid(p)).slice().sort((x,y)=>visualWeight91(y)-visualWeight91(x)||x.price-y.price).slice(0,40));return sorted91.get(a)};
 for(const pools of visualPlans91){const top=pools.map(preferred91);if(top.some(a=>!a.length))continue;for(let i=0;i<180;i++)visit(top.map(a=>a[Math.floor(extraRand()*a.length)]))}
}
const adjusted91=new WeakMap(),original91=new WeakMap();
function adjusted(o){
 if(!editorial91)return o;
 if(!adjusted91.has(o)){const e=editorial91.review(o.items),q=Math.max(0,Math.min(100,o.editorialQuality+e.delta*.4));const x={...o,editorialQuality:q,score:q,styleScore:o.styleScore+e.delta,rules:[...o.rules,...e.rules],visualEditorial:{version:'9.1',delta:Math.round(e.delta*10)/10,rated:e.rated}};adjusted91.set(o,x);original91.set(x,o)}
 return adjusted91.get(o)
}
function select91(candidates,enhanced){
 const selected=[],counts=new Map(),palettes=new Map(),shapes=new Map();
const palette=o=>[...new Set(o.items.flatMap(p=>p.colors||[p.color_family]))].sort().join('|');
const shape=o=>o.items.map(p=>p.subtype+' '+p.fit+' '+(p.leg_shape||'')+' '+(p.length||'')).sort().join('|');
for(const o of previous){for(const p of o.items)counts.set(p.url,(counts.get(p.url)||0)+1);palettes.set(palette(o),(palettes.get(palette(o))||0)+1);shapes.set(shape(o),(shapes.get(shape(o))||0)+1)}
const modelCache=new WeakMap(),modelKey=p=>{if(!modelCache.has(p))modelCache.set(p,modelIdentity24(p));return modelCache.get(p)};
const history=previous.slice(-40),batchCounts=new Map(),modelHistory=new Map(),recentUrls=new Set(prefs.recentProductUrls);
for(const o of history)for(const p of o.items){const k=modelKey(p);modelHistory.set(k,(modelHistory.get(k)||0)+1)}
const signature=o=>o.items.map(p=>modelKey(p)+'|'+p.color_family).sort().join('||');
const oldSigs=new Set(history.map(signature)),selectedSigs=new Set();
while(selected.length<5&&candidates.length){
 let best=-1,bscore=-Infinity;
 const priority=candidates.reduce((n,o)=>Math.max(n,o.priority),-Infinity);
 const same=candidates.filter(o=>o.priority===priority),bestQuality=same.reduce((n,o)=>Math.max(n,o.styleScore??o.score),-Infinity);
 // Never replace a strong combination with a severe mismatch just to obtain variety.
 const bestEditorial=same.reduce((n,o)=>Math.max(n,o.editorialQuality??0),0);
 const eligible=same.filter(o=>(o.editorialQuality??0)>=bestEditorial-7);
 const bestEligible=eligible.reduce((n,o)=>Math.max(n,o.styleScore??o.score),-Infinity);
 const good=eligible.filter(o=>(o.styleScore??o.score)>=bestEligible-16);
 const minSeverity=good.reduce((n,o)=>Math.min(n,o.styleSeverity||0),Infinity);
 const coherent=good.filter(o=>(o.styleSeverity||0)===minSeverity);
 const novel=coherent.filter(o=>!oldSigs.has(signature(o))&&!selectedSigs.has(signature(o)));
 let comparable=novel.length?novel:coherent;
 if(enhanced&&selected.length){const fresh=comparable.filter(o=>o.items.filter(p=>['bottom','outer'].includes(p.category)&&!lockedUrls.has(p.url)).every(p=>!batchCounts.has(modelKey(p))));const peak=comparable.reduce((n,o)=>Math.max(n,o.editorialQuality),0);const qualityFresh=fresh.filter(o=>o.editorialQuality>=peak-4);if(qualityFresh.length)comparable=qualityFresh;}
 // A mixed-store outfit wins only inside the already style-qualified, same-severity pool.
 const bestComparable=comparable.reduce((n,o)=>Math.max(n,o.editorialQuality??0),0);
 const qualified=enhanced?comparable.filter(o=>(o.editorialQuality??0)>=bestComparable-4):comparable;
 const maxStores=qualified.reduce((n,o)=>Math.max(n,o.storeCount||1),1);
 const pool=new Set(qualified.filter(o=>(o.storeCount||1)===maxStores));
 for(let i=0;i<candidates.length;i++){
  const o=candidates[i];if(!pool.has(o))continue;
  const unlocked=o.items.filter(p=>!lockedUrls.has(p.url));
  const overlap=history.reduce((max,z)=>Math.max(max,unlocked.filter(p=>z.items.some(q=>modelKey(q)===modelKey(p))).length/Math.max(1,unlocked.length)),0);
  let penalty=unlocked.reduce((n,p)=>n+(recentUrls.has(p.url)?(p.category==='bottom'||p.category==='outer'?18:10):0),0);
  for(const p of unlocked){const k=modelKey(p),used=batchCounts.get(k)||0;penalty+=used*used*(p.category==='outer'||p.category==='bottom'?62:p.category==='shoe'?18:35)+Math.min(4,modelHistory.get(k)||0)*(p.category==='outer'||p.category==='bottom'?18:10)+Math.min(4,counts.get(p.url)||0)*6}
  const valueBonus=8*(1-Math.min(1,o.total/budget));
  const rank=(o.styleScore??o.score)+valueBonus+o.shoeBonus+Math.min(2,o.storeCount-1)*2-penalty-70*overlap-12*Math.min(3,palettes.get(palette(o))||0)-9*Math.min(3,shapes.get(shape(o))||0)+(prefs.expression==='mix'&&o.mood===['base','detail','base','accent','detail'][selected.length]?6:0);
  if(rank>bscore){best=i;bscore=rank}
 }
 if(best<0)break;
 const o=candidates.splice(best,1)[0];selected.push(o);history.push(o);selectedSigs.add(signature(o));for(const p of o.items){counts.set(p.url,(counts.get(p.url)||0)+1);const k=modelKey(p);batchCounts.set(k,(batchCounts.get(k)||0)+1)}palettes.set(palette(o),(palettes.get(palette(o))||0)+1);shapes.set(shape(o),(shapes.get(shape(o))||0)+1)
}
return selected}
if(!editorial91)return select91(candidates,false);
const reference=select91(originalCandidates91,false),visualCandidates=candidates.map(adjusted),baseline=reference.map(adjusted);
const modernBatch=select91(visualCandidates.slice(),true);
const shapeKey=p=>modelIdentity24(p),signature91=o=>outfitKey(o.items);
const foundation91=o=>o.items.filter(p=>['top','layer','bottom'].includes(p.category)).map(p=>p.url).sort().join('|');
const cardinal=(ls,c,model=false)=>new Set(ls.flatMap(o=>o.items.filter(p=>!c||p.category===c).map(p=>model?shapeKey(p):p.url))).size;
const countComplete=ls=>ls.filter(o=>o.complete).length;
const metrics=ls=>({n:ls.length,complete:countComplete(ls),unique:cardinal(ls),models:cardinal(ls,null,true),bottom:cardinal(ls,'bottom',true),outer:cardinal(ls,'outer',true),bases:new Set(ls.map(foundation91)).size,quality:ls.reduce((n,o)=>n+o.editorialQuality,0),raw:ls.reduce((n,o)=>n+(original91.get(o)||o).editorialQuality,0)});
const a=metrics(baseline);
function safe(ls){
 if(new Set(ls.map(signature91)).size!==ls.length)return false;
 const b=metrics(ls);
 return b.n>=a.n&&b.complete>=a.complete&&b.unique>=a.unique&&b.models>=a.models&&b.bottom>=a.bottom&&b.outer>=a.outer&&b.bases>=a.bases&&b.raw>=a.raw-2*ls.length&&b.quality>=a.quality-.01
}
let final=baseline,mode='reference';
if(safe(modernBatch)){final=modernBatch;mode='editorial'}
else{
 // Reuse already evaluated candidates; no second combinatorial search.
 // Improve a slot only when the entire batch preserves its coverage and diversity.
 const ordered=visualCandidates.slice().sort((a,b)=>b.editorialQuality-a.editorialQuality||b.styleScore-a.styleScore);
 final=baseline.slice();
 for(let i=0;i<final.length;i++){
  const old=final[i],oldRaw=original91.get(old)||old;let tried=0;
  for(const alt of ordered){
   if(alt.priority!==old.priority||alt.complete!==old.complete||alt.styleSeverity>old.styleSeverity||(original91.get(alt)||alt).editorialQuality<oldRaw.editorialQuality-3||alt.editorialQuality<old.editorialQuality+.35||alt.total>old.total*1.10||signature91(alt)===signature91(old))continue;
   if(++tried>96)break;
   const proposal=final.slice();proposal[i]=alt;if(!safe(proposal))continue;final=proposal;mode='guarded_editorial';break
  }
 }
}
visualRuntime.editorialReport={strategy:mode,changed:final.filter(o=>!reference.some(p=>signature91(p)===signature91(o))).length,reference:metrics(baseline),result:metrics(final)};
return final}
function replacementGroup(p){return ['top','layer'].includes(p.category)?'upper':p.category}
function replacements(products,outfit,index,style,budget,season='any',minBudget=0,preferences,taste){const prefs=normalizePreferences(preferences),learnedWeights=tasteWeights(taste);
if(!Number.isFinite(budget)||budget<=0||!Number.isFinite(minBudget)||minBudget<0||minBudget>budget||!outfit?.items?.[index])return [];
const effective=effectiveSeason(style,season),groups=catalogGroups(products.slice(0,20000).filter(p=>!Number.isFinite(p?.price)||p.price<=budget),prefs),old=outfit.items[index],other=outfit.items.filter((_,i)=>i!==index),used=new Set(outfit.items.map(p=>p.url)),options=[];
const minimums=seasonalMinimums(groups,effective,prefs);
const original=outfitDetails({items:outfit.items,total:outfit.total,temperature:prefs.temperature},minimums,effective,budget,prefs.includeShoes);
for(const p of Object.values(groups).flat()){
if(used.has(p.url)||replacementGroup(p)!==replacementGroup(old)||!seasonAllows(p,effective,prefs))continue;
const items=outfit.items.map((v,i)=>i===index?p:v);
if(!items.some(x=>x.category==='top'||x.category==='layer'))continue;
const o=evaluate(items,style,effective,budget,prefs,learnedWeights);if(!o||o.total<minBudget)continue;
const result=outfitDetails(o,minimums,effective,budget,prefs.includeShoes);
if(result.priority<original.priority||result.missing.length>original.missing.length)continue;
result.storeCount=outfitStoreCount(items);options.push({product:p,outfit:result,rank:(result.styleScore??result.score)+result.shoeBonus+(p.category===old.category?3:0)+(p.color_family===old.color_family?2:0)});
}
return options.sort((a,b)=>b.rank-a.rank||b.outfit.storeCount-a.outfit.storeCount||a.outfit.total-b.outfit.total||a.product.url.localeCompare(b.product.url));
}
function rebuildWithLocks(products,outfit,locked,style,budget,season='any',previous=[],minBudget=0,preferences,taste){
if(!outfit?.items||!Array.isArray(locked)||!locked.length)return [];
const ids=new Set(locked.map(p=>typeof p==='string'?p:p.url));
if([...ids].some(url=>!outfit.items.some(p=>p.url===url)))return [];
return generate(products,style,budget,season,[...previous,outfit],[...ids],minBudget,preferences,taste);
}
if(typeof module!=='undefined')module.exports={createEditorial91,visualCapsuleGuard91,excludedAudience,passport29,subtype29,stylist29Review,stylist28Review,garment27,insulatingLayer27,layering27,titleRole26,validRole26,facts26,stylist26Review,editorialWeight26,editorialFacts25,stylist25Review,editorialStoreWeight25,layeringAllowed,nonClothingProduct,catalogSummary,STYLIST_ENGINE_VERSION,productIntelligence24,stylist24Review,prepareValue24,historyLook24,modelIdentity24,productIntelligence23,stylist23Review,prepareValue23,styleDNA22,stylist22Review,productCharacteristics,stylist21Review,guide,styleDirections,expressions,capsuleBase,fitEvidence,setStylistProfile,styleReview,classify,evaluate,generate,inspectProduct,replacements,outfitKey,rebuildWithLocks,normalizePreferences,normalizeTaste,updateTaste,tasteWeights,tasteAdjustment,seasonAllows,outfitDetails,seasonalMinimums,preferenceAllowed,preferenceWeight,productStore,minimumOutfitPrice};

