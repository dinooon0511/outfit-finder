const fs=require('fs'),path=require('path'),cp=require('child_process');
const [privateDir,out]=process.argv.slice(2);if(!out)throw Error('Usage: refresh_superstep.cjs PRIVATE_DIR RELEASE_DIR');
const root=path.resolve(__dirname,'..'),manifest=path.join(root,'catalogs/superstep.ru.json'),previous=fs.existsSync(manifest)?JSON.parse(fs.readFileSync(manifest)):null;
const configPath=path.join(root,'multibrand-config.js'),config=fs.readFileSync(configPath,'utf8');
if(previous&&(!config.includes('"superstep.ru"')||!config.includes('"publicationApproved":true')))throw Error('SuperStep disabled by operator; no automatic reactivation');
const photos={};if(previous?.parts)for(const part of previous.parts){const data=JSON.parse(fs.readFileSync(path.join(root,'catalogs',part)));for(const p of data.products)if(p.photoSelection==='reviewed-original')photos[p.url]=p.image}
const photoFile=path.join(privateDir,'previous-photo-overrides.json');fs.writeFileSync(photoFile,JSON.stringify(photos));
cp.execFileSync(process.execPath,[path.join(__dirname,'prepare_superstep_test.cjs'),path.join(privateDir,'superstep.ru.json'),path.join(privateDir,'superstep-affiliate.private.json'),out,photoFile],{stdio:'inherit'});
const next=JSON.parse(fs.readFileSync(path.join(out,'catalogs/superstep.ru.json')));
if(previous&&(next.count<previous.count*0.7||Date.parse(next.generatedAt)<Date.parse(previous.generatedAt)))throw Error('Unexpected partial or older feed; previous catalog kept');
