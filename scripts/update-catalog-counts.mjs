import fs from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {classify}=require('../engine.js');
const hosts=JSON.parse(fs.readFileSync(new URL('../index.html',import.meta.url),'utf8').match(/const BRAND_DIRECTORY = (.*);/)[1]).map(([host])=>host);
const counts={};
for(const host of hosts){
 const snapshot=JSON.parse(fs.readFileSync(new URL('../catalogs/'+host+'.json',import.meta.url),'utf8'));
 if(snapshot.schema!==1||snapshot.host!==host||!Array.isArray(snapshot.products))throw Error('Invalid catalog: '+host);
 counts[host]=snapshot.blocked?0:new Set(snapshot.products.filter(p=>{try{return new URL(p.url).hostname===host&&['confirmed','store-confirmed'].includes(p.audienceStatus)&&p.available!==false&&p.currency==='RUB'&&Number.isFinite(p.price)&&p.price>0&&classify(p)}catch{return false}}).map(p=>p.url)).size;
}
fs.writeFileSync(new URL('../catalog-counts.json',import.meta.url),JSON.stringify({schema:1,counts},null,2)+'\n');
