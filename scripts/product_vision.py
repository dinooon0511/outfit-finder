#!/usr/bin/env python3
"""Private, CPU-only product photo and colour enrichment for P:CLO.

No generative AI, no image uploads, no rehosting. Only use the store's own
gallery. A missed person detection is not proof of a person-free image.
"""
import argparse
import collections
import copy
import hashlib
import io
import json
import os
import pathlib
import re
import subprocess
import tempfile
import time
import urllib.parse
import urllib.error
import urllib.request
import urllib.robotparser

import numpy as np
from PIL import Image, ImageOps, ImageFilter
from scipy import ndimage

ROOT = pathlib.Path(__file__).resolve().parents[1]
VERSION = 'pclo-vision-1'
UA = 'PCLO/0.1 (catalog image analysis)'
MAX_BYTES = 8 * 1024 * 1024
MAX_PIXELS = 25_000_000
Image.MAX_IMAGE_PIXELS = MAX_PIXELS
FAMILIES = ('black', 'white', 'gray', 'brown', 'beige', 'navy', 'blue', 'olive',
            'green', 'red', 'yellow', 'pink', 'purple', 'orange')
# The existing engine understands exactly these families. Hex is extra visual evidence.
GENERIC = re.compile(r'(?:^|[/_.-])(?:og[-_]?image|placeholder|logo|favicon|sprite|size[-_]?chart)(?:$|[/_.-])', re.I)


def json_write(path, data):
    path = pathlib.Path(path)
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode='w', encoding='utf8', dir=path.parent, delete=False) as f:
        temp = pathlib.Path(f.name)
        try:
            json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
            f.write('\n')
            f.flush()
            os.fsync(f.fileno())
            os.replace(temp, path)
        finally:
            temp.unlink(missing_ok=True)


def private_path(path):
    path = pathlib.Path(path).expanduser().resolve()
    if path == ROOT or ROOT in path.parents or path in ROOT.parents:
        raise ValueError('Vision output must be outside the repository')
    path.mkdir(mode=0o700, parents=True, exist_ok=True)
    if path.stat().st_mode & 0o077:
        raise ValueError('Vision output directory must be private (0700)')
    return path


def valid_host(host):
    return isinstance(host, str) and bool(re.fullmatch(r'(?=.{1,253}$)(?:[a-z0-9][a-z0-9-]*\.)+[a-z][a-z0-9-]*', host)) and not host.endswith(('.localhost', '.local', '.internal'))


def url_key(value, hosts=None):
    if not isinstance(value, str) or len(value) > 4000:
        return None
    try:
        u = urllib.parse.urlsplit(value)
        if (u.scheme != 'https' or not valid_host(u.hostname) or u.username or
                u.password or u.port is not None or (hosts is not None and u.hostname not in hosts)):
            return None
        return u.hostname, urllib.parse.unquote(u.path)
    except ValueError:
        return None


def gallery(row, hosts):
    alternatives = row.get('imageAlternatives')
    values = [row.get('image')] + (alternatives if isinstance(alternatives, list) else [])
    result = []
    seen = set()
    for u in values:
        key = url_key(u, hosts)
        if key and key not in seen and not GENERIC.search(key[1]):
            seen.add(key)
            result.append(u)
    return result


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class ImageReader:
    """Explicit image host allowlist; respect robots and never follow redirects."""
    def __init__(self, hosts):
        self.hosts = set(hosts)
        self.opener = urllib.request.build_opener(NoRedirect())
        self.robots = {}

    def permitted(self, url):
        host = url_key(url, self.hosts)
        if host is None:
            return False
        host = host[0]
        if host not in self.robots:
            try:
                request = urllib.request.Request('https://' + host + '/robots.txt', headers={'User-Agent': UA})
                with self.opener.open(request, timeout=8) as response:
                    raw = response.read(200001)
                if len(raw) > 200000:
                    self.robots[host] = False
                else:
                    parser = urllib.robotparser.RobotFileParser()
                    parser.parse(raw.decode('utf8', errors='replace').splitlines())
                    self.robots[host] = parser
            except urllib.error.HTTPError as error:
                self.robots[host] = error.code == 404
            except (OSError, ValueError):
                self.robots[host] = False
        rules = self.robots[host]
        return rules if isinstance(rules, bool) else rules.can_fetch(UA, url)

    def __call__(self, url):
        if not self.permitted(url):
            return None
        try:
            with self.opener.open(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=12) as response:
                if not response.headers.get('Content-Type', '').lower().startswith('image/'):
                    return None
                raw = response.read(MAX_BYTES + 1)
            return raw if 0 < len(raw) <= MAX_BYTES else None
        except (OSError, ValueError):
            return None


