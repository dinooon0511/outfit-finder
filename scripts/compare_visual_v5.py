"""Paired comparison; proxy agreement is not stylist accuracy."""
import argparse,collections,csv,json
from pathlib import Path
from visual_v5 import manifest,digest,BASE_PRED_HASH,score_review
def load(path):return [json.loads(l) for l in path.read_text().splitlines() if l.strip()]
def evaluate(old,new,labels):
    by={r["url"]:r for r in new}
    if len(by)!=len(new):raise ValueError("duplicate V5 rows")
    result={}
    for c in ("bottom","layer","top","outer","all"):
        rr=[r for r in old if c=="all" or r["category"]==c];paired=[];gold=[]
        for a in rr:
            b=by.get(a["url"],{})
            views=b.get("views",[])
            # Primary image bytes must match for paired model comparison.
            if a.get("status")!="processed" or b.get("status")!="processed" or not views or a.get("sha256")!=views[0].get("sha256"):continue
            old_pred=a.get("crop_prediction") or a.get("full_prediction")
            new_pred=b.get("decision",{}).get("width","unknown")
            p=a.get("text_fit_proxy")
            if p and old_pred:paired.append((old_pred["candidate"],new_pred,p))
            label=labels.get(b.get("id"),{}).get("width")
            if label in ("close","regular","roomy") and old_pred:gold.append((old_pred["candidate"],new_pred,label))
        def metrics(triples):
            answered=[x for x in triples if x[1]!="unknown"]
            return {"paired":len(triples),"v5_answered":len(answered),"v4_correct_on_all":sum(x[0]==x[2] for x in triples),"v5_correct_on_all":sum(x[1]==x[2] for x in triples),"v4_correct_on_answered":sum(x[0]==x[2] for x in answered),"v5_correct_on_answered":sum(x[1]==x[2] for x in answered)}
        result[c]={"text_proxy":metrics(paired),"independent_labels":metrics(gold)}
    return result
def main():
    p=argparse.ArgumentParser();p.add_argument("--baseline",default="baseline");p.add_argument("--runs",default="v5-shards");p.add_argument("--labels");p.add_argument("--out",default="v5-comparison.json");a=p.parse_args()
    base=Path(a.baseline);rows=manifest(base/"manifest.json")
    if digest((base/"predictions.jsonl").read_bytes())!=BASE_PRED_HASH:raise ValueError("baseline changed")
    old=load(base/"predictions.jsonl");new=[r for f in Path(a.runs).rglob("predictions.jsonl") for r in load(f)]
    if {r["url"] for r in rows}!={r["url"] for r in new} or len(new)!=500:raise ValueError("incomplete or different sample")
    labels={}
    if a.labels:
        with open(a.labels,encoding="utf-8-sig") as f:labels={r["id"]:r for r in csv.DictReader(f)}
    report={"scope":"proxy is not independent accuracy; V5 unknown counted as not correct on all","categories":evaluate(old,new,labels),"human_modernity_scores":sum(score_review(r) is not None for r in labels.values()),"paid_api_calls":0}
    Path(a.out).write_text(json.dumps(report,indent=2));print("V5_COMPARISON",json.dumps(report))
if __name__=="__main__":main()
