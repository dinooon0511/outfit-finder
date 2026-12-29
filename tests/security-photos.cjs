const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const source=fs.readFileSync('personal.js','utf8');
const code=source.slice(source.indexOf("const photoBucket="),source.indexOf("function schedulePhotoMigration"));
const uploads=new Map();let writes=0,fail=false;
const fakeStorage={
 async upload(path,blob,options){assert.equal(options.upsert,false);writes++;if(fail)return{error:{statusCode:'403'}};if(uploads.has(path))return{error:{statusCode:'409'}};uploads.set(path,blob);return{error:null}},
 async download(path){return uploads.has(path)?{data:uploads.get(path),error:null}:{error:{message:'not found'}}}
};
const sandbox={crypto:webcrypto,Blob,atob,Uint8Array,URL,Map,Object,Array,Date,console,hex:b=>Buffer.from(b).toString('hex'),sb:{storage:{from:n=>{assert.equal(n,'pclo-photos');return fakeStorage}}}};
vm.createContext(sandbox);vm.runInContext(code+'\nthis.test={storagePayload,hasInlinePhotos};',sandbox);
(async()=>{
 const image='data:image/png;base64,'+Buffer.from([1,2,3,4]).toString('base64');
 const body={items:[{image}],settings:{profile:{photo:image}},looks:[{items:[{image:'https://shop.example/foo.png'}]}],history:[]};
 const old=JSON.stringify(body);
 const out=await sandbox.test.storagePayload(body,'account-a');
 assert.match(out.items[0].image,/^pclo-photo:[a-f0-9]{64}\.png$/);
 assert.equal(out.items[0].image,out.settings.profile.photo);
 assert.equal(writes,1);assert.equal(JSON.stringify(body),old);
 assert.equal(out.looks[0].items[0].image,body.looks[0].items[0].image);
 assert.equal(sandbox.test.hasInlinePhotos(out),false);
 assert.equal(sandbox.test.hasInlinePhotos(body),true);
 assert.equal((await sandbox.test.storagePayload(body,'account-a')).items[0].image,out.items[0].image);
 const before=writes;await sandbox.test.storagePayload(out,'account-a');assert.equal(writes,before);
 fail=true;await assert.rejects(sandbox.test.storagePayload(body,'account-b'),/photo_upload_failed/);
 assert.equal(JSON.stringify(body),old);
 console.log('Private photo migration, deduplication, retry, immutable references, failed upload: PASS');
})().catch(err=>{console.error(err);process.exitCode=1});