def open_image(raw):
    if not isinstance(raw, bytes) or len(raw) > MAX_BYTES:
        return None
    try:
        with Image.open(io.BytesIO(raw)) as im:
            if min(im.size) < 120 or im.width * im.height > MAX_PIXELS:
                return None
            if getattr(im, 'is_animated', False):
                return None
            image = ImageOps.exif_transpose(im).convert('RGBA')
        image.thumbnail((768, 768))
        return image
    except (OSError, ValueError, Image.DecompressionBombError):
        return None


def rgb_on_white(image):
    bg = Image.new('RGBA', image.size, (255, 255, 255, 255))
    return Image.alpha_composite(bg, image).convert('RGB')


def srgb_to_lab(rgb):
    rgb = np.asarray(rgb, dtype=np.float64) / 255.
    linear = np.where(rgb <= .04045, rgb / 12.92, ((rgb + .055) / 1.055) ** 2.4)
    xyz = linear @ np.array([[.4124564, .2126729, .0193339],
                              [.3575761, .7151522, .1191920],
                              [.1804375, .0721750, .9503041]])
    xyz /= np.array([.95047, 1., 1.08883])
    f = np.where(xyz > .008856, np.cbrt(xyz), 7.787 * xyz + 16/116)
    return np.stack((116*f[..., 1]-16, 500*(f[..., 0]-f[..., 1]), 200*(f[..., 1]-f[..., 2])), axis=-1)


def family_labels(rgb):
    """Absolute colour bins with an explicit distinction between dark blue and black."""
    lab = srgb_to_lab(rgb)
    l, a, b = np.moveaxis(lab, -1, 0)
    chroma = np.hypot(a, b)
    hue = (np.degrees(np.arctan2(b, a)) + 360) % 360
    result = np.full(l.shape, 'gray', dtype='<U6')
    # Neutral range, including nearly black and pale cream.
    neutral = chroma < 9
    result[neutral & (l < 27)] = 'black'
    result[neutral & (l > 88)] = 'white'
    color = ~neutral
    result[color & (hue >= 250) & (hue < 300)] = 'blue'
    result[color & (hue >= 250) & (hue < 300) & (l < 46)] = 'navy'
    result[color & (hue >= 300) & (hue < 345)] = 'purple'
    result[color & ((hue >= 345) | (hue < 48))] = 'red'
    result[color & ((hue >= 345) | (hue < 48)) & (l > 63)] = 'pink'
    result[color & (hue >= 48) & (hue < 80)] = 'orange'
    result[color & (hue >= 80) & (hue < 107)] = 'yellow'
    result[color & (hue >= 107) & (hue < 145)] = 'olive'
    result[color & (hue >= 145) & (hue < 250)] = 'green'
    # Low-chroma warm neutrals belong to brown/beige, not saturated orange.
    warm = color & (hue >= 30) & (hue < 105)
    result[warm & (l < 61) & (chroma < 42)] = 'brown'
    result[warm & (l >= 61) & (chroma < 38)] = 'beige'
    result[warm & (l > 89) & (chroma < 18)] = 'white'
    # Brown and olive are broad practical clothing bins; near-black remains black.
    result[color & (l < 15) & (chroma < 16)] = 'black'
    return result


