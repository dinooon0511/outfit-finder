'use strict';
const fs=require('node:fs'),{priceSafe}=require('./visual-passport-v8.cjs');
const d=JSON.parse(fs.readFileSync('v8-input/report.json','utf8')),result=[];
for(const r of d.scenarios.filter(r=>r.kind==='capsule')){
 const adapt=x=>({complete:x.status==='ok',total:x.total,distinctBaseCount:x.distinct,quality:x.quality});
 const safe=priceSafe(adapt(r.baseline),adapt(r.visual));
 result.push({pool:r.pool,season:r.season,decision:safe?'retain_v8_choice':'retain_baseline_price_guard',before:r.baseline.total,v8:r.visual.total,after:safe?r.visual.total:r.baseline.total,bases:[r.baseline.distinct,r.visual.distinct]});
}
fs.writeFileSync('v8-input/price-replay.json',JSON.stringify(result,null,2));console.log('V8_PRICE_REPLAY',JSON.stringify(result));
