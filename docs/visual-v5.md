# P:CLO Visual V5 (research only)

The frozen V4 manifest and predictions are retrieved from run 52932671202; hashes are verified.
Smoke runs 4 photos, one per category. Full 500 is deliberately not triggered by code changes:
push a new scripts/visual_v5_full.trigger file to this experimental branch when authorized.
Never merge into production without independent validation. No product exclusions or user data.

Models: SigLIP2 pinned to V4 revision, Grounding DINO tiny and SAM2.1 tiny (Apache-2.0 model cards; verify all terms/data rights before commercial publication). Actual model revisions are recorded; no cache reuse across revisions. Detector target and SAM masks remain candidates.
Two balanced sets of fit prompts; model must agree across prompts and clear an uncalibrated margin. Unknown is explicit. Secondary gallery image only if needed. No forced oversize suppression or use of store fit proxy in visual prediction.

Comparison checks original image content hashes, same sample and coverage. Report proxy agreement and independent labels separately, including abstentions. A blind HTML gallery and CSV template are emitted per shard (no model predictions shown). Fill independent labels before looking at predictions; group color variants before any learning; use untouched test groups for calibration. Do not claim 85% until independent evaluation confirms it. Full modernity rubric only computed from observed labels; automatic silhouette score is provisional and not an overall quality score.
The old run artifact expires after 7 days; preserve locally or re-upload under controlled access if needed. GitHub compute quota not verified; full workflow has 5 bounded jobs, concurrency 2. No paid inference API.
