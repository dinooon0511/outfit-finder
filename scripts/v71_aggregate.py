import collections,csv,json
from pathlib import Path
def main():
    root=Path("all-shards");rows=[json.loads(l) for p in root.rglob("predictions.jsonl") for l in p.read_text().splitlines() if l];manifest=json.loads(Path("prepared/manifest.json").read_text())
    if len(rows)!=500 or {r["id"] for r in rows}!={r["id"] for r in manifest}:raise ValueError("missing or duplicate cohort rows")
    done=[];seen=set();duplicate=0
    for r in rows:
        if r["status"]!="processed":continue
        if r["sha256"] in seen:duplicate+=1;continue
        seen.add(r["sha256"]);done.append(r)
    report={"scope":"unseen-card paired benchmark; no independent labels yet; no verified accuracy","planned":500,"processed_before_cross_shard_dedup":sum(r["status"]=="processed" for r in rows),"unique_processed":len(done),"cross_shard_duplicates":duplicate,"statuses":dict(collections.Counter(r["status"] for r in rows)),"errors_by_store":dict(collections.Counter(r["store"] for r in rows if r["status"]=="error")),"categories":{},"paid_api_calls":0,"production_write":False,"independent_labels":0,"release_allowed":False}
    for c in ("bottom","layer","top","outer","all"):
        rr=[r for r in done if c=="all" or r["category"]==c]
        report["categories"][c]={"n":len(rr),"v6":dict(collections.Counter(r["hybrid"]["width"] for r in rr)),"v71":dict(collections.Counter(r["v71"]["width"] for r in rr)),"agreement":sum(r["hybrid"]["width"]==r["v71"]["width"] for r in rr),"heavy":sum(bool(r.get("heavy_attempted")) for r in rr),"v71_leg":dict(collections.Counter(r["v71"]["leg"]["shape"] for r in rr))}
    out=Path("comparison");out.mkdir(exist_ok=True)
    (out/"summary.json").write_text(json.dumps(report,indent=2));(out/"predictions.jsonl").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in rows))
    print("V71_COMPARISON",json.dumps(report),flush=True)
    # Completion of benchmark is distinct from coverage and quality gates.
    if len(done)<450:raise SystemExit("coverage below 90%; results retained")
if __name__=="__main__":main()
