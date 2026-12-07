// Conservative audience inference: a category is not evidence about the entire shop.
const male=/(?:мужск[а-яё]*|для мужчин|men['’]s|menswear|men clothing|male clothing|for men)/iu;
const female=/(?:женск[а-яё]*|для женщин|women['’]s|womenswear|women clothing|for women|female clothing)/iu;
const unisex=/(?:унисекс|unisex|genderless)/iu;
const kids=/(?:детск[а-яё]*|для детей|kids clothing|children['’]s)/iu;
export function detectAudience(html,base){
const src=String(html||"").slice(0,2000000),root=new URL(base);if(root.pathname!=="/")return {audience:"unknown",evidence:[]};
const fields=[];for(const m of src.matchAll(/<title\b[^>]*>([\s\S]{0,500}?)<\/title>/gi))fields.push(m[1]);
for(const m of src.matchAll(/<meta\b[^>]*>/gi)){const a=Object.fromEntries([...m[0].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(x=>[x[1].toLowerCase(),x[2]??x[3]]));if(/^(description|og:description|og:title)$/i.test(a.name||a.property||""))fields.push(a.content||"")}
const text=fields.join(" ").replace(/<[^>]*>/g," ");const navFemale=/<a\b[^>]*href\s*=\s*["'][^"']*\/(?:women|woman|womenswear|female|kids|girls|children|zhensk[a-z]*)(?:[\/_"'-]|$)/i.test(src)||/<a\b[^>]*>\s*(?:женщинам|женская одежда|женское|women|womenswear|kids)\s*<\/a>/iu.test(src);
if(female.test(text)||kids.test(text)||navFemale)return {audience:"mixed-or-other",evidence:["female or children storefront signal"]};
if(male.test(text))return {audience:"men",evidence:["explicit men's storefront metadata"]};
if(unisex.test(text))return {audience:"unisex",evidence:["explicit unisex storefront metadata"]};
return {audience:"unknown",evidence:[]}
}
