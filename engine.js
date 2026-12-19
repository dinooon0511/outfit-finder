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
function inspectProduct(p){if(!p||typeof p!=='object')return {reason:'Некорректная запись'};const n=String(p.name||'').toLowerCase().replaceAll('ё','е'),desc=String(p.description||'').toLowerCase().replaceAll('ё','е'),url=String(p.url||'').toLowerCase();if(/(?:^|[^а-яa-z])(?:сумк[а-я]*|барсетк[а-я]*|рюкзак[а-я]*|кошелек|кошель[а-я]*|клатч[а-я]*|ремень|ремни|пояс(?:-баска)?|шарф[а-я]*|платок|шапк[а-я]*|кепк[а-я]*|панам[а-я]*|bag|bags|backpack|wallet|belt|scarf|cap)(?=$|[^а-яa-z])/iu.test(n)&&! /^(?:брюки|джинсы|куртка|пальто|рубашка|футболка|пиджак|свитер|худи|джемпер|кардиган)(?:\s|$)/iu.test(n))return {reason:'Аксессуар, не одежда'};let slug='', sections='';
try{const parts=decodeURIComponent(new URL(url).pathname).split('/').filter(Boolean);slug=(parts.pop()||'').replace(/[_-]/g,' ');sections=parts.reverse().join(' ')}catch{}const explicit=['top','layer','outer','bottom','shoe'].includes(p.category)?p.category:null;const type=explicit||primaryType(n)||match(TYPES,n)||match(TYPES,String(p.productCategory||p.category||'').toLowerCase())||match(TYPES,slug)||match(TYPES,sections);const color=p.color_family||matchColor(p.color)||matchColor(Array.isArray(p.colors)?p.colors.join(' / '):'')||variantColours(p)[0]||matchColor(n)||matchColor(slug)||matchColor(desc.match(/(?:цвет|colou?r)\s*[:–-]\s*([^.;,\n]{1,60})/i)?.[1])||matchColor(String(p.attributes||'').match(/(?:^|;\s*)(?:цвет|colou?r)\s*:\s*([^;]{1,80})/iu)?.[1]);if(p.available===false)return {reason:'Нет в наличии'};if(String(p.currency||'RUB').toUpperCase()!=='RUB')return {reason:'Другая валюта'};if(!type||!['top','layer','outer','bottom','shoe'].includes(type))return {reason:'Не распознана категория или не одежда'};if(/шорт|shorts/i.test(n)||p.subtype==='shorts')return {reason:'Шорты'};return {type,color:color||'unknown'}}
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
const material_family=p.material_family||match([["denim","деним|джинсов|denim"],["leather","замш|suede|натуральн[а-я]* кож|искусственн[а-я]* кож|экокож|кожан|leather"],["wool","шерст|мохер|альпак|кашемир|меринос|wool|cashmere|merino"],["linen","льнян|льна|льном|(?:^|[^а-я])лен(?:$|[^а-я])|linen"],["cotton","хлоп|хб|cotton"],["synthetic","полиэстер|нейлон|полиамид|polyester|nylon"]],clean(p.material)||t)|| (sub==="denim"?"denim":"unknown");
const texture=p.texture||match([["textured","крупн[а-я]* вязк|фактурн|рельефн|в рубчик|косами|ribbed|cable.knit|chunky.knit|boucle|букле|вельвет|corduroy"],["smooth","гладк[а-я]* ткан|гладк[а-я]* фактур|smooth.fabric"]],t)||"unknown";
const weight=p.weight||match([["heavy","плотн[а-я]* (?:ткан|хлоп|деним|трикотаж)|тяжел[а-я]* ткан|heavyweight|heavy.weight|dense.fabric"],["light","легк[а-я]* (?:ткан|хлоп|лен|трикотаж)|тонк[а-я]* (?:ткан|трикотаж)|lightweight|light.weight"]],t)||"unknown";
const neckline=p.neckline&&p.neckline!=="unknown"?p.neckline:match([["high","высок[а-я]* (?:горл|ворот)|стойк[а-я]* ворот|ворот[а-я]*[ -]стойк|с горлом|под горло|high.neck|mock.neck|turtleneck|roll.neck"],["v","v[- ]?образн|v.neck"],["crew","кругл[а-я]* вырез|crew.neck"],["open","открыт[а-я]* ворот|open.collar"]],t)||"unknown";
const sleeve_length=p.sleeve_length&&p.sleeve_length!=="unknown"?p.sleeve_length:match([["long","длинн[а-я]* рукав|long.sleeve"],["short","коротк[а-я]* рукав|рукав[а-я]*\\s*:\\s*коротк|short.sleeve"],["none","без рукав|sleeveless"]],t)||"unknown";
const rise=cat==="bottom"?(p.rise||match([["high","высок[а-я]* посадк|посадка\\s*:\\s*высок|rise\\s*:\\s*high|high.rise"],["mid","средн[а-я]* посадк|посадка\\s*:\\s*средн|rise\\s*:\\s*mid|mid.rise"],["low","низк[а-я]* посадк|посадка\\s*:\\s*низк|rise\\s*:\\s*low|low.rise"]],t)||"unknown"):"unknown";
const pockets=cat==="bottom"?(p.pockets||(/карго|cargo|много карман|множеств[а-я]* карман|накладн[а-я]* карман|карманы\s*:\s*накладн|utility.pocket|multiple.pocket/i.test(t)?"utility":/\b(?:five|5)[ -]pocket|пять карман|5 карман/.test(t)?"five":"unknown")):"unknown";
const pattern=p.pattern||match([["stripe","полоск|striped|pinstripe"],["check","клетк|checked|plaid"],["print","принт|рисунок|рисунк|графич[а-я]* узор|graphic.print"],["solid","однотон|solid.colou?r"]],t)||"unknown";
const structure=p.structure||(/структурн[а-я]* (?:кро[йя]|силуэт|куртк)|держит форму|structured|жестк[а-я]* форм/.test(t)?"structured":"unknown");
const warmth=p.warmth||(/утеплен|на пуху|пуховик|fleece.lined|insulated|down.filled|термоизоляц/.test(t)?"warm":"unknown");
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
// Exclude only explicitly narrow/tapered jeans, not ordinary trousers.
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
const privateRows=new WeakSet();
function classify(p){if(privateRows.has(p))return p;if(!p||typeof p!=='object'||narrowJeans(p))return null;const name=String(p.name||''),n=name.toLowerCase().replaceAll('ё','е'),s=n+' '+String(p.description||'').toLowerCase(),{type:cat,color}=inspectProduct(p),price=Number(String(p.price).replace(/\s/g,'').replace(',','.'));if(!TYPES.some(([k])=>k===cat)||color!=='unknown'&&!COLORS.some(([k])=>k===color)||!Number.isFinite(price)||price<=0)return null;try{if(!['http:','https:'].includes(new URL(p.url).protocol))return null}catch{return null}let sub=p.subtype||match([['turtleneck','водолаз|turtleneck'],['sweater','свитер|sweater|sviter'],['longsleeve','лонгслив|long.?sleeve|longsliv'],['jumper','джемпер|jumper|dzhemper'],['sweatshirt','свитшот|sweatshirt'],['tee','футбол|t-shirt|tee'],['polo','поло|(?:^|[^a-z])polo(?:$|[^a-z])'],['shirt','рубаш|(?<!sweat)shirt|rubash'],['hoodie','худи|толстов|hoodie'],['jogger','джоггер|спортивн.*(?:брюк|штан)|(?:брюк|штан).*спортивн|jogger|sweatpants|track.pants'],['shorts','шорт|shorts'],['denim','джинс|jeans'],['cargo','карго|cargo'],['tailored','костюмн|со стрелк|tailored'],['sneaker','кроссов|кед|sneaker|trainer|krossov'],['boot','ботин|челси|сапог|boot|botink'],['sandal','сандал|sandal'],['leather_shoe','лофер|дерби|туфл|мокасин|loafer|derby|moccasin'],['cardigan','кардиган|cardigan'],['coat','пальто|coat'],['blazer','пиджак|blazer']],n)||cat;
 // A collar or fabric descriptor does not replace the item's structural role.
 if(cat==='layer'){
  const type=match([['cardigan','кардиган|cardigan'],['hoodie','худи|толстовк|hoodie'],['sweatshirt','свитшот|sweatshirt'],['jumper','джемпер|пуловер|jumper|pullover'],['sweater','свитер|sweater'],['blazer','пиджак|blazer']],n);
  if(type)sub=type;
 }
 if(cat==='outer'&&['blazer','shirt','denim','cargo','tee','polo','jumper','sweater'].includes(sub))sub=/пальто|coat/.test(n)?'coat':'outer';
 if(cat==='bottom'&&/джоггер|jogger/.test(n))sub='jogger';
 const traits=garmentTraits({...p,description:ownDescription(p.description)},cat,sub);if(cat==='top'&&(/(?:^|[^а-яa-z])(?:поло|polo)(?:$|[^а-яa-z])/iu.test(n)))sub='polo';if(traits.athletic_bottom)sub='jogger';if(cat==='bottom'&&traits.pockets==='utility'&&sub==='bottom')sub='cargo';const formal=Number.isFinite(p.formality)?p.formality:['tailored','leather_shoe','blazer','shirt','coat'].includes(sub)?3:['jogger','hoodie'].includes(sub)?0:['denim','cargo','sneaker','tee'].includes(sub)?1:2;const tags=new Set(Array.isArray(p.style_tags)?p.style_tags:[]);if(NEUTRAL.has(color)&&sub!=='jogger')tags.add('minimal');if(formal>=2){tags.add('classic');tags.add('soft_tailoring')}if(['black','gray','navy'].includes(color))tags.add('dark_minimal');if(sub==='denim'||['brown','olive'].includes(color)||/карго|кожа|деним|cargo|leather/i.test(s))tags.add('utility');if(['layer','outer'].includes(cat)||['denim','tailored','turtleneck','shirt','leather_shoe'].includes(sub)||cat==='bottom'&&sub!=='shorts')tags.add('winter_layered');if(cat!=='outer'&&!['hoodie','sweater','coat'].includes(sub))tags.add('summer_relaxed');return {...p,...traits,name,category:cat,color_family:color,colors:productColors(p,color),price,subtype:sub,formality:formal,style_tags:[...tags]}}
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
 const base=items.find(p=>p.category==='top'),layer=items.find(p=>p.category==='layer'),bottom=items.find(p=>p.category==='bottom'),outer=items.find(p=>p.category==='outer');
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
 const strongVisual=visual.filter(({v})=>v.saturation>.52&&v.contrast>.24);
 add(strongVisual.length>1,-5,'V-accent');
 add(visual.length>=2&&visual.every(({v})=>v.saturation<.28)&&visual.some(({v})=>v.lightness>.55)&&visual.some(({v})=>v.lightness<.35),3,'V-tonal-contrast');
 add(visual.some(({v})=>v.texture_signal>.075)&&visual.some(({v})=>v.texture_signal<.025),3,'V-texture-contrast');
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
 .split(/сочетайте|комбинируйте|носите с|идеально сочетается|style with|pair with|wear with|параметры модели|размер на модели|рост модели|обмеры изделия/iu)[0].replace(/без (?:принта|рисунка|логотипа)/g,'однотонный')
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
 const airy=/льнян|(?:^|[^а-я])лен(?:$|[^а-я])|льна|льном|муслин|сирсакер|linen|seersucker/.test(t)||p.material_family==='linen';
 const winter=p.warmth==='warm'||/зимн[ияе]|подкладк[аи] из меха|на меху|шерпа|с начесом|пуховик|утеплител/.test(t);
 const heavy=p.weight==='heavy'||p.fabric_weight==='heavy'||winter||/крупн[а-я]* вязк|драп[а-я]* пальто|плотн[а-я]* футер/.test(t);
 const fine=/поплин|оксфордск|меринос|кашемир|гладк[а-я]* (?:кож|шерст|ткан)|worsted|poplin|merino/.test(t)||p.surface_profile==='smooth';
 const relaxed=p.fit_profile==='oversize'||p.fit_profile==='relaxed'||p.leg_profile==='wide'||p.leg_shape==='wide'||p.fit==='wide';
 const cropped=p.hem_length==='cropped'||p.length==='short',long=p.hem_length==='long'||p.length==='long';
 const sports=p.category==='bottom'&&/футер|флисов|трико из|для трениров/.test(t)||['jogger','hoodie','sweatshirt'].includes(sub)||p.athletic_bottom||/спортивн[а-я]* (?:брюк|костюм|куртк)|олимпийк|беговы[ех] кроссов/.test(t);
 const work=sub==='cargo'||p.pockets==='utility'||/карго|парка|анорак|рипстоп|карман[а-я]* с клапан|утилитар|ripstop|utility|workwear|накладн[а-я]* боков[а-я]* карман/.test(t);
 const tailoring=/чинос|чинoс|chino|защип|со складк|стрелк|костюмн|шерст|классическ/.test(t);
 const dress=['blazer','tailored','leather_shoe','coat'].includes(sub)||/со стрелк|костюмн|делов[а-я]+ (?:рубаш|брюк)|двубортн|оксфорды|смокинг/.test(t);
 const print=p.print_scale==='bold'||p.pattern==='print'||/граффит|крупн[а-я]* логотип|контрастн[а-я]* вышивк|тай.дай|камуфляж|tie.dye/.test(t);
 const loud=print||/mnogocvetnyi|raznocvetnyi|разноцветн|многоцветн/.test(t+' '+String(p.url).split(/[?#]/)[0])||p.designer_statement||p.accent_level==='high'||p.color_tone==='vivid'||p.surface_profile==='shine'||/рван[а-я]* джинс|стразы|пайетк|деконструк|неонов/.test(t);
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
 if(statement>1||items.some(p=>!seasonAllows(p,season)))return null;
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
  if(patterned.some(p=>guide(p).print)&&patterned.every(p=>p.print_scale!=='subtle'))return null;
  add(patterned.every(p=>p.print_scale==='subtle'),-8,'pattern-scale')
 }
 if(prefs.expression==='accent')points+=accent===1?42:contrast?9:-12;
 if(prefs.expression==='bold')points+=(statement===1?38:accent===1?24:expressive?0:-14)+(scale?19:0)+(contrast?8:0);
 return {points,rules,mood:accent?'accent':expressive?'detail':'base'}
}

function normalizePreferences(value){
 const p=value&&typeof value==='object'?value:{},colors=new Set(COLORS.map(([k])=>k));
 const list=v=>[...new Set(Array.isArray(v)?v.filter(x=>colors.has(x)):[])].sort();
 const excluded=list(p.excluded);return {ignoreProfile:p.ignoreProfile===true,direction:Object.hasOwn(styleDirections,p.direction)?p.direction:'auto',expression:Object.hasOwn(expressions,p.expression)?p.expression:'mix',fit:['regular','relaxed','oversize'].includes(p.fit)?p.fit:'any',preferred:list(p.preferred).filter(c=>!excluded.includes(c)),excluded};
}
function preferenceAllowed(p,prefs){
 if(directionScore(p,prefs)<=-100||fitEvidence(p).mismatch||prefs.expression==='base'&&guide(p).accent)return false;
 if(!prefs.excluded.length)return true;
 const colors=p.colors?.length?p.colors:[p.color_family];
 // Unknown colors cannot be certified against an explicit exclusion.
 return p.color_family!=='unknown'&&!colors.some(c=>prefs.excluded.includes(c));
}
function preferenceWeight(p,prefs){
 let n=directionScore(p,prefs)+fitEvidence(p).points;const colors=p.colors?.length?p.colors:[p.color_family];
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
function evaluate(items,style,season,budget,preferences,learnedWeights){const prefs=normalizePreferences(preferences);if(items.some(narrowJeans)||items.some(p=>!preferenceAllowed(p,prefs)))return null;const cats=new Set(items.map(p=>p.category)),subs=new Set(items.map(p=>p.subtype)),colors=new Set(items.flatMap(p=>p.colors?.length?p.colors:p.color_family==='unknown'?[]:[p.color_family])),total=items.reduce((s,p)=>s+Math.round(p.price*100),0)/100,has=(...x)=>x.every(v=>subs.has(v)),any=(...x)=>x.some(v=>subs.has(v)),subset=(x,y)=>[...x].every(v=>y.has(v));if(total>budget||colors.size>3||cats.size!==items.length||items.length<2||!cats.has('bottom')||!['top','layer'].some(v=>cats.has(v))||(has('shorts') && !['summer','any'].includes(season)))return null;if(!layeringAllowed(items))return null;const paletteCheck=paletteTraits(items,colors);if(!paletteCheck.ok)return null;if(has('jogger')&&any('leather_shoe','tailored','blazer','coat','shirt'))return null;if(has('shirt')&&(has('turtleneck')||items.some(p=>p.category==='layer'&&(p.neckline==='high'||p.subtype==='sweater'&&p.neckline==='unknown'))))return null;if(season==='winter'&&has('shirt')&&!cats.has('layer'))return null;if(season==='summer'&&(cats.has('outer')||any('hoodie','coat','turtleneck','boot')))return null;if(season==='winter'&&items.some(p=>p.category==='shoe'&&!['boot','sneaker'].includes(p.subtype)))return null;if(season==='mid'&&any('sandal'))return null;if(style==='classic'&&any('jogger','hoodie'))return null;if(season==='summer'&&items.some(p=>p.weight==='heavy'||p.warmth==='warm'))return null;if(style==='dark_minimal'&&(items.some(p=>p.color_family==='unknown')||!subset(colors,new Set(['black','gray','navy','white']))))return null;const matches=style==='auto'?1:items.filter(p=>p.style_tags.includes(style)).length/items.length;
const unknownColors=items.filter(p=>p.color_family==='unknown').length;
const minimalWithUnverifiedColor=style==='minimal'&&unknownColors>0&&
 subset(colors,NEUTRAL)&&!any('jogger')&&
 items.every(p=>!['stripe','check','print'].includes(p.pattern))&&
 matches+unknownColors/items.length>=.5;
if(style!=='auto'&&matches<.5&&!minimalWithUnverifiedColor)return null;
let score=45+30*matches-16*unknownColors+paletteCheck.score,rules=[];if(paletteCheck.score>0)rules.push('C-harmony');if(paletteCheck.score<0)rules.push('C-contrast');const statements=items.filter(p=>p.designer_statement).length;if(statements===1){score+=5;rules.push('D01')}if(statements>1){score-=18*(statements-1);rules.push('D02')}const add=(ok,n,r)=>{if(ok){score+=n;rules.push(r)}};add(subset(colors,NEUTRAL),12,'C01');add(colors.size===1,3,'C03');add(colors.size===1&&new Set(items.map(p=>p.texture).filter(t=>t&&t!=='unknown')).size>1,3,'C03-texture');add(subset(colors,new Set(['beige','brown','olive','white'])),4,'C02');add(has('tailored','leather_shoe'),5,'F01');add(has('sneaker')&&items.some(p=>p.category==='bottom'&&['denim','cargo'].includes(p.subtype)&&(p.fit==='wide'||['wide','straight'].includes(p.leg_shape))),5,'F02');add(has('shirt')&&items.some(p=>p.category==='layer'&&['cardigan','jumper','sweater'].includes(p.subtype)&&p.neckline!=='high'),4,'L01');add(items.some(p=>p.category==='bottom'&&p.fit==='wide')&&items.some(p=>['top','outer'].includes(p.category)&&['compact','short','fitted'].includes(p.fit)),4,'P01');const bottom=items.find(p=>p.category==='bottom'),base=items.find(p=>p.category==='top'),layer=items.find(p=>p.category==='layer'),outer=items.find(p=>p.category==='outer');const wide=bottom&&(bottom.leg_shape==='wide'||bottom.fit==='wide');add(wide&&outer?.length==='short'&&outer.structure==='structured',6,'P03');add(wide&&[base,layer,outer].some(p=>p?.fit==='wide')&&['auto','utility','summer_relaxed','minimal','dark_minimal'].includes(style),2,'P02');add(base?.color_family==='white'&&['tee','longsleeve'].includes(base.subtype)&&base.fit==='fitted'&&layer?.length==='short'&&base.length==='long',3,'L02');add(bottom?.texture==='smooth'&&[base,layer,outer].some(p=>p?.texture==='textured'),5,'M01');add(style==='utility'&&items.some(p=>p.material_family==='denim')&&items.some(p=>p.material_family==='leather'||p.material_family==='cotton'&&p.weight==='heavy'),5,'M02');if(items.filter(p=>['stripe','check','print'].includes(p.pattern)).length>1){score-=7;rules.push('C-pattern')}if(colors.size===3&&[...colors].filter(c=>!NEUTRAL.has(c)).length>=2){score-=8;rules.push('C-accent')}if(bottom?.pockets==='utility'&&style==='classic'){score-=7;rules.push('F-utility')}if(bottom?.leg_shape==='tapered'&&outer?.length==='short'&&outer.fit==='wide'&&style==='classic'){score-=3;rules.push('P-tapered')}const review=styleReview(items,prefs,season);if(!review)return null;score+=review.points;rules.push(...review.rules);const harmony=styleHarmony(items,style);score+=harmony.score;rules.push(...harmony.rules);score+=items.reduce((n,p)=>n+preferenceWeight(p,prefs),0);score+=Math.max(-18,Math.min(18,items.reduce((n,p)=>n+tasteAdjustment(p,learnedWeights,prefs),0)));let f=items.map(p=>p.formality);score-=Math.max(0,Math.max(...f)-Math.min(...f)-2)*4;return {items,total,mood:review.mood,score:Math.round(Math.max(0,Math.min(100,score))*10)/10,styleScore:Math.round(score*10)/10,rules}}
function outfitKey(items){return JSON.stringify(items.map(p=>p.url).sort())}
function effectiveSeason(style,season){return season==='any'?(style==='winter_layered'?'winter':style==='summer_relaxed'?'summer':'any'):season}
function seasonAllows(p,season){
 const g=guide(p);
 if(season==='summer'&&(g.heavy||/флис|футер с начесом|шерпа/.test(g.t)||p.category==='layer'&&p.sleeve_length!=='short'||p.material_family==='wool'&&!/летн[а-я]* шерст|тонк[а-я]* шерст|тропическ|tropical wool/.test(g.t)))return false;
 if((season==='winter'&&g.airy&&p.category!=='shoe')||(season==='summer'&&g.winter)||(/термобель|пижам|домашн[а-я]* (?:брюк|футболк|штаны)|кальсон|трусы|боксеры/.test(g.t.split(' ').slice(0,5).join(' '))))return false;
 return !(season==='summer'&&(p.weight==='heavy'||p.warmth==='warm'||p.category==='outer'||['hoodie','coat','turtleneck','boot'].includes(p.subtype)))&&!(season==='winter'&&(p.category==='shoe'&&!['boot','sneaker'].includes(p.subtype)))&&!(season==='mid'&&p.subtype==='sandal')}
function catalogGroups(products,preferences){const prefs=normalizePreferences(preferences);const groups={top:[],bottom:[],shoe:[],layer:[],outer:[]},seen=new Set();for(const p of products.slice(0,20000)){const x=classify(p);if(x&&!seen.has(x.url)&&x.available!==false&&preferenceAllowed(x,prefs)){seen.add(x.url);groups[x.category].push(x)}}return groups}
function seasonalMinimums(groups,season){
 return Object.fromEntries(Object.entries(groups).map(([category,items])=>[
   category,items.reduce((min,item)=>seasonAllows(item,season)?Math.min(min,item.price):min,Infinity)
 ]));
}
function outfitDetails(o,minimums,effective,budget){
if(!Number.isFinite(budget)||budget<=0)throw Error('Укажите положительный бюджет');
const items=o.items,warm=p=>p.category==='layer'&&p.subtype!=='blazer'||p.subtype==='turtleneck';const cats=new Set(items.map(p=>p.category));let missing=[];if(!cats.has('shoe'))missing.push('shoe');if(effective==='winter'){for(const k of ['top','layer','outer'])if(!cats.has(k)&&!(k==='top'&&items.some(p=>p.category==='layer'&&p.standalone)))missing.push(k)}else if(effective==='mid'&&!items.some(warm))missing.push('layer');if(!cats.has('top')&&!cats.has('layer')&&effective!=='winter')missing.push('top');o.missing=[...new Set(missing)];o.complete=!o.missing.length;o.season=effective;const shoe=items.find(p=>p.category==='shoe');const hasWarm=items.some(warm);const selfContained=items.some(p=>p.category==='layer'&&p.standalone);const hasOuter=cats.has('outer');const hasBase=cats.has('top')||cats.has('layer');o.priority=effective==='winter'?(hasWarm?8:0)+(hasOuter?4:0)+(hasWarm&&cats.has('layer')&&(cats.has('top')||selfContained)?2:0)+(shoe?1:0):effective==='mid'?(hasWarm?8:0)+(hasOuter?4:0)+(shoe?1:0):effective==='summer'?(shoe?1:0):(hasBase?4:0)+(shoe?1:0);if(o.complete)o.priority+=16;o.shoeBonus=shoe?(effective==='winter'?(shoe.subtype==='boot'?22:0):effective==='mid'?(shoe.subtype==='boot'?0:8):0):0;
const labels={shoe:'обувь',top:'базовый верх',layer:'утепляющий слой',outer:'верхняя одежда'};
o.notes=o.missing.map(k=>{const min=minimums[k];return min===Infinity?'В загруженном ассортименте не найдено: '+labels[k]+'.':o.total+min>budget?'В этот комплект в заданном бюджете не помещается: '+labels[k]+'.':'Не удалось добавить совместимый элемент: '+labels[k]+'.'});if(items.some(p=>p.color_family==='unknown'))o.notes.push('Цвет некоторых вещей не указан магазином и требует проверки по фото.');if(items.some(p=>p.no_overlayer)&&!cats.has('outer')&&['winter','mid'].includes(effective))o.notes.push('Дизайнерский верх выбран самостоятельным: верхний слой не добавлен, проверьте соответствие погоде.');if(effective==='winter'&&items.some(p=>p.category==='outer'&&!guide(p).winter))o.notes.push('Проверьте утепление верхней одежды в карточке магазина.');if(effective==='winter'&&shoe?.subtype==='sneaker')o.notes.push('Кеды или кроссовки вместо зимних ботинок: вариант для мягкой погоды, утепление не подтверждено.');return o}
function productStore(p){try{return new URL(p.url).hostname.toLowerCase().replace(/^www\./,'')}catch{return ''}}
function outfitStoreCount(items){return new Set(items.map(productStore).filter(Boolean)).size}
// Exact cheapest valid foundation in the available catalog; full seasonal outfit is a separate metric.
function minimumOutfitPrice(products,season='any',preferences){
 const prefs=normalizePreferences(preferences),groups=catalogGroups(products,prefs);
 const tops=[...groups.top,...groups.layer].filter(p=>seasonAllows(p,season)).sort((a,b)=>a.price-b.price),bottoms=groups.bottom.filter(p=>seasonAllows(p,season)).sort((a,b)=>a.price-b.price);
 let best=Infinity;
 for(const top of tops){if(!bottoms.length||top.price+bottoms[0].price>=best)break;for(const bottom of bottoms){const price=(Math.round(top.price*100)+Math.round(bottom.price*100))/100;if(price>=best)break;if(evaluate([top,bottom],'auto',season,price,prefs)){best=price;break}}}
 return Number.isFinite(best)?best:null
}
function generate(products,style,budget,season='any',previous=[],locked=[],minBudget=0,preferences,taste){const prefs=normalizePreferences(preferences),learnedWeights=tasteWeights(taste);
if(!Number.isFinite(budget)||budget<=0)throw Error('Укажите положительный бюджет');
if(!Number.isFinite(minBudget)||minBudget<0||minBudget>budget)throw Error('Некорректный диапазон бюджета');
const effective=effectiveSeason(style,season),groups=catalogGroups(products,prefs),seasonal=p=>seasonAllows(p,effective);
const lockedUrls=new Set(locked.map(p=>typeof p==='string'?p:p.url)),lockedByCategory=new Map();
for(const url of lockedUrls){const p=Object.values(groups).flat().find(x=>x.url===url);if(!p||!seasonal(p)||lockedByCategory.has(p.category))return [];lockedByCategory.set(p.category,p)}
if([...lockedByCategory.values()].reduce((sum,p)=>sum+p.price,0)>budget)return [];
const lists=Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,v.filter(p=>p.price<=budget&&seasonal(p)).sort((a,b)=>preferenceWeight(b,prefs)-preferenceWeight(a,prefs)||tasteAdjustment(b,learnedWeights,prefs)-tasteAdjustment(a,learnedWeights,prefs)||Number(b.style_tags.includes(style))-Number(a.style_tags.includes(style))||a.price-b.price)]));
// Generate clothing foundations first, then all permitted additions. Outerwear never replaces the foundation.
const patterns=[];
for(const base of [['top','bottom'],['layer','bottom']]){
 const extras=effective==='summer'?['shoe']:['outer','shoe'];
 for(let mask=0;mask<(1<<extras.length);mask++)patterns.push([...base,...extras.filter((_,i)=>mask&(1<<i))]);
}
if(effective!=='summer')for(let mask=0;mask<4;mask++)patterns.push(['top','layer','bottom',...['outer','shoe'].filter((_,i)=>mask&(1<<i))]);
const minimums=seasonalMinimums(groups,effective);
const candidates=[],keys=new Set(previous.map(o=>outfitKey(o.items))),patternSeen=new Set();let seed=71;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
function visit(items){if(items.reduce((v,p)=>v+p.price,0)>budget+.001)return;const key=outfitKey(items);if(keys.has(key))return;keys.add(key);const o=evaluate(items,style,effective,budget,prefs,learnedWeights);if(!o||o.total<minBudget)return;const detail=outfitDetails(o,minimums,effective,budget);detail.storeCount=outfitStoreCount(items);candidates.push(detail)}
for(const pattern of patterns){if([...lockedByCategory.keys()].some(k=>!pattern.includes(k)))continue;const pk=pattern.slice().sort().join('|');if(patternSeen.has(pk))continue;patternSeen.add(pk);const pools=pattern.map(k=>lockedByCategory.has(k)?[lockedByCategory.get(k)]:lists[k]);if(pools.some(p=>!p.length))continue;const combinations=pools.reduce((n,p)=>n*p.length,1);if(combinations<=3500){const walk=(i,arr,total)=>{if(total>budget)return;if(i===pools.length){visit(arr);return}for(const p of pools[i])walk(i+1,[...arr,p],total+p.price)};walk(0,[],0)}else{
 // Explore both the affordable end and high-scoring garments before uniform sampling.
 const cheap=pools.map(a=>a.slice().sort((a,b)=>a.price-b.price).slice(0,6));
 for(let i=0;i<2300;i++){
  const items=i<120?cheap.map(a=>a[Math.floor(rand()*a.length)]):pools.map(a=>a[Math.floor(rand()*(i<460?Math.min(14,a.length):a.length))]);
  visit(items)
 }for(let i=0;i<Math.min(900,Math.max(...pools.map(p=>p.length)));i++)visit(pools.map((p,j)=>p[(i+j)%p.length]));visit(pools.map(p=>p.reduce((a,b)=>a.price<b.price?a:b)));const byStore=pools.map(pool=>{const map=new Map();for(const p of pool){const host=productStore(p);if(!map.has(host))map.set(host,[]);map.get(host).push(p)}return map});if(new Set(byStore.flatMap(map=>[...map.keys()])).size>1){for(let i=0;i<600;i++){const used=new Set(),items=[];const order=pools.map((_,j)=>j).sort((a,b)=>byStore[a].size-byStore[b].size||((a+i)%pools.length)-((b+i)%pools.length));for(const j of order){const map=byStore[j],fresh=[...map.keys()].filter(h=>!used.has(h)),hosts=fresh.length?fresh:[...map.keys()],host=hosts[Math.floor(rand()*hosts.length)],pool=map.get(host);used.add(host);items[j]=pool[Math.floor(rand()*pool.length)]}visit(items)}}}}
