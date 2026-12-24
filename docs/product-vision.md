# P:CLO — private product vision pilot

This is a universal offline enrichment step, not a catalog scraper or an image
generator. It consumes the existing P:CLO snapshot schema from any merchant;
the existing outfit engine selects supported garment categories. The pipeline
does not send photos to an AI API, rehost them, modify them for publication, or
make affiliate clicks. Production is unchanged.

## One pipeline

1. Validate the existing gallery URLs and identify the correct product.
   Only HTTPS to an explicitly allowed merchant or CDN, no redirects, follow
   robots.txt; skip shared gallery paths and placeholder/size-chart images.
2. Run local EfficientDet Lite0 person detection on the full frame and
   overlapping crops. A complementary MediaPipe Pose Landmarker checks for
   human pose. Model errors are unknown, not "no person".
3. Prefer a bounded isolated object with no detected person on a transparent
   or uniform neutral background. Retain the supplied original if no such
   candidate is found. Never select a candidate contradictory to a known
   catalogue colour. A negative detector result is **not proof** of an empty
   scene. No synthetic image or background replacement is made.
4. Calculate a foreground mask, erode its edges, and use perceptual Lab colour
   bins on the interior only. Output supported engine families, approximate
   sRGB hex shades, and substantial secondary colours; ambiguous mixtures and
   insufficient silhouettes abstain. A person photo may yield a candidate
   from category-specific pose regions, not a garment segmentation, and is
   always marked for review. Actual semantic garment parsing is not included.
5. Auto-fill only unknown engine colours where at least two isolated
   views agree, duplicate and near-duplicate frames are removed, and no
   isolated view disagrees. Never replace feed or confirmed dictionary
   colours. One isolated view, mixed variants, poor geometry and pose-only
   evidence go to review. Thresholds are engineering heuristics, not
   calibrated accuracy; white-on-white, busy backgrounds, layers, cropped
   models and unusual shades will have lower coverage.
6. Store metadata in a private cache keyed by product URL, category, ordered
   gallery, declared colour, model files hash and module version. Revisit
   changed items, inaccessible/failed images, and unchanged items after seven
   days. Private cache/report saves are atomic. Per-run and per-item limits
   bound work. New or updated gallery URLs are reanalysed immediately.

## Install on a private CPU worker

Use Python 3.12 and Node 22. Install dependencies in a dedicated venv (the normal
importer remains standard-library-only without the CV flag).

```sh
python3 -m venv "$HOME/pclo-vision-venv"
. "$HOME/pclo-vision-venv/bin/activate"
pip install -r scripts/requirements-product-vision.txt
mkdir -p "$HOME/pclo-models"
curl -fL --retry 2 'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite' -o "$HOME/pclo-models/efficientdet.tflite"
curl -fL --retry 2 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task' -o "$HOME/pclo-models/pose_landmarker_lite.task"
echo "59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a  $HOME/pclo-models/pose_landmarker_lite.task" | sha256sum -c -
python tests/test-product-vision.py
```

The versioned model URLs match the existing project MediaPipe pipelines.
The pose asset is checked against the existing pinned checksum; detector file
content is included in cache fingerprints. Check model and asset licensing
for commercial use as part of production approval.

## Run

```sh
# Dry run — just catalog counts, no models, no downloads.
python scripts/product_vision.py --input /private/sela.json --output-dir /private/vision --plan
# Initial pilot — at most 10 new products, up to 12 existing gallery photos each.
python scripts/product_vision.py --input /private/sela.json --output-dir /private/vision --model-dir "$HOME/pclo-models" --limit 10
# Full analysis (default 12 gallery images/product; adjust to 24 as necessary).
python scripts/product_vision.py --input /private/sela.json --output-dir /private/vision --model-dir "$HOME/pclo-models"
# Integrate with each subsequent Admitad refresh, then optionally build local preview.
python scripts/admitad_import.py --store sela --output-dir /private/admitad --vision-model-dir "$HOME/pclo-models" --vision-limit 10 --preview
```

The directory must live outside git and have mode 0700. If the private source
catalog uses a separate approved CDN, pass `--image-host cdn.example.com`
(or `--vision-image-host` via the importer). Plan mode lists unapproved hosts;
it never silently enables them. Omit the limit for complete imports. Reuse the
same private directory for incremental updates. Always run a fresh feed import
or the unmodified snapshot, not the enriched output as the next input.

Output (names use the merchant host):
- `*-vision-plan.json` — coverage and possible gallery count.
- `*-vision-report.json` — decisions, source evidence, review candidates,
  failed reads and coverage. Product URLs are direct merchant URLs.
- `*-vision-cache.json` — fingerprinted per-product metadata only.
- `*-vision-enriched.json` — private enriched catalog (may contain affiliate
  URLs from input; **never commit, share or publish**). Imported source file
  stays unchanged. In the Admitad private preview older public photo overlays
  for that store are replaced with the pilot's local decisions.

## Acceptance and rollout

Tests use synthetic garment-shaped images, an injected detector, real engine
classification, cache invalidation and known-colour preservation. The optional
GitHub workflow runs these and a local-model smoke test with a blank frame and
a public MediaPipe test photo. It never uses the private feed, deploys or pushes
catalogs. The smoke test is not a real-store accuracy benchmark.

Before broad use, process a representative sample of actual approved merch
photos and manually compare at least one per colour group and difficult
category. Measure accuracy, % no-person detected, % accepted colours, % review,
latency, and missed model shots separately. Do not equate heuristic agreement
with measured accuracy. Keep the live catalog and affiliate link activation
behind separate partner/marking/rights approval. Once accepted, schedule
private incremental imports on the existing worker or a dedicated CPU runner;
do not run heavy CV at user page-load time.
