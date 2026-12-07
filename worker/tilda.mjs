// Public Tilda markup only. No private endpoints or invented variant URLs.
const decode=s=>String(s??"").replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/&amp;/gi,"&").replace(/&nbsp;|&#160;/gi," ").replace(/&#(\d{1,6});/g,(_,n)=>Number(n)<=0x10ffff?String.fromCodePoint(Number(n)):"");
const clean=s=>decode(String(s??"").replace(/<[^>]*>/g," ")).replace(/\s+/g," ").trim();
const attrs=s=>Object.fromEntries([...s.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+))/g)].map(m=>[m[1].toLowerCase(),decode(m[2]??m[3]??m[4])]));
function safeUrl(raw,base,same=true){try{if(!raw)return;const u=new URL(raw,base);if(u.protocol!=="https:"||u.username||u.password||u.port||(same&&u.origin!==new URL(base).origin))return;u.hash="";return u.href}catch{}}
const productUrl=u=>!!u&&/\/tproduct\/[^/]+\/?$|\/catalog\/\d{6,}-[^/]+\/?$/i.test(new URL(u).pathname);
function money(v){const s=String(v??"").replace(/\s/g,"").replace(",",".");return /^\d+(?:\.\d{1,2})?$/.test(s)&&Number(s)>0?Number(s):null}
function currency(v){return /^(?:rub|rur|₽|руб\.?|р\.)$/iu.test(clean(v))?"RUB":undefined}
function explicitColor(text){return clean(text).match(/(?:^|[;\n])\s*(?:цвет|colou?r)\s*:\s*([^;|]{2,45}?)(?=\s+(?:состав|размер|материал|артикул)\s*:|$|;)/iu)?.[1]?.trim()}
export function archivedProduct(raw){try{return /(?:^|\/)(?:soldout|sold-out|archive|archived)(?:\/|$)/i.test(new URL(raw).pathname)}catch{return false}}
export function tildaMetadataCard(html,base){
if(!productUrl(base)||archivedProduct(base))return [];
const meta={};let matched=false;const path=new URL(base).pathname;const uid=(path.match(/\/tproduct\/\d+-(\d{6,})-/i)||path.match(/\/catalog\/(\d{6,})-/i))?.[1];
for(const m of html.matchAll(/<meta\b[^>]*>/gi)){const a=attrs(m[0]);const k=(a.property||a.name||a.itemprop||"").toLowerCase();if(k&&a.content)meta[k]=a.content}
if(uid){for(const m of html.matchAll(/<[a-z][^<>]{0,8000}\bdata-product-(?:uid|lid)\s*=[^<>]{0,8000}>/gi)){const a=attrs(m[0]);if([a["data-product-uid"],a["data-product-lid"]].includes(uid)){matched=true;break}}}
if(!matched)return [];
const direct=money(meta["product:price:amount"]||meta["og:price:amount"]||meta.price),low=money(meta.lowprice),high=money(meta.highprice);
const price=direct??(low!==null&&low===high?low:null);
const cur=currency(meta["product:price:currency"]||meta["og:price:currency"]||meta.pricecurrency);
const name=clean(meta["og:title"]).slice(0,300);if(!name||price===null||!cur)return [];
const description=clean(meta["og:description"]||meta.description).slice(0,4000);
const image=safeUrl(meta["og:image"],base,false);
const unavailable=/outofstock|soldout|discontinued/i.test(meta["product:availability"]||meta.availability||"");
return [{url:base,name,price,currency:cur,description,image,color:clean(meta["product:color"]||meta.color||explicitColor(description)).slice(0,80)||undefined,available:unavailable?false:null,source:"Tilda product metadata"}]
}
export function extractTilda(html,base,{card=false}={}){
html=String(html??"");const rows=new Map();let defaultCurrency;
for(const m of html.matchAll(/<meta\b[^>]*>/gi)){const a=attrs(m[0]);if(/^(?:product:price:currency|og:price:currency|pricecurrency)$/i.test(a.property||a.name||a.itemprop||""))defaultCurrency=currency(a.content)||defaultCurrency}
function add(raw){
const url=safeUrl(raw.url,base);const price=money(raw.price),name=clean(raw.name).slice(0,300),cur=currency(raw.currency)||defaultCurrency;
if(!productUrl(url)||archivedProduct(url)||!name||price===null||!cur)return;
const row={url,name,price,currency:cur,description:clean(raw.description).slice(0,4000),color:clean(raw.color||explicitColor(raw.description)).slice(0,80)||undefined,image:safeUrl(raw.image,base,false),attributes:clean(raw.attributes).slice(0,3500),available:raw.available===false?false:null,source:"Tilda public product"};
const prev=rows.get(url);if(!prev)rows.set(url,row);else rows.set(url,{...prev,color:prev.color||row.color,image:prev.image||row.image,description:prev.description||row.description,attributes:prev.attributes||row.attributes});
}
let count=0;
for(const match of html.matchAll(/<[a-z][^<>]{0,8000}\bdata-product-(?:uid|lid|name|price)\s*=[^<>]{0,8000}>/gi)){
if(++count>350)break;const a=attrs(match[0]);const uid=a["data-product-uid"]||a["data-product-lid"];if(!uid)continue;
const segment=html.slice(match.index+match[0].length,match.index+match[0].length+6000).split(/<[^<>]*\bdata-product-(?:uid|lid)\s*=/i)[0];
let url=safeUrl(a["data-product-url"]||a["data-product-link"],base);
if(!productUrl(url)){for(const anchor of segment.matchAll(/<a\b[^>]*>/gi)){const candidate=safeUrl(attrs(anchor[0]).href,base);if(productUrl(candidate)&&new URL(candidate).pathname.includes(String(uid))){url=candidate;break}}}
if(!productUrl(url)&&card&&productUrl(base)&&new URL(base).pathname.includes(String(uid)))url=base;
if(!productUrl(url))continue;
const explicit=segment.match(/(?:^|>)\s*(\d{1,3}(?:[ \u00a0]\d{3})+|\d{3,7})\s*(₽|руб\.?)\s*</iu);
add({url,name:a["data-product-name"],price:a["data-product-price"]||explicit?.[1],currency:a["data-product-currency"]||explicit?.[2],image:a["data-product-img"]||a["data-product-image"],color:a["data-product-color"],description:a["data-product-description"]||a["data-product-descr"],attributes:a["data-product-characteristics"]});
}
// JSON embedded in public HTML: only actual products with explicit URLs and prices.
let nodes=0;
function walk(v,depth=0){if(!v||typeof v!=="object"||depth>24||++nodes>9000)return;
if(!Array.isArray(v)){const url=v.url||v.productUrl||v.link;const offer=Array.isArray(v.offers)?v.offers.length===1?v.offers[0]:null:v.offers;const image=Array.isArray(v.image)?v.image[0]:v.image||v.img;const chars=Array.isArray(v.characteristics)?v.characteristics.map(x=>typeof x==="object"?[x.title||x.name,x.value].filter(Boolean).join(": "):"").join("; "):"";
if(url&&(v.uid||v.productId||v["@type"]==="Product")&&(!Array.isArray(v.offers)||v.offers.length===1))add({url,name:v.title||v.name,price:offer?.price??v.price,currency:offer?.priceCurrency||v.currency||v.priceCurrency,image:typeof image==="string"?image:image?.url,color:typeof v.color==="string"?v.color:undefined,description:v.description||v.descr,attributes:chars,available:v.available===false||/OutOfStock/i.test(offer?.availability||"")?false:null});
}
for(const x of Object.values(v))if(typeof x==="object")walk(x,depth+1)}
for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){if(nodes>9000)break;if(m[2].length>1000000||!/^application\/(?:ld\+json|json)$/i.test(attrs(m[1]).type||""))continue;try{walk(JSON.parse(m[2]))}catch{}}
if(card){for(const p of tildaMetadataCard(html,base)){const old=rows.get(p.url);rows.set(p.url,old?{...old,image:p.image||old.image,description:old.description||p.description,color:old.color||p.color,available:old.available===false||p.available===false?false:null}:p)}}
return [...rows.values()].slice(0,250)
}
export function mergeTildaRows(generic,special){const map=new Map(generic.filter(p=>!archivedProduct(p.url)).map(p=>[p.url,p]));for(const p of special){if(archivedProduct(p.url))continue;const old=map.get(p.url);map.set(p.url,old?{...old,color:old.color||p.color,image:p.source==="Tilda product metadata"?(p.image||old.image):(old.image||p.image),description:old.description||p.description,attributes:[old.attributes,p.attributes].filter(Boolean).join("; ").slice(0,6000),available:old.available===false||p.available===false?false:old.available??p.available}:p)}return [...map.values()]}
