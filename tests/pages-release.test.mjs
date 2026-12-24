import assert from 'node:assert/strict';
import {readFileSync, existsSync, readdirSync} from 'node:fs';
import worker from '../worker/index.mjs';
const html=readFileSync('dist/index.html','utf8');
assert.match(html,/<title>P:CLO<\/title>/);
assert.doesNotMatch(html,/<meta name="robots" content="noindex,nofollow">/);
for (const name of ['personal.js','supabase.min.js','templates.js','pclo.css','personal-worker.js','marketing.html','_headers','404.html','robots.txt']) assert(existsSync('dist/'+name),name);
assert.equal(readdirSync('dist/basics').filter(x=>x.endsWith('.webp')).length,148);
for (const name of ['worker','server','db','supabase','drizzle','.git','.github','maintenance.html','wrangler.toml']) assert(!existsSync('dist/'+name),name);
for (const origin of ['https://pclo.pages.dev','https://pclo-wardrobe-preview-9pu.luxeecho16.chatgpt.site','https://outfit-finder-9pu.pages.dev','https://dinooon0511.github.io']) {
 const preflight=await worker.fetch(new Request('https://api.example/marketing/collections',{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':'GET'}}),{},{});
 assert.equal(preflight.status,204);assert.equal(preflight.headers.get('Access-Control-Allow-Origin'),origin);
 const res=await worker.fetch(new Request('https://api.example/marketing/collections',{headers:{Origin:origin}}),{},{});
 assert.equal(res.status,503);assert.equal(res.headers.get('Access-Control-Allow-Origin'),origin);
}
const bad=await worker.fetch(new Request('https://api.example/marketing/collections',{headers:{Origin:'https://untrusted.example'}}),{},{});
assert.equal(bad.status,403);assert.notEqual(bad.headers.get('Access-Control-Allow-Origin'),'https://untrusted.example');
console.log('Pages whitelist, assets and exact API origin allowlist: passed');