def isolated_mask(image, category):
    """Isolate bounded garment on transparent or nearly uniform neutral backdrop."""
    a = np.asarray(image)
    h, w = a.shape[:2]
    rgb = np.asarray(rgb_on_white(image))
    alpha = a[..., 3]
    transparent = float((alpha < 16).mean()) > .15
    if transparent:
        raw = alpha > 235
        method = 'alpha'
    else:
        lab = srgb_to_lab(rgb)
        border = np.concatenate((lab[0], lab[-1], lab[:, 0], lab[:, -1]))
        bg = np.median(border, axis=0)
        if bg[0] < 79 or np.linalg.norm(bg[1:]) > 12:
            return None
        if np.quantile(np.linalg.norm(border - bg, axis=1), .95) > 7:
            return None
        delta = np.linalg.norm(lab - bg, axis=2)
        raw = delta > 12
        method = 'neutral-background'
    # Remove tiny islands and suppress background/shadow fringe. Never fill holes
    # (e.g. space between legs or sleeves) with background pixels.
    labels, count = ndimage.label(raw)
    if not count:
        return None
    sizes = np.bincount(labels.ravel())
    sizes[0] = 0
    order = np.argsort(sizes)[::-1]
    keep = order[:2] if category == 'shoe' else order[:1]
    mask = np.isin(labels, keep)
    if mask.sum() < .83 * raw.sum() or not .07 < mask.mean() < .82:
        return None
    yy, xx = np.where(mask)
    margin = max(3, int(min(w, h) * .007))
    if min(xx.min(), yy.min(), w-1-xx.max(), h-1-yy.max()) < margin:
        return None
    box_area = (xx.max()-xx.min()+1)*(yy.max()-yy.min()+1)
    if mask.sum() / box_area < .24:
        return None
    interior = ndimage.binary_erosion(mask, iterations=max(2, int(min(w, h)*.009)))
    if interior.sum() < 400 or interior.sum() < .55 * mask.sum():
        return None
    return {'mask': interior, 'method': method, 'coverage': float(mask.mean())}


def measure_color(image, mask):
    """Robust palette with shares and shade; do not use pixels outside the garment."""
    rgb = np.asarray(rgb_on_white(image))
    if mask.shape != rgb.shape[:2] or np.count_nonzero(mask) < 300:
        return None
    pix = rgb[mask]
    if len(pix) > 30000:
        pix = pix[::int(np.ceil(len(pix)/30000))]
    labels = family_labels(pix)
    counts = collections.Counter(labels.tolist())
    ordered = counts.most_common()
    # Ignore tiny seams/logo accents. Require substantial representation before
    # exposing a second colour and abstain if a third is significant.
    primary, n = ordered[0]
    significant = [(f, c) for f, c in ordered if c / len(pix) >= .20]
    coverage = sum(c for _, c in significant)/len(pix)
    if n / len(pix) < .42 or coverage < .80 or len(significant) > 2:
        return None
    result = []
    for family, count in significant:
        shade = np.median(pix[labels == family], axis=0).round().astype(int)
        result.append({'family': family, 'hex': '#%02x%02x%02x' % tuple(shade),
                       'share': round(count/len(pix), 3)})
    # A two-colour boundary may be gradient/shading rather than a real print.
    adjacent = {'black','gray','navy'}, {'blue','navy'}, {'white','beige','gray'}, {'brown','beige'}, {'olive','green'}, {'red','pink'}
    if len(result) > 1 and any(set(x['family'] for x in result) <= group for group in adjacent):
        return None
    return {'family': primary, 'families': [x['family'] for x in result], 'palette': result,
            'dominance': round(n/len(pix), 3)}


