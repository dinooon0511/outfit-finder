#!/usr/bin/env python3
"""Import approved Admitad YML feeds into private P:CLO catalog snapshots.
No external dependency; no feed credentials or product data committed to git.
"""
import argparse
import collections
import datetime as dt
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.parse as up
import urllib.request as ur
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
UTC = dt.timezone.utc
MAX_BYTES = 80 * 1024 * 1024
# Only onboard a profile once its export and merchant host have been verified.
PROFILES = {
    'sela': {'host': 'www.sela.ru', 'tracking': {'kpwfp.com'},
             'male_roots': {'мужчины'}, 'path_prefix': '/eshop/men/'},
}


def require_https(value, hosts=None):
    try:
        u = up.urlsplit(value)
        if u.scheme != 'https' or not u.hostname or u.username or u.password or u.port not in (None, 443):
            return None
        if hosts is not None and u.hostname not in hosts:
            return None
        return u
    except (ValueError, TypeError):
        return None


class NoRedirect(ur.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def fetch_feed(url):
    # The configured URL is private; never include it in logs or exceptions.
    parsed = require_https(url, {'export.admitad.com'})
    if not parsed or not re.fullmatch(r'/ru/webmaster/websites/\d+/products/export_adv_products/', parsed.path):
        raise ValueError('Expected an HTTPS Admitad export URL')
    try:
        with ur.build_opener(NoRedirect).open(url, timeout=60) as response:
            if response.status != 200:
                raise ValueError('Unexpected export status')
            raw = response.read(MAX_BYTES + 1)
    except Exception:
        raise ValueError('Feed download failed; previous snapshot remains intact') from None
    if len(raw) > MAX_BYTES:
        raise ValueError('Feed too large')
    return raw


def parse_date(value):
    # Export header has no offset. Treat it as UTC for conservative testing;
    # the actual timezone should be confirmed before activating automatic publishing.
    for fmt in ('%d %b %Y %H:%M:%S', '%Y-%m-%d %H:%M'):
        try:
            return dt.datetime.strptime(value, fmt).replace(tzinfo=UTC)
        except (ValueError, TypeError):
            pass
    raise ValueError('Missing or unsupported feed timestamp')


def hierarchy(cats, cid):
    values, visited = [], set()
    while cid in cats:
        if cid in visited:
            return []
        visited.add(cid)
        name, cid = cats[cid]
        values.append(name)
    return values[::-1] if not cid else []


def positive(value):
    try:
        n = float(value)
        return n if 0 < n < 1_000_000_000 else None
    except (TypeError, ValueError):
        return None


def url_pair(value, profile):
    tracked = require_https(value, profile['tracking'])
    if not tracked:
        return None
    query = up.parse_qs(tracked.query)
    if not query.get('erid', [''])[0] or not query.get('f_id', [''])[0] or len(query.get('ulp', [])) != 1:
        return None
    dest = require_https(query['ulp'][0], {profile['host']})
    if not dest or not dest.path.startswith(profile['path_prefix']):
        return None
    # Keep meaningful product params, remove only fragment. Never use redirect URL as identity.
    canonical = up.urlunsplit(('https', dest.netloc, dest.path, dest.query, ''))
    return canonical, value


def import_feed(raw, profile, now=None):
    now = now or dt.datetime.now(UTC)
    if len(raw) > MAX_BYTES or re.search(br'<!ENTITY\b', raw, re.I) or b'\x00' in raw:
        raise ValueError('Unexpected or unsafe XML')
    root = ET.fromstring(raw)
    if root.tag != 'yml_catalog' or root.find('shop/offers') is None:
        raise ValueError('Not an Admitad YML catalog')
    timestamp = parse_date(root.get('date'))
    age = (now - timestamp).total_seconds()
    if age < -4 * 3600 or age > 72 * 3600:
        raise ValueError('Feed timestamp is stale or unexpected; do not replace catalog')
    cats = {c.get('id'): ((c.text or '').strip(), c.get('parentId')) for c in root.findall('shop/categories/category')}
    offers = root.findall('shop/offers/offer')
    if not offers:
        raise ValueError('Empty feed; do not replace catalog')
    rejected = collections.Counter()
    products = {}
    for o in offers:
        route = hierarchy(cats, o.findtext('categoryId'))
        params = collections.defaultdict(list)
        for p in o.findall('param'):
            if p.text:
                params[(p.get('name') or '').strip().casefold()].append(p.text.strip())
        gender = (params.get('gender') or params.get('пол') or [''])[0].casefold()
        male = bool(route and route[0].casefold() in profile['male_roots'])
        if not male or (gender and gender not in {'male', 'men', 'мужской'}):
            rejected['non_male'] += 1
            continue
        if o.get('available', '').lower() != 'true':
            rejected['unavailable'] += 1
            continue
        name = (o.findtext('name') or '').strip()
        price = positive(o.findtext('price'))
        currency = (o.findtext('currencyId') or '').upper()
        pair = url_pair((o.findtext('url') or '').strip(), profile)
        images = list(dict.fromkeys(x.text.strip() for x in o.findall('picture') if x.text and require_https(x.text.strip())))
        if not name or not price or currency not in {'RUB', 'RUR'} or not pair or not images:
            rejected['invalid'] += 1
            continue
        url, affiliate = pair
        sizes = params.get('size', []) + params.get('размер', [])
        color = (params.get('color') or params.get('цвет') or [None])[0]
        row = {'name': name, 'url': url, 'affiliateUrl': affiliate, 'price': price,
               'currency': 'RUB', 'available': True, 'image': images[0], 'imageAlternatives': images,
               'description': (o.findtext('description') or '').strip(), 'color': color,
               'productCategory': ' / '.join(route), 'audienceStatus': 'confirmed',
               'source': 'admitad-yml', 'sizes': sizes, 'offerIds': [o.get('id')],
               'sku': o.findtext('shop-sku') or o.findtext('vendorCode'), 'model': o.findtext('model')}
        old = positive(o.findtext('oldprice'))
        if old is not None and old > price:
            row['oldPrice'] = old
        if url in products:
            prev = products[url]
            # Keep the canonical offer and its own link/price. Conflicting variants
            # cannot safely be combined; only equal-price variants are merged.
            if prev['price'] != price:
                rejected['conflicting_variant_price'] += 1
                continue
            prev['sizes'] = list(dict.fromkeys(prev['sizes'] + sizes))
            prev['offerIds'].append(o.get('id'))
            rejected['duplicate_variant'] += 1
        else:
            products[url] = row
    if not products:
        raise ValueError('No valid male products; do not replace catalog')
    snapshot = {'schema': 1, 'host': profile['host'], 'generatedAt': timestamp.isoformat(),
                'importedAt': now.isoformat(), 'blocked': False, 'partial': True,
                'source': 'admitad-yml-private', 'publicationApproved': False,
                'products': list(products.values())}
    report = {'feedTimestamp': timestamp.isoformat(), 'offers': len(offers),
              'maleProducts': len(products), 'rejected': dict(rejected)}
    return snapshot, report


# Numeric suffixes are candidates for a store-specific colour dictionary, not
# colour evidence on their own. Keep the dictionary private and explicitly reviewed.
COLOR_FAMILIES = {'black', 'white', 'gray', 'brown', 'beige', 'navy', 'blue',
                  'olive', 'green', 'red', 'yellow', 'pink', 'purple', 'orange'}


def sela_color_code(row):
    model = row.get('model')
    if not isinstance(model, str) or not re.fullmatch(r'[A-Za-z0-9-]+', model):
        return None
    u = require_https(row.get('url'), {'www.sela.ru'})
    if not u or not u.path.startswith('/eshop/men/'):
        return None
    slug = u.path.rstrip('/').rsplit('/', 1)[-1]
    match = re.fullmatch(re.escape(model) + r'_(\d+)', slug, re.I)
    return match.group(1) if match else None


def enrich_colors(snapshot, mapping=None):
    if snapshot['host'] != 'www.sela.ru':
        raise ValueError('Colour profile is not verified for this merchant')
    mapping = mapping if mapping is not None else {'store': 'sela', 'codes': {}, 'products': {}}
    if not isinstance(mapping, dict) or mapping.get('store') != 'sela':
        raise ValueError('Colour map belongs to another merchant')
    codes, overrides = mapping.get('codes', {}), mapping.get('products', {})
    for entries, key_check, allowed in (
        (codes, lambda k: bool(re.fullmatch(r'\d+', k)), {'brand-confirmed'}),
        (overrides, lambda k: bool(require_https(k, {'www.sela.ru'})), {'brand-confirmed', 'product-reviewed'}),
    ):
        if not isinstance(entries, dict):
            raise ValueError('Invalid colour map')
        for key, entry in entries.items():
            if (not key_check(key) or not isinstance(entry, dict)
                    or entry.get('family') not in COLOR_FAMILIES
                    or entry.get('source') not in allowed):
                raise ValueError('Invalid or unverified colour mapping')
    groups = collections.defaultdict(list)
    counts = collections.Counter()
    for row in snapshot['products']:
        code = sela_color_code(row)
        if code:
            groups[code].append(row)
        # Rebuild from source every import. Native feed colour has precedence.
        if row.get('color'):
            counts['feed_color'] += 1
            continue
        entry = overrides.get(row['url']) or codes.get(code)
        if entry:
            row['color_family'] = entry['family']
            row['colorSource'] = 'admitad-' + entry['source']
            counts['mapped_color'] += 1
        else:
            counts['unknown_color'] += 1
    review = []
    for code, rows in sorted(groups.items(), key=lambda item: (-len(item[1]), item[0])):
        # Multiple different models per code, rather than one SKU repeated.
        samples = []
        seen = set()
        for row in rows:
            if row['model'] in seen:
                continue
            seen.add(row['model'])
            samples.append({k: row[k] for k in ('name', 'url', 'image', 'model')})
            if len(samples) == 4:
                break
        review.append({'code': code, 'products': len(rows), 'samples': samples,
                       'confirmedFamily': codes.get(code, {}).get('family')})
    return {'counts': dict(counts), 'groups': review}


def atomic_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    with tempfile.NamedTemporaryFile(mode='w', encoding='utf8', dir=path.parent, delete=False) as f:
        tmp = Path(f.name)
        try:
            json.dump(value, f, ensure_ascii=False, indent=2)
            f.write('\n')
            f.flush()
            os.fsync(f.fileno())
            os.replace(tmp, path)
        finally:
            tmp.unlink(missing_ok=True)


def private_dir(value):
    directory = Path(value).expanduser().resolve()
    if directory == ROOT or ROOT in directory.parents or directory in ROOT.parents:
        raise ValueError('Private output must be outside the repository')
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    if directory.stat().st_mode & 0o077:
        raise ValueError('Private directory must have permissions 0700')
    return directory


def build_preview(snapshot, directory, vision_report=None):
    # Local-only preview; never put the feed into the deployable dist/ directory.
    subprocess.run([sys.executable, str(ROOT / 'scripts/build_pages.py')], cwd=ROOT, check=True)
    dest = directory / 'preview'
    if dest.exists():
        shutil.rmtree(dest)
    shutil.copytree(ROOT / 'dist', dest)
    # Preview uses only direct product URLs. It cannot generate affiliate clicks.
    # Preserve the actual affiliate links exclusively in the private source snapshot.
    preview = {**snapshot, 'products': [{k: v for k, v in p.items() if k != 'affiliateUrl'} for p in snapshot['products']]}
    atomic_json(dest / 'catalogs' / (snapshot['host'] + '.json'), preview)
    if vision_report is not None:
        # The private enriched catalog already contains the chosen original
        # gallery photo. Prevent older public overlays from overriding it.
        host = snapshot['host']
        products = {p['url']: p for p in preview['products']}
        photos = {}
        for url, p in products.items():
            decision = vision_report.get('products', {}).get(url, {})
            preferred = decision.get('preferred')
            photos[url] = {'original': p.get('image'),
                           'preferred': preferred if preferred == p.get('image') else None,
                           'gallery': p.get('imageAlternatives', []),
                           'status': decision.get('photoState', 'original-retained')}
        atomic_json(dest / 'catalog-photo-preferences' / (host + '.json'),
                    {'schema': 1, 'host': host, 'photos': photos})
        atomic_json(dest / 'catalog-visual' / (host + '.json'),
                    {'schema': 1, 'host': host, 'profiles': {}})
    counts_path = dest / 'catalog-counts.json'
    counts = json.loads(counts_path.read_text(encoding='utf8'))
    counts['counts'][snapshot['host']] = len(snapshot['products'])
    atomic_json(counts_path, counts)
    (dest / 'worker-config.js').write_text("window.OUTFIT_API = '';\n", encoding='utf8')
    (dest / 'robots.txt').write_text('User-agent: *\nDisallow: /\n', encoding='utf8')
    return dest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--store', required=True, choices=PROFILES)
    parser.add_argument('--file', type=Path, help='Use previously downloaded XML instead of fetching')
    parser.add_argument('--output-dir', required=True, help='Private directory outside git')
    parser.add_argument('--color-map', type=Path, help='Private, reviewed colour dictionary JSON')
    parser.add_argument('--vision-model-dir', type=Path, help='Run private CPU photo analysis using two installed models')
    parser.add_argument('--vision-image-host', action='append', default=[], help='Explicitly approved additional image CDN')
    parser.add_argument('--vision-limit', type=int, default=0, help='Limit new photo analyses; 0 = full catalog')
    parser.add_argument('--vision-max-images', type=int, default=12)
    parser.add_argument('--preview', action='store_true', help='Build isolated local preview with direct links only')
    args = parser.parse_args()
    directory = private_dir(args.output_dir)
    if args.file:
        if args.file.stat().st_size > MAX_BYTES:
            raise ValueError('Feed too large')
        raw = args.file.read_bytes()
    else:
        url = os.environ.get('ADMITAD_' + args.store.upper() + '_FEED_URL')
        if not url:
            raise ValueError('Set the private feed URL environment variable (HTTPS)')
        raw = fetch_feed(url)
    snapshot, report = import_feed(raw, PROFILES[args.store])
    mapping = None
    if args.color_map:
        map_path = args.color_map.resolve()
        if ROOT in map_path.parents or map_path.stat().st_size > 1_000_000:
            raise ValueError('Colour map must be private and under 1 MB')
        mapping = json.loads(map_path.read_text(encoding='utf8'))
    colors = enrich_colors(snapshot, mapping)
    report['colors'] = colors['counts']
    report['colorCodeGroups'] = len(colors['groups'])
    atomic_json(directory / (args.store + '-color-review.json'), colors)
    atomic_json(directory / (args.store + '.json'), snapshot)
    atomic_json(directory / (args.store + '-report.json'), report)
    print(json.dumps(report, ensure_ascii=False))
    vision_report = None
    if args.vision_model_dir:
        # Only the optional enrichment step needs the CV dependencies. Keep
        # the source snapshot intact and keep the enriched copy outside git.
        from product_vision import LocalVision, run_snapshot
        detector = LocalVision(args.vision_model_dir)
        try:
            snapshot, vision_report = run_snapshot(snapshot, directory, detector,
                args.vision_image_host, args.vision_max_images, args.vision_limit)
            print(json.dumps({'vision': {k:v for k,v in vision_report.items() if k != 'products'}}, ensure_ascii=False))
        finally:
            detector.close()
    if args.preview:
        dest = build_preview(snapshot, directory, vision_report)
        print(f'Local preview: python3 -m http.server 8765 --bind 127.0.0.1 --directory {dest}')


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, ET.ParseError, subprocess.CalledProcessError) as e:
        # Do not log request URLs or XML data from parsing errors.
        sys.exit(f'Import failed: {e}' if isinstance(e, ValueError) else 'Import failed; inspect private input locally')
