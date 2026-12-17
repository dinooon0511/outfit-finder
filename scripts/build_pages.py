#!/usr/bin/env python3
"""Stage only browser-facing assets for Cloudflare Pages."""
from pathlib import Path
import shutil
import json

root = Path(__file__).resolve().parents[1]
dist = root / "dist"
if dist.exists():
    shutil.rmtree(dist)
dist.mkdir()
required = ["index.html", "engine.js", "capsule-engine.js", "capsule-worker.js", "auto-brands.js", "worker-config.js", "account-sync.js", "auth.js", "catalog-counts.json"]
for name in required:
    src = root / name
    if not src.is_file():
        raise FileNotFoundError(name)
    shutil.copy2(src, dist / name)
for folder in ("catalogs", "catalog-images", "catalog-visual", "catalog-articles", "catalog-photo-preferences"):
    source = root / folder
    if source.is_dir():
        (dist / folder).mkdir()
        for file in sorted(source.glob("*.json")):
            if file.is_file() and not file.is_symlink():
                shutil.copy2(file, dist / folder / file.name)
for name in ("demo.json", "favicon.ico", "robots.txt"):
    if (root / name).is_file():
        shutil.copy2(root / name, dist / name)
files = [p for p in dist.rglob("*") if p.is_file()]
if len(files) > 20000:
    raise RuntimeError("Cloudflare Pages file-count limit exceeded")
for file in files:
    if file.stat().st_size > 25 * 1024 * 1024:
        raise RuntimeError(f"Cloudflare Pages size limit exceeded: {file.name}")
print(f"Staged {len(files)} public files in dist/")