class LocalVision:
    """MediaPipe EfficientDet + pose: complementary detection of full/cropped people."""
    def __init__(self, model_dir):
        import mediapipe as mp
        self.mp = mp
        path = pathlib.Path(model_dir)
        detector = path / 'efficientdet.tflite'
        pose = path / 'pose_landmarker_lite.task'
        if not detector.is_file() or not pose.is_file():
            raise ValueError('Both local model files are required')
        self.signature = hashlib.sha256((detector.read_bytes() + pose.read_bytes())).hexdigest()
        self.detector = mp.tasks.vision.ObjectDetector.create_from_options(
            mp.tasks.vision.ObjectDetectorOptions(
                base_options=mp.tasks.BaseOptions(model_asset_path=str(detector)),
                score_threshold=.20, category_allowlist=['person']))
        self.pose = mp.tasks.vision.PoseLandmarker.create_from_options(
            mp.tasks.vision.PoseLandmarkerOptions(
                base_options=mp.tasks.BaseOptions(model_asset_path=str(pose)), num_poses=2,
                min_pose_detection_confidence=.55, min_pose_presence_confidence=.55,
                output_segmentation_masks=True))

    def mp_image(self, image):
        return self.mp.Image(image_format=self.mp.ImageFormat.SRGB,
                             data=np.ascontiguousarray(np.asarray(image)))

    def __call__(self, image):
        im = rgb_on_white(image)
        w, h = im.size
        crops = [im, im.crop((0, 0, w, max(1, int(h*.72)))),
                 im.crop((0, int(h*.28), w, h))]
        if w > h*1.15:
            crops += [im.crop((0, 0, int(w*.72), h)), im.crop((int(w*.28), 0, w, h))]
        try:
            person = any(self.detector.detect(self.mp_image(crop)).detections for crop in crops)
            result = self.pose.detect(self.mp_image(im))
            poses = result.pose_landmarks
            status = 'person' if person or poses else 'no-person-detected'
            if len(poses) == 1 and result.segmentation_masks:
                points = [(p.x, p.y, p.visibility or 0, p.presence or 0) for p in poses[0]]
                segmentation = result.segmentation_masks[0].numpy_view().copy()
                return {'status': status, 'points': points, 'segmentation': segmentation}
            return {'status': status}
        except Exception:
            return {'status': 'unknown'}

    def close(self):
        self.detector.close()
        self.pose.close()


def pose_region(vision, image, category):
    """Category-specific garment *candidate* region, not semantic clothing parsing."""
    if category not in ('top', 'layer', 'outer', 'bottom'):
        return None
    points = vision.get('points')
    segmentation = vision.get('segmentation')
    if not points or segmentation is None or len(points) < 27:
        return None
    w, h = image.size
    ids = [11,12,23,24] if category != 'bottom' else [23,24,25,26]
    if any(min(points[i][2:]) < .8 for i in ids):
        return None
    corners = np.asarray([(points[i][0]*w, points[i][1]*h) for i in ids])
    if not np.all((corners >= 0) & (corners < (w,h))):
        return None
    a,b,c,d = corners
    if np.linalg.norm(a-b) < .10*w or (c[1]+d[1]-a[1]-b[1])/2 < .10*h:
        return None
    from PIL import ImageDraw
    mask = Image.new('L', image.size)
    draw = ImageDraw.Draw(mask)
    def quad(left,right,top,bottom):
        def at(x,y):
            return tuple((a*(1-x)+b*x)*(1-y)+(c*(1-x)+d*x)*y)
        draw.polygon([at(left,top),at(right,top),at(right,bottom),at(left,bottom)], fill=255)
    if category == 'bottom':
        quad(.12,.33,.40,.80); quad(.67,.88,.40,.80)
    else:
        quad(.23,.77,.24,.68)
    arr = np.asarray(mask) > 0
    seg = np.asarray(Image.fromarray(segmentation.astype(np.float32), mode='F').resize(image.size, Image.Resampling.BILINEAR))
    arr &= seg > .90
    return arr if arr.sum() >= 400 else None


def perceptual_hash(image):
    small = np.asarray(rgb_on_white(image).convert('L').resize((9, 8), Image.Resampling.BILINEAR))
    return int(''.join('1' if x else '0' for x in (small[:,1:] > small[:,:-1]).ravel()),2)


