const {chromium}=require('playwright');const fs=require('fs'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844}});let errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',async r=>{const url=r.request().url();if(!url.startsWith('http://127.0.0.1:8765/'))return r.abort();if(url.includes('multibrand-config.js'))return r.fulfill({contentType:'application/javascript',body:'window.PCLO_MULTIBRAND_CONFIG={"superstep.ru":{"publicationApproved":true,"name":"SuperStep","brands":{"Lacoste":30,"adidas":20,"Dickies":10}}}'});return r.continue()});
 await page.goto('http://127.0.0.1:8765/',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>typeof openBrandPicker==='function'&&window.PC);
 await page.locator('#brand-picker').click();
 await page.locator('[data-host="superstep.ru"]').click();
 await page.locator('.multibrand-options summary').click();
 await page.locator('.multibrand-row').filter({hasText:'Lacoste'}).locator('input').check();
 await page.locator('.multibrand-row').filter({hasText:'Dickies'}).locator('input').check();
 await page.locator('[data-host="befree.ru"]').click();await page.locator('[data-host="limestore.com"]').click();
 assert.equal(await page.locator('[data-host="www.sela.ru"]').isDisabled(),true);
 await page.locator('#brands-apply').click();
 assert.equal(await page.evaluate(()=>selectedBrandHosts.size),3);
 assert.deepEqual(await page.evaluate(()=>storeManufacturerFilters['superstep.ru']),['Dickies','Lacoste']);
 assert.equal(await page.evaluate(()=>shopManufacturerAllowed({url:'https://superstep.ru/product/a/',manufacturer:'adidas'})),false);
 await page.locator('#brand-picker').click();
 await page.locator('.multibrand-options summary').click();
 await page.locator('.multibrand-reset').click();await page.locator('#brands-close').click();
 assert.deepEqual(await page.evaluate(()=>storeManufacturerFilters['superstep.ru']),['Dickies','Lacoste']);
 // independent personal picker state and shared dialog apply
 await page.evaluate(()=>{window.testApplied=null;openBrandPicker({hosts:['superstep.ru'],allowed:{'superstep.ru':'SuperStep','befree.ru':'BEFREE'},manufacturers:{'superstep.ru':['adidas']},trigger:document.getElementById('brand-picker'),onApply:(h,m)=>window.testApplied={h,m}})});
 await page.locator('.multibrand-options summary').click();
 assert.equal(await page.locator('.multibrand-row').filter({hasText:'adidas'}).locator('input').isChecked(),true);
 await page.locator('.multibrand-reset').click();await page.locator('#brands-apply').click();
 assert.deepEqual(await page.evaluate(()=>testApplied),{h:['superstep.ru'],m:{}});
 assert.deepEqual(await page.evaluate(()=>storeManufacturerFilters['superstep.ru']),['Dickies','Lacoste']);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.deepEqual(errors,[]);
 console.log('PASS mobile store picker, two manufacturers, limit three stores, cancel, independent context, no overflow or JS errors');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
