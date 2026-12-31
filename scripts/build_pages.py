#!/usr/bin/env python3
"""Build P:CLO Pages: whitelist only browser-facing assets; never publish server or database sources."""
from pathlib import Path
import shutil
from html.parser import HTMLParser
from urllib.parse import urlsplit

root = Path(__file__).resolve().parents[1]
dist = root / 'dist'
if dist.exists():
    shutil.rmtree(dist)
dist.mkdir()
required = ('index.html', 'marketing.html', 'engine.js', 'capsule-engine.js', 'capsule-worker.js',
            'auto-brands.js', 'catalog-worker.js', 'worker-config.js', 'account-sync.js', 'templates.js', 'personal.js',
            'personal-worker.js', 'visual-beta.js', 'visual-beta-catalog-worker.js', 'visual-beta-capsule-worker.js', 'visual-beta-data.js', 'engine-v9.js', 'visual-runtime-v9.js', 'visual-beta-records.json', 'security-config.js', 'personal.css', 'mobile.css', 'pclo.css', 'supabase.min.js',
            'supabase-LICENSE.txt', 'catalog-counts.json', 'image-engine.js', 'affiliate-links.js', 'multibrand-config.js', 'gdeslon-stores.js', 'multibrand.js', '_headers')
for name in required:
    source = root / name
    if not source.is_file() or source.is_symlink():
        raise FileNotFoundError(name)
    shutil.copy2(source, dist / name)
folders = {'catalogs': {'.json'}, 'visual-v9-mass': {'.json'}, 'catalog-images': {'.json'}, 'catalog-visual': {'.json'},
           'catalog-articles': {'.json'}, 'catalog-photo-preferences': {'.json'},
           'basics': {'.webp'}, 'brand': {'.svg', '.png', '.webp', '.woff', '.woff2', '.txt'}}
for folder, suffixes in folders.items():
    source = root / folder
    if not source.is_dir() or source.is_symlink():
        raise FileNotFoundError(folder)
    target = dist / folder
    target.mkdir()
    for file in sorted(source.iterdir()):
        if file.is_file() and not file.is_symlink() and file.suffix.lower() in suffixes:
            shutil.copy2(file, target / file.name)
for name in ('demo.json', 'favicon.ico'):
    source = root / name
    if source.is_file() and not source.is_symlink():
        shutil.copy2(source, dist / name)
# Release-scoped asset names prevent a cached engine from being mixed with new workers.
# Keep the original public files for old saved pages and direct imports.
import hashlib
import re
runtime_names = ('engine.js', 'capsule-engine.js', 'auto-brands.js', 'catalog-worker.js', 'capsule-worker.js',
                 'personal.js', 'personal-worker.js', 'visual-beta.js', 'visual-beta-catalog-worker.js', 'visual-beta-capsule-worker.js', 'visual-beta-data.js', 'engine-v9.js', 'visual-runtime-v9.js')
revision = hashlib.sha256(b''.join((root / name).read_bytes() for name in runtime_names)).hexdigest()[:12]
runtime_alias = {name: name[:-3] + '.' + revision + '.js' for name in runtime_names}
def version_runtime(source):
    for name, alias in runtime_alias.items():
        source = re.sub(r'\./' + re.escape(name) + r'(?:\?v=[a-zA-Z0-9._-]+)?(?=[\x22\x27])',
                        './' + alias, source)
    return source
for name, alias in runtime_alias.items():
    (dist / alias).write_text(version_runtime((root / name).read_text(encoding='utf-8')), encoding='utf-8')

# The deployed root is intended for affiliate verification. The existing Site source remains noindex.
index = dist / 'index.html'
html = version_runtime(index.read_text(encoding='utf-8'))
html = html.replace('<meta name="robots" content="noindex,nofollow">', '', 1)
index.write_text(html, encoding='utf-8')
# Keep the deployed CSP in sync with exact inline script bytes. No unsafe-inline
# or unsafe-eval for scripts. Styles are inline in the existing UI.
import base64
import os
import json
class InlineScripts(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.active = False
        self.chunks = []
        self.scripts = []
    def handle_starttag(self, tag, attrs):
        if tag == 'script' and not dict(attrs).get('src'):
            self.active = True
            self.chunks = []
    def handle_data(self, data):
        if self.active:
            self.chunks.append(data)
    def handle_endtag(self, tag):
        if tag == 'script' and self.active:
            self.scripts.append(''.join(self.chunks))
            self.active = False
hashes = set()
for page in ('index.html', 'marketing.html'):
    parser = InlineScripts()
    parser.feed((dist / page).read_text(encoding='utf-8'))
    for body in parser.scripts:
        hashes.add("'sha256-" + base64.b64encode(hashlib.sha256(body.encode('utf-8')).digest()).decode('ascii') + "'")
headers = dist / '_headers'
headers.write_text(headers.read_text(encoding='utf-8').replace('__PCLO_SCRIPT_HASHES__', ' '.join(sorted(hashes))), encoding='utf-8')
site_key = os.environ.get('PCLO_TURNSTILE_SITE_KEY', '').strip()
if site_key:
    if not re.fullmatch(r'[A-Za-z0-9_-]{10,100}', site_key):
        raise ValueError('Invalid public Turnstile site key')
    (dist / 'security-config.js').write_text('window.PCLO_TURNSTILE_SITE_KEY=' + json.dumps(site_key) + ';\n', encoding='utf-8')

(dist / 'robots.txt').write_text('User-agent: *\nAllow: /\nDisallow: /marketing\n', encoding='utf-8')
# Explicitly reject misleading Pages SPA fallbacks for legacy maintenance, missing assets and API routes.
(dist / '404.html').write_text('<!doctype html><html lang="ru"><meta charset="utf-8"><title>P:CLO — Страница не найдена</title><p>Страница не найдена. <a href="/">Вернуться в P:CLO</a></p></html>', encoding='utf-8')
class ScriptCheck(HTMLParser):
    def handle_starttag(self, tag, attrs):
        if tag != 'script':
            return
        src = dict(attrs).get('src')
        if not src:
            return
        url = urlsplit(src)
        if not url.scheme and not url.netloc and not (dist / url.path.lstrip('/')).is_file():
            raise FileNotFoundError(f'Missing browser script: {src}')
ScriptCheck().feed(html)
files = [p for p in dist.rglob('*') if p.is_file()]
if len(files) > 20000:
    raise RuntimeError('Cloudflare Pages file-count limit exceeded')
for file in files:
    if file.stat().st_size > 25 * 1024 * 1024:
        raise RuntimeError(f'Cloudflare Pages size limit exceeded: {file.name}')
print(f'Staged {len(files)} public files in dist/')