def inspect_photo(raw, category, detector):
    image = open_image(raw)
    if image is None:
        return {'status': 'unavailable'}
    result = detector(image)
    status = result.get('status', 'unknown')
    out = {'status': status, 'sha256': hashlib.sha256(raw).hexdigest(),
           # Re-encoded frame hash prevents double-counting the identical decoded photo.
           'pixel_hash': hashlib.sha256(rgb_on_white(image).tobytes()).hexdigest(),
           'dhash': perceptual_hash(image)}
    if status == 'no-person-detected':
        isolated = isolated_mask(image, category)
        if isolated:
            out.update({'isolated': True, 'method': isolated['method'],
                        'coverage': round(isolated['coverage'], 3),
                        'color': measure_color(image, isolated['mask'])})
    elif status == 'person':
        region = pose_region(result, image, category)
        if region is not None:
            out.update({'method': 'pose-region', 'color': measure_color(image, region)})
    return out


def choose_color(scored):
    """Two consistent, genuinely different isolated photos; person photos review only."""
    clean = [v for v in scored if v.get('isolated') and v.get('color')]
    # Identical/re-encoded copies are not independent evidence. Also check the
    # colour signatures of all isolated pictures, not just the first two.
    votes = {}
    seen = set()
    hashes = []
    signatures = {tuple(sorted(v['color']['families'])) for v in clean}
    for v in clean:
        key = v.get('pixel_hash')
        dhash = v.get('dhash')
        if not key or key in seen or dhash is None or any((dhash ^ h).bit_count() <= 4 for h in hashes):
            continue
        seen.add(key)
        hashes.append(dhash)
        color = v['color']
        signature = tuple(sorted(color['families']))
        votes.setdefault(signature, []).append(v)
    if len(signatures) == 1 and len(votes) == 1 and len(next(iter(votes.values()))) >= 2:
        group = next(iter(votes.values()))
        # Prefer an alpha image; if main family differs across two-tone views,
        # abstain instead of making up the primary colour.
        if len({v['color']['family'] for v in group}) == 1:
            best = sorted(group, key=lambda x: (x['method']=='alpha',x['color']['dominance']), reverse=True)[0]
            return {'state': 'auto', 'evidence': 'two-isolated-views', **best['color']}
    if clean:
        return {'state': 'review', 'evidence': 'isolated-view-disagreement-or-single', **clean[0]['color']}
    body = [v for v in scored if v.get('method') == 'pose-region' and v.get('color')]
    if body:
        return {'state': 'review', 'evidence': 'pose-region-not-garment-mask', **body[0]['color']}
    return {'state': 'unknown'}


def analyze_product(row, category, sources, reader, detector, max_images=12, declared='unknown'):
    scored = []
    for url in sources[:max_images]:
        raw = reader(url)
        try:
            info = inspect_photo(raw, category, detector)
        except Exception:
            info = {'status':'unknown'}
        scored.append({'url': url, **info})
    candidates = [v for v in scored if v.get('isolated') and v['status']=='no-person-detected']
    if declared != 'unknown':
        candidates = [v for v in candidates if not v.get('color') or declared in v['color']['families']]
    elif len({tuple(sorted(v['color']['families'])) for v in candidates if v.get('color')}) > 1:
        # Distinct colour candidates in a gallery may indicate mixed variants.
        # Avoid promoting an arbitrary alternative in that case.
        candidates = [v for v in candidates if v['url']==row.get('image')]
    # Preserve the store's original gallery ordering as a tie-breaker.
    # An unconfirmed no-detection photo is not promoted over a known original.
    candidates.sort(key=lambda v: (v['method']=='alpha', bool(v.get('color')), v.get('coverage',0)), reverse=True)
    preferred = candidates[0]['url'] if candidates else None
    color = choose_color(scored)
    return {'preferred': preferred, 'color': color, 'checked': scored,
            'photoState': 'isolated-no-person-detected' if preferred else 'original-retained',
            'retry': any(v['status'] in ('unknown','unavailable') for v in scored)}


