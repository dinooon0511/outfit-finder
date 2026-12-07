import assert from "node:assert/strict";
import {detectPlatform} from "../worker/platform.mjs";
const cases=[
["Tilda",'<script src="https://static.tildacdn.com/js/tilda-blocks.js"></script><div class="t-store__card">',"tilda"],
["InSales",'<script src="https://static.insales-cdn.com/x.js"></script>',"insales"],
["Bitrix",'<script src="/bitrix/js/main/core.js"></script>',"bitrix"],
["WooCommerce",'<script src="/wp-content/plugins/woocommerce/a.js"></script>',"woocommerce"],
["Shopify",'<script>Shopify.shop="example";</script>',"shopify"],
["Next.js",'<script id="__NEXT_DATA__" type="application/json">{}</script>',"nextjs"],
["Nuxt",'<script id="__NUXT_DATA__">[]</script>',"nuxt"],
["Weak Tilda clue",'<a href="/tproduct/123">item</a>',"unknown"],
["Generic collection",'<a href="/collection/men">men</a>',"unknown"],
["Ambiguous platform",'<script src="/bitrix/js/a.js"></script><script id="__NEXT_DATA__"></script>',"unknown"],
["Empty","", "unknown"]
];
for(const [name,html,expected] of cases){
const result=detectPlatform(html);
assert.equal(result.platform,expected,name);
assert.equal(result.activeStrategy,"generic-http",name);
}
assert.equal(detectPlatform('<script type="application/ld+json">{}</script>').signals.jsonLd,true);
assert.equal(detectPlatform('<a href="/products.yml">feed</a>').signals.feedHint,true);
console.log("Platform detection: all 13 checks passed");
