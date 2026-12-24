// Run against a private preview output, not on production and not with real purchases.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const engine = require('../engine.js');
(async () => {
  const dir = path.resolve(process.argv[2] || '');
  const actual = JSON.parse(fs.readFileSync(path.join(dir, 'catalogs/www.sela.ru.json'), 'utf8'));
  assert.equal(actual.source, 'admitad-yml-private');
  assert.equal(actual.publicationApproved, false);
  assert(actual.products.every(p => !p.affiliateUrl && new URL(p.url).hostname === 'www.sela.ru'));
  const html = fs.readFileSync(path.join(dir,'index.html'),'utf8');
  const start = html.indexOf('async function preparedCatalog(');
  const end = html.indexOf('async function scanShop(', start);
  assert(start >= 0 && end > start);
  // Exercise the real preparedCatalog implementation with local files and no external network.
  const context = {
    URL, Date, Number, Array, classify: engine.classify,
    publishedHost: host => host, PREPARED_HOSTS: new Set(['www.sela.ru']), CATALOG_TTL: 86400000,
    requestTimeout: () => undefined,
    hasOutfitBase: rows => {const cats=new Set(rows.map(p=>engine.classify(p)?.category));return cats.has('bottom')&&(cats.has('top')||cats.has('layer'));},
    fetch: async url => ({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(dir,url),'utf8'))})
  };
  vm.createContext(context);
  vm.runInContext(html.slice(start,end),context);
  const result = await context.preparedCatalog(new URL('https://www.sela.ru/'));
  assert(result && result.products.length>0);
  assert(result.products.every(p=>!p.affiliateUrl));
  const looks = engine.generate(result.products,'auto',20000,'summer');
  assert(looks.length>0 && looks.every(x=>x.total<=20000));
  console.log('Prepared catalog adapter verified:',result.products.length,'products;',looks.length,'summer looks');
  const rejected = new Map();
  for (const p of actual.products) {
    if (engine.classify(p)) continue;
    const reason = engine.inspectProduct(p).reason || 'Style exclusion (narrow/tapered jeans)';
    rejected.set(reason, (rejected.get(reason) || 0) + 1);
  }
  console.log('Engine exclusions:', JSON.stringify(Object.fromEntries(rejected)));
  const classified = actual.products.map(p => engine.classify(p)).filter(Boolean);
  console.log('Known engine colours:', classified.filter(p => p.color_family !== 'unknown').length, '/', classified.length);

})().catch(err=>{console.error(err.message);process.exitCode=1;});