def classify_snapshot(snapshot):
    # Reuse the outfit engine rather than inventing a second category classifier.
    # Only category and supported colour are returned, never full private links.
    script = """const fs=require('fs');const E=require('./engine.js');
const d=JSON.parse(fs.readFileSync(0,'utf8'));const out=[];
for(let i=0;i<d.length;i++){const p=d[i], c=E.classify(p);
if(c&&p.available!==false&&['confirmed','store-confirmed'].includes(p.audienceStatus))out.push({index:i,category:c.category,color:c.color_family});}
process.stdout.write(JSON.stringify(out));"""
    proc = subprocess.run(['node','-e',script],cwd=ROOT,input=json.dumps(snapshot['products']),
                          capture_output=True,text=True,check=True)
    return json.loads(proc.stdout)


def plan(snapshot, image_hosts):
    host = snapshot.get('host')
    if not valid_host(host) or not isinstance(snapshot.get('products'),list):
        raise ValueError('Invalid catalog snapshot')
    # Explicit trusted CDN hosts are supplied by the operator. Other gallery
    # domains are reported (not automatically downloaded).
    hosts = {host, host.removeprefix('www.'), 'www.'+host.removeprefix('www.')} | set(image_hosts)
    if not all(valid_host(h) for h in hosts):
        raise ValueError('Invalid or untrusted image host syntax')
    seen = set()
    entries = []
    other_hosts = collections.Counter()
    for c in classify_snapshot(snapshot):
        row = snapshot['products'][c['index']]
        key = url_key(row.get('url'), {host,host.removeprefix('www.'),'www.'+host.removeprefix('www.')})
        if not key or row['url'] in seen:
            continue
        seen.add(row['url'])
        for url in gallery(row, None):
            h = url_key(url)[0]
            if h not in hosts:
                other_hosts[h] += 1
        entries.append((c, gallery(row, hosts)))
    freq = collections.Counter(url_key(u) for _, sources in entries for u in sources)
    result = [(c, [u for u in sources if freq[url_key(u)] == 1]) for c,sources in entries]
    report = {'host':host,'totalProducts':len(snapshot['products']),'eligible':len(result),
              'eligibleWithImages':sum(bool(s) for _,s in result),
              'eligibleWithTwoImages':sum(len(s)>=2 for _,s in result),
              'uniqueGalleryCandidates':sum(len(s) for _,s in result),
              'sharedImagePathsSkipped':sum(n>1 for n in freq.values()),
              'knownColors':sum(c['color']!='unknown' for c,_ in result),
              'unapprovedImageHosts':dict(other_hosts)}
    return result, report, hosts


def fingerprint(row, classification, sources, signature, max_images):
    return hashlib.sha256(json.dumps([VERSION, signature, classification['category'],
        classification['color'], row['url'], sources, max_images],separators=(',',':')).encode()).hexdigest()


