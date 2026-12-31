"""Independent review packet: never expose predictions to reviewers."""
import argparse,base64,collections,csv,hashlib,html,io,json,random,time
from pathlib import Path
from PIL import Image,ImageOps,ImageDraw
from visual_pilot import fetch_image
from resume_visual_v6 import alternative_urls
FIELDS=("id","image_sha256","width","leg_shape","length","modernity","basic","versatility","notes","reviewer")
def read_rows(p):
    rows=[json.loads(l) for l in p.read_text().splitlines() if l.strip()]
    assert len(rows)==len({r["id"] for r in rows})==100
    assert all(r["status"]=="processed" for r in rows)
    return rows
def get_exact(r):
    # Never substitute a different image from the same product for the labeled vector.
    urls=[r["image"]]+alternative_urls(r,Path("catalog-photo-preferences"),Path("catalogs"))
    for url in dict.fromkeys(urls):
        try:
            im,sha=fetch_image(url)
            if sha==r["sha256"]:return im,"matched"
        except Exception as e:
            if type(e).__name__=="SSLError" or str(e) in ("HTTP 401","HTTP 403","HTTP 429"):break
        time.sleep(.5)
    return None,"unavailable_or_changed"
def make_review(rows,out):
    out.mkdir(parents=True,exist_ok=True)
    order=list(rows);random.Random(717).shuffle(order)
    cards=[];index=[];tiles=[]
    for i,r in enumerate(order):
        im,status=get_exact(r)
        record={"id":r["id"],"category":r["category"],"image_sha256":r["sha256"],"status":status}
        index.append(record)
        if im is None:
            cards.append(f'<article><p>{i+1:03d} · {r["category"]} · фото недоступно или изменено</p></article>')
            continue
        im.thumbnail((300,360));buf=io.BytesIO();im.save(buf,"JPEG",quality=80)
        src="data:image/jpeg;base64,"+base64.b64encode(buf.getvalue()).decode()
        ident=html.escape(r["id"],quote=True)
        choices=lambda field,values:'<label>'+field+'<select data-field="'+field+'"><option value="">Не размечено</option>'+''.join('<option>'+v+'</option>' for v in values)+'</select></label>'
        fields=choices("width",["close","regular","roomy","unknown"])+choices("leg_shape",["straight","tapered","flared","unknown","na"])+choices("length",["cropped","regular","elongated","unknown"])
        fields+=''.join(choices(f,["0","25","50","75","100","unknown"]) for f in ("modernity","basic","versatility"))
        cards.append(f'<article data-id="{ident}" data-hash="{r["sha256"]}"><img src="{src}"><p>{i+1:03d} · {r["category"]}</p>{fields}<label>notes<input data-field="notes"></label></article>')
        tiles.append((i+1,record,im.copy()))
        print("V7_REVIEW",i+1,"matched",len(tiles),flush=True);time.sleep(.4)
    for start in range(0,len(tiles),12):
        batch=tiles[start:start+12];sheet=Image.new("RGB",(1200,1260),"white");draw=ImageDraw.Draw(sheet)
        for j,(num,r,im) in enumerate(batch):
            x=(j%4)*300;y=(j//4)*420
            sheet.paste(im,(x+(300-im.width)//2,y+5))
            draw.text((x+10,y+375),f"{num:03d} {r['category']} {r['id'][:10]}",fill="black")
        sheet.save(out/f"sheet-{start//12+1:02d}.jpg",quality=87)
    (out/"review-index.json").write_text(json.dumps(index,indent=2))
    with (out/"labels-template.csv").open("w",encoding="utf-8-sig",newline="") as f:
        w=csv.DictWriter(f,fieldnames=FIELDS);w.writeheader()
        for r in index:
            if r["status"]=="matched":w.writerow({"id":r["id"],"image_sha256":r["image_sha256"]})
    js="""const key='pclo-v7-'+location.pathname;
const saved=JSON.parse(localStorage.getItem(key)||'{}');
const cards=[...document.querySelectorAll('article[data-id]')];
const fields=['width','leg_shape','length','modernity','basic','versatility','notes'];
for(const c of cards)for(const e of c.querySelectorAll('[data-field]')){e.value=saved[c.dataset.id]?.[e.dataset.field]||'';e.onchange=()=>{(saved[c.dataset.id]??={})[e.dataset.field]=e.value;localStorage.setItem(key,JSON.stringify(saved));progress()}}
function progress(){document.querySelector('#progress').textContent=cards.filter(c=>c.querySelector('[data-field=width]').value).length+' / '+cards.length}
progress();
document.querySelector('#export').onclick=()=>{const reviewer=document.querySelector('#reviewer').value.trim();if(!reviewer){alert('Укажите псевдоним проверяющего');return}
const q=x=>'"'+String(x??'').replaceAll('"','""')+'"';const lines=[['id','image_sha256',...fields,'reviewer'].map(q).join(',')];
for(const c of cards){const v=fields.map(f=>c.querySelector('[data-field='+f+']').value);if(!v[0])continue;lines.push([c.dataset.id,c.dataset.hash,...v,reviewer].map(q).join(','))}
const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\\ufeff'+lines.join('\\r\\n')],{type:'text/csv;charset=utf-8'}));a.download='v7-labels.csv';a.click();URL.revokeObjectURL(a.href)};"""
    (out/"review.html").write_text('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>P:CLO V7</title><style>body{font:16px system-ui;margin:16px;background:#f3f3f3}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px}article{background:white;padding:14px;border:1px solid #ccc}img{width:100%;height:340px;object-fit:contain}label{display:flex;justify-content:space-between;margin:9px 0;gap:8px}select,input,button{font:inherit;max-width:60%}header{position:sticky;top:0;background:white;padding:10px;z-index:1}</style><h1>P:CLO V7 · независимая разметка</h1><p>Оцени только целевое изделие. Close — прилегающий крой, regular — стандартный объём, roomy — дополнительный объём. Straight — форма штанин, не ширина. Unknown — признак нельзя определить. Modernity: актуальность дизайна независимо от базовости; basic: нейтральность; versatility: совместимость. 0 — низко, 50 — средне, 100 — высоко. Не оценивай человека, позу, бренд или цену. При отсутствии снимка не размечай товар.</p><header><input id="reviewer" placeholder="Псевдоним проверяющего"><button id="export">Экспорт CSV</button> <span id="progress"></span></header><main>'+''.join(cards)+'</main><script>'+js+'</script>',encoding="utf-8")
    result={"planned":len(rows),"exact_images":len(tiles),"missing":len(rows)-len(tiles),"labels_created":0,"scope":"blind review packet; no model predictions shown; thumbnails for authorized internal research only"}
    (out/"summary.json").write_text(json.dumps(result));print("V7_REVIEW_SUMMARY",json.dumps(result),flush=True)
def main():
    p=argparse.ArgumentParser();p.add_argument("--source",default="v6/composite-predictions.jsonl");p.add_argument("--out",default="v7-review");a=p.parse_args()
    make_review(read_rows(Path(a.source)),Path(a.out))
if __name__=="__main__":main()
