"""Build offline blind review: image cards, local JSON vote export, no external scripts."""
import json,shutil,hashlib
from pathlib import Path
import html
out=Path('v9-output');dest=out/'review';dest.mkdir(exist_ok=True);photos=dest/'photos';photos.mkdir(exist_ok=True)
pairs=json.loads((out/'pairs.json').read_text());source=Path('v9-input/photos')
keys={k['id']:k for k in json.loads((out/'blind-key.json').read_text())}
seen=set();chosen=[]
for x in pairs:
 k=keys[x['id']]
 if k['identical'] or k['signature'] in seen:continue
 seen.add(k['signature']);chosen.append(x)
pairs=chosen
# Download only missing footwear pictures from the existing approved catalog URLs.
# One bounded request; no retry on blocked access. No inference and no credentials.
from urllib.parse import urlsplit
from visual_pilot import fetch_image
blocked=set();attempted=set();errors=[]
for x in pairs:
 for s in ['A','B']:
  for p in x[s]['items']:
   file=source/(p['id']+'.jpg')
   if file.exists() or p['category']!='shoe' or p['id'] in attempted:continue
   attempted.add(p['id'])
   url=p.get('image','');host=urlsplit(url).hostname
   if host in blocked or not url.startswith('https://'):continue
   try:
    im,_=fetch_image(url);im.thumbnail((320,400));im.save(file,quality=85)
   except Exception as e:
    err=str(e);errors.append({'id':p['id'],'type':type(e).__name__,'status':err[:80]})
    if type(e).__name__=='SSLError' or err in ('HTTP 401','HTTP 403','HTTP 429'):blocked.add(host)
print('V9_FOOTWEAR_PHOTOS',json.dumps({'attempted':len(attempted),'errors':errors,'stopped_hosts':sorted(blocked)}),flush=True)
# Only authorized existing photo artifacts. Missing footwear explicitly flagged.
for x in pairs:
 for side in ['A','B']:
  for p in x[side]['items']:
   file=source/(p['id']+'.jpg');p['photo']=f"photos/{p['id']}.jpg" if file.exists() else None
   if file.exists() and not (photos/file.name).exists():shutil.copyfile(file,photos/file.name)
# Do not expose algorithm identities or labels in review package.
data=[{'id':x['id'],'kind':x['kind'],'caseId':x['caseId'],'A':{'items':[{'category':p['category'],'photo':p['photo']} for p in x['A']['items']]},'B':{'items':[{'category':p['category'],'photo':p['photo']} for p in x['B']['items']]}} for x in pairs]
data_json=json.dumps(data,ensure_ascii=False).replace('<','\\u003c')
page="""<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>P:CLO — оценка образов</title><style>body{font:16px system-ui;background:#f4f4f2;color:#151515;margin:0;padding:16px;max-width:980px;margin:auto}h1{font-size:24px}main{display:grid;grid-template-columns:1fr 1fr;gap:12px}.card{background:white;border:1px solid #ddd;padding:8px;border-radius:8px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(75px,1fr));gap:5px}.grid img,.missing{width:100%;height:130px;object-fit:contain;background:#f7f7f7}.missing{display:grid;place-items:center;font-size:12px;text-align:center}button,input{font:inherit;padding:12px;border:1px solid #aaa;border-radius:6px;background:white}button{margin:4px}button.primary{background:#151515;color:white}small{color:#555}.nav{position:sticky;bottom:0;background:#f4f4f2;padding:8px 0}@media(max-width:500px){body{padding:10px}.grid img,.missing{height:105px}main{gap:7px}.card{padding:4px}}</style><h1>P:CLO — слепое сравнение</h1><p>Оценивайте цельность, пропорции, совместимость и разнообразие. Если фотографии не позволяют оценить комплект, выбирайте «Недостаточно данных». Не угадывайте алгоритм. Файлы голосов остаются на вашем устройстве.</p><label>Код участника <input id="reviewer" maxlength="40" placeholder="Например T01"></label><p id="status"></p><main id="cards"></main><div class="nav"><button data-v="A">Лучше A</button><button data-v="B">Лучше B</button><button data-v="tie">Равноценны</button><button data-v="missing">Недостаточно данных</button><br><button id="prev">Назад</button><button id="next">Далее</button><button class="primary" id="save">Экспорт голосов</button></div><script>
const pairs=DATA;let i=0,votes={};const by=id=>document.getElementById(id);function render(){const p=pairs[i];if(!p){by('status').textContent='Нет пар';return}by('status').textContent=(i+1)+' / '+pairs.length+' · '+(p.kind==='outfit'?'Образ':'Капсула')+' · отвечено '+Object.keys(votes).length+(votes[p.id]?' · ответ: '+votes[p.id]:'');by('cards').replaceChildren();for(const s of ['A','B']){const card=document.createElement('section');card.className='card';const h=document.createElement('h2');h.textContent=s;card.append(h);const g=document.createElement('div');g.className='grid';for(const item of p[s].items){const wrap=document.createElement('div');if(item.photo){const im=document.createElement('img');im.src=item.photo;im.alt=item.category;wrap.append(im)}else{const missing=document.createElement('div');missing.className='missing';missing.textContent='Фото отсутствует';wrap.append(missing)}const caption=document.createElement('small');caption.textContent=({top:'Верх',bottom:'Низ',layer:'Слой',outer:'Куртка / пальто',shoe:'Обувь'})[item.category]||item.category;wrap.append(caption);g.append(wrap)}card.append(g);by('cards').append(card)}}
document.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{if(!pairs[i])return;votes[pairs[i].id]=b.dataset.v;i=Math.min(i+1,pairs.length-1);render()});by('prev').onclick=()=>{i=Math.max(0,i-1);render()};by('next').onclick=()=>{i=Math.min(pairs.length-1,i+1);render()};by('save').onclick=()=>{const reviewer=by('reviewer').value.trim();if(!reviewer){alert('Введите код участника');return}const data={schema:1,reviewer,votes:Object.entries(votes).map(([id,choice])=>({id,choice}))};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='pclo-review-'+reviewer.replace(/[^a-zA-Z0-9_-]/g,'_')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)};render();
</script></html>""".replace('DATA',data_json,1)
(dest/'index.html').write_text(page)
print('V9_REVIEW',json.dumps({'pairs':len(data),'photos':len(list(photos.glob('*.jpg'))),'completePhotoPairs':sum(all(p['photo'] for s in ['A','B'] for p in x[s]['items']) for x in data)}))