// Explicit store assignments: equal search opportunity even for very small catalogs.
const storeKeyCache=new Map();
const hostOf=p=>{if(!storeKeyCache.has(p.url))storeKeyCache.set(p.url,productStore(p));return storeKeyCache.get(p.url)};
if(new Set(Object.values(lists).flat().map(hostOf)).size>1){
 for(const pattern of patterns){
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
const selected=[],counts=new Map(),palettes=new Map(),shapes=new Map();
const palette=o=>[...new Set(o.items.flatMap(p=>p.colors||[p.color_family]))].sort().join('|');
const shape=o=>o.items.map(p=>p.subtype+' '+p.fit+' '+(p.leg_shape||'')+' '+(p.length||'')).sort().join('|');
for(const o of previous){for(const p of o.items)counts.set(p.url,(counts.get(p.url)||0)+1);palettes.set(palette(o),(palettes.get(palette(o))||0)+1);shapes.set(shape(o),(shapes.get(shape(o))||0)+1)}
const modelCache=new WeakMap(), modelKey=p=>{if(modelCache.has(p))return modelCache.get(p);const key=p.category+'|'+String(p.name||'').toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9]+/giu,' ').trim()+'|'+p.color_family;modelCache.set(p,key);return key};
const history=previous.concat(selected),batchCounts=new Map(),modelHistory=new Map();
for(const o of previous)for(const p of o.items){const k=modelKey(p);modelHistory.set(k,(modelHistory.get(k)||0)+1)}
while(selected.length<5&&candidates.length){let best=-1,bscore=-Infinity;const priority=candidates.reduce((n,o)=>Math.max(n,o.priority),-Infinity);
for(let i=0;i<candidates.length;i++){const o=candidates[i];if(o.priority!==priority)continue;const overlap=history.reduce((max,z)=>Math.max(max,o.items.filter(p=>z.items.some(q=>modelKey(q)===modelKey(p))).length/Math.max(o.items.length,z.items.length)),0);let penalty=0;
for(const p of o.items){if(lockedUrls.has(p.url))continue;const k=modelKey(p),used=batchCounts.get(k)||0;penalty+=used*used*(p.category==='outer'?38:p.category==='bottom'?48:p.category==='shoe'?18:42)+(modelHistory.get(k)||0)*35+(counts.get(p.url)||0)*10;}
const score=(o.styleScore??o.score)+o.shoeBonus+Math.min(2,o.storeCount-1)*2+(prefs.expression==='mix'&&o.mood===['base','detail','base','accent','detail'][selected.length]?23:0)-penalty-70*overlap-22*(palettes.get(palette(o))||0)-15*(shapes.get(shape(o))||0);if(score>bscore){best=i;bscore=score}}
if(best<0)break;const o=candidates.splice(best,1)[0];selected.push(o);history.push(o);for(const p of o.items){counts.set(p.url,(counts.get(p.url)||0)+1);const k=modelKey(p);batchCounts.set(k,(batchCounts.get(k)||0)+1)}palettes.set(palette(o),(palettes.get(palette(o))||0)+1);shapes.set(shape(o),(shapes.get(shape(o))||0)+1)}
return selected}
function replacementGroup(p){return ['top','layer'].includes(p.category)?'upper':p.category}
function replacements(products,outfit,index,style,budget,season='any',minBudget=0,preferences,taste){const prefs=normalizePreferences(preferences),learnedWeights=tasteWeights(taste);
if(!Number.isFinite(budget)||budget<=0||!Number.isFinite(minBudget)||minBudget<0||minBudget>budget||!outfit?.items?.[index])return [];
const effective=effectiveSeason(style,season),groups=catalogGroups(products,prefs),old=outfit.items[index],other=outfit.items.filter((_,i)=>i!==index),used=new Set(outfit.items.map(p=>p.url)),options=[];
const minimums=seasonalMinimums(groups,effective);
const original=outfitDetails({items:outfit.items,total:outfit.total},minimums,effective,budget);
for(const p of Object.values(groups).flat()){
if(used.has(p.url)||replacementGroup(p)!==replacementGroup(old)||!seasonAllows(p,effective))continue;
const items=outfit.items.map((v,i)=>i===index?p:v);
if(!items.some(x=>x.category==='top'||x.category==='layer'))continue;
const o=evaluate(items,style,effective,budget,prefs,learnedWeights);if(!o||o.total<minBudget)continue;
const result=outfitDetails(o,minimums,effective,budget);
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
if(typeof module!=='undefined')module.exports={guide,styleDirections,expressions,capsuleBase,fitEvidence,setStylistProfile,styleReview,classify,evaluate,generate,inspectProduct,replacements,outfitKey,rebuildWithLocks,normalizePreferences,normalizeTaste,updateTaste,tasteWeights,tasteAdjustment,seasonAllows,outfitDetails,seasonalMinimums,preferenceAllowed,preferenceWeight,productStore,minimumOutfitPrice};
