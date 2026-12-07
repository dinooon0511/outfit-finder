// Passive storefront fingerprinting. No remote calls, credentials or guessed endpoints.
const RULES=[
["tilda",[[/tilda-blocks|tilda-blocks-page|tilda\.ws\/js\/tilda/i,4,"Tilda assets"],[/t-store__|t706__|t-store__prod/i,4,"Tilda store markup"],[/data-tilda-project-id|data-tilda-page-id/i,4,"Tilda project metadata"],[/static\.tildacdn\.(?:com|net|ru)/i,2,"Tilda CDN"],[/\/tproduct\//i,2,"Tilda product links"]]],
["insales",[[/insales-shop\.com|static\.insales-cdn\.com|assets\.insalescdn\.com/i,4,"InSales assets"],[/\bInSales\.(?:Shop|Product|Cart)|\bInsalesThemeSettings\b/i,5,"InSales runtime"],[/<meta[^>]+(?:generator[^>]+insales|insales[^>]+generator)/i,6,"InSales generator"]]],
["bitrix",[[/\/bitrix\/(?:js|components|templates|cache|css)\//i,5,"Bitrix assets"],[/\bBX\.(?:ready|ajax|message|Sale)\b/i,3,"Bitrix runtime"],[/<meta[^>]+generator[^>]+1[cс][ -]?bitrix/i,6,"Bitrix generator"]]],
["woocommerce",[[/\/wp-content\/plugins\/woocommerce\//i,5,"WooCommerce plugin"],[/\bwoocommerce(?:-page|-product-gallery|_params)\b/i,4,"WooCommerce markup"],[/\/wp-json\/wc\/store\//i,4,"WooCommerce public Store API reference"]]],
["shopify",[[/cdn\.shopify\.com\/s\/files\//i,4,"Shopify CDN"],[/\bShopify\.(?:shop|theme|routes)\b/i,5,"Shopify runtime"]]],
["nextjs",[[/id\s*=\s*["']__NEXT_DATA__["']/i,5,"Next.js data"],[/\/_next\/static\//i,4,"Next.js assets"],[/self\.__next_f\.push/i,4,"Next.js flight data"]]],
["nuxt",[[/id\s*=\s*["']__NUXT_DATA__["']/i,5,"Nuxt data"],[/window\.__NUXT__\s*=/i,4,"Nuxt runtime"],[/\/_nuxt\//i,3,"Nuxt assets"]]]
];
export function detectPlatform(html){
const source=String(html||"").slice(0,1200000);
const found=RULES.map(([id,rules])=>{let score=0,evidence=[];for(const [re,w,label] of rules){if(re.test(source)){score+=w;evidence.push(label)}}return {id,score,evidence}}).filter(x=>x.score>=4).sort((a,b)=>b.score-a.score);
const top=found[0],ambiguous=!!(top&&found[1]&&top.score-found[1].score<=1);
const platform=!top||ambiguous?"unknown":top.id;
const signals={jsonLd:/application\/ld\+json/i.test(source),embeddedJson:/application\/json|__NEXT_DATA__|__NUXT_DATA__/i.test(source),productBlocks:/data-product-(?:id|uid|lid|name|price)|itemtype\s*=\s*["'][^"']*schema\.org\/Product/i.test(source),feedHint:/href\s*=\s*["'][^"']+\.(?:yml|xml|csv)(?:\?[^"']*)?["']/i.test(source)};
const preferred={tilda:"tilda-catalog",insales:"insales-catalog",bitrix:"bitrix-catalog",woocommerce:"woocommerce-store",shopify:"shopify-catalog",nextjs:"embedded-json",nuxt:"embedded-json"}[platform]||"generic-html";
return {platform,confidence:platform==="unknown"?"unknown":top.score>=8?"high":"medium",evidence:top?.evidence||[],candidates:found.slice(0,3),signals,preferredStrategy:preferred,activeStrategy:"generic-http"};
}
