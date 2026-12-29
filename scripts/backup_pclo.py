#!/usr/bin/env python3
"""Run on a trusted host, not public CI. Requires pg_dump, age and a private output directory."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import time
from urllib.parse import quote
from urllib.request import Request, urlopen

os.umask(0o077)
required = ("PCLO_DATABASE_URL","PCLO_SUPABASE_URL","PCLO_SUPABASE_SERVICE_KEY","PCLO_BACKUP_AGE_RECIPIENT","PCLO_BACKUP_DIR")
if not all(os.environ.get(k) for k in required):
    raise SystemExit("Set the five documented backup environment variables; never commit secrets.")
base=os.environ["PCLO_SUPABASE_URL"].rstrip("/")
if not re.fullmatch(r"https://[a-z0-9]+\.supabase\.co",base):
    raise SystemExit("Invalid Supabase endpoint")
key=os.environ["PCLO_SUPABASE_SERVICE_KEY"]
out=Path(os.environ["PCLO_BACKUP_DIR"]).expanduser().resolve()
out.mkdir(parents=True,exist_ok=True,mode=0o700)
if out.stat().st_mode & 0o077:
    raise SystemExit("Backup directory must be private (chmod 700).")
if not shutil.which("pg_dump") or not shutil.which("age"):
    raise SystemExit("Install compatible pg_dump and age.")
def api(path,body=None):
    req=Request(base+path,data=None if body is None else json.dumps(body).encode(),
        headers={"Authorization":"Bearer "+key,"apikey":key,"Content-Type":"application/json"})
    return urlopen(req,timeout=60)
def list_files(prefix=""):
    offset=0
    while True:
        with api("/storage/v1/object/list/pclo-photos",{"prefix":prefix,"limit":100,"offset":offset,"sortBy":{"column":"name","order":"asc"}}) as res:
            rows=json.load(res)
        for row in rows:
            name=row["name"]
            if row.get("id") is None:
                if prefix or not re.fullmatch(r"[a-f0-9-]{36}",name):
                    raise RuntimeError("Unexpected folder")
                yield from list_files(name+"/")
            else:
                full=prefix+name
                if not re.fullmatch(r"[a-f0-9-]{36}/[a-f0-9]{64}\.(?:webp|jpeg|png)",full):
                    raise RuntimeError("Unexpected storage object path")
                yield full
        if len(rows)<100: break
        offset+=len(rows)
stamp=time.strftime("%Y%m%dT%H%M%SZ",time.gmtime())
target=out/("pclo-"+stamp+".tar.age")
partial=target.with_suffix(".partial")
try:
    with tempfile.TemporaryDirectory(prefix="pclo-backup-") as tmp:
        root=Path(tmp)
        # Exports application schema and auth records. Storage objects are separate.
        env=dict(os.environ,PGDATABASE=os.environ["PCLO_DATABASE_URL"],PGSSLMODE="require")
        subprocess.run(["pg_dump","--format=custom","--no-owner","--no-privileges",
            "--schema=public","--schema=pclo_private","--schema=auth",
            "--file="+str(root/"database.dump")],env=env,check=True)
        manifest=[]
        for path in list_files():
            dest=root/"photos"/path
            dest.parent.mkdir(parents=True,exist_ok=True)
            with api("/storage/v1/object/authenticated/pclo-photos/"+quote(path,safe="/")) as res,dest.open("wb") as file:
                shutil.copyfileobj(res,file)
            digest=hashlib.sha256(dest.read_bytes()).hexdigest()
            manifest.append({"path":path,"bytes":dest.stat().st_size,"sha256":digest,"name_hash_matches":digest==dest.stem})
        (root/"manifest.json").write_text(json.dumps({"created_utc":stamp,"photos":manifest},indent=2))
        # Pipe the archive directly into public-key encryption, no unencrypted tar output.
        with partial.open("xb") as encrypted:
            tar=subprocess.Popen(["tar","-C",str(root),"-cf","-","."],stdout=subprocess.PIPE)
            try:
                age=subprocess.run(["age","-r",os.environ["PCLO_BACKUP_AGE_RECIPIENT"]],stdin=tar.stdout,stdout=encrypted,check=True)
            finally:
                tar.stdout.close()
            if tar.wait()!=0:
                raise RuntimeError("Archive creation failed")
        os.replace(partial,target)
except Exception:
    partial.unlink(missing_ok=True)
    raise
print("Encrypted backup created:",target.name,"— test restoration in an isolated project before relying on it.")
if any(not f["name_hash_matches"] for f in manifest):
    print("Warning: one or more object-name hashes differ from content; see encrypted manifest.")