def run_snapshot(snapshot, directory, detector=None, image_hosts=(), max_images=12,
                 limit=0, ttl_hours=168, reader=None, plan_only=False):
    directory = private_path(directory)
    entries, report, hosts = plan(snapshot, image_hosts)
    host = snapshot['host']
    if plan_only:
        json_write(directory / (host+'-vision-plan.json'), report)
        return copy.deepcopy(snapshot), report
    if detector is None:
        raise ValueError('Local vision models are required for analysis')
    if not (1 <= max_images <= 24 and limit >= 0 and 1 <= ttl_hours <= 720):
        raise ValueError('Invalid processing limits')
    reader = reader or ImageReader(hosts)
    cache_file = directory / (host+'-vision-cache.json')
    try:
        cache = json.loads(cache_file.read_text()).get('products',{})
        if not isinstance(cache,dict): cache={}
    except (OSError,ValueError,AttributeError):
        cache={}
    out = copy.deepcopy(snapshot)
    new_cache = {}
    counts = collections.Counter()
    results = {}
    now = time.time()
    for c, sources in entries:
        row = out['products'][c['index']]
        key = fingerprint(row,c,sources,detector.signature,max_images)
        previous = cache.get(row['url'])
        if (previous and previous.get('fingerprint')==key and not previous.get('result',{}).get('retry')
                and 0 <= now-previous.get('time',0)<ttl_hours*3600):
            entry = previous
            counts['cacheHits'] += 1
        elif limit and counts['analyzed'] >= limit:
            counts['notProcessed'] += 1
            continue
        else:
            result = analyze_product(row,c['category'],sources,reader,detector,max_images,c['color'])
            entry = {'fingerprint': key, 'time':time.time(), 'result':result}
            counts['analyzed'] += 1
        result = entry['result']
        new_cache[row['url']] = entry
        counts[result['photoState']] += 1
        if result['retry']:
            counts['incompletePhotoChecks'] += 1
        # The preferred image must exist in the exact current gallery. In
        # particular, do not add a different variant or scrape more pictures.
        preferred = result.get('preferred')
        if preferred in sources:
            original = row.get('image')
            row['image'] = preferred
            old = row.get('imageAlternatives')
            row['imageAlternatives'] = list(dict.fromkeys(u for u in [preferred,original,*(old if isinstance(old,list) else [])] if isinstance(u,str)))
            row['preferredNoPerson'] = preferred
        color = result['color']
        if c['color'] != 'unknown':
            counts['existingColorPreserved'] += 1
        elif color['state']=='auto' and not row.get('color') and not row.get('colors'):
            row['color_family'] = color['family']
            row['colors'] = color['families']
            row['colorSource'] = 'vision-two-isolated-views'
            row['colorPalette'] = color['palette']
            counts['autoColorAdded'] += 1
        else:
            counts['colorReview' if color['state']!='unknown' else 'unknownColor'] += 1
        results[row['url']] = {'name':row.get('name'), 'category':c['category'], 'declaredColor':c['color'], **result}
        if counts['analyzed'] and counts['analyzed'] % 20 == 0:
            # Progress persists even if a large catalog run is interrupted.
            json_write(cache_file, {'version':VERSION,'products':{**cache,**new_cache}})
    report.update({'version':VERSION,'counts':dict(counts),'products':results})
    # Retain only cache entries for unchanged, currently eligible products.
    for c,sources in entries:
        row = snapshot['products'][c['index']]
        prev = cache.get(row['url'])
        if row['url'] not in new_cache and prev and prev.get('fingerprint')==fingerprint(row,c,sources,detector.signature,max_images):
            new_cache[row['url']] = prev
    json_write(cache_file, {'version':VERSION,'products':new_cache})
    json_write(directory / (host+'-vision-report.json'), report)
    json_write(directory / (host+'-vision-enriched.json'), out)
    return out, report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input',required=True,type=pathlib.Path)
    parser.add_argument('--output-dir',required=True)
    parser.add_argument('--model-dir',type=pathlib.Path)
    parser.add_argument('--image-host',action='append',default=[])
    parser.add_argument('--max-images',type=int,default=12)
    parser.add_argument('--limit',type=int,default=0,help='Limit new analyses, 0 = all; cached items can still be reused')
    parser.add_argument('--ttl-hours',type=int,default=168)
    parser.add_argument('--plan',action='store_true',help='No photo downloads or model required')
    args=parser.parse_args()
    snapshot=json.loads(args.input.read_text())
    detector=None
    try:
        if not args.plan:
            if args.model_dir is None:
                parser.error('--model-dir required unless --plan')
            detector=LocalVision(args.model_dir)
        _,report=run_snapshot(snapshot,args.output_dir,detector,args.image_host,args.max_images,
                              args.limit,args.ttl_hours,plan_only=args.plan)
        print(json.dumps({k:v for k,v in report.items() if k!='products'},ensure_ascii=False))
    finally:
        if detector:
            detector.close()


if __name__=='__main__':
    main()
