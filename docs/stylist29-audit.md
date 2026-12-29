# Stylist Engine 2.9.0 — product passport and whole-look ranking

Release target: pclo-cloudflare-release (P:CLO, pclo.pages.dev). No database, auth, UI layout or catalog image changes.

- The subtype classifier resolves specific garment nouns within the category before generic supplier subtype codes (e.g. puffer, bomber, coat/trench, chinos, denim); preserve the catalog and original images, including photos with people.
- Normalized passport includes role, styling directions, formality, fit, width, length, density, warmth, collar, hood, sleeve, print, accent, shoe mass and evidence. Unknown means unknown; no pose/body/photo-derived measurements.
- Whole-look assessment exposes silhouette, coherence, layers, season and color dimensions, combines them with the existing bounded 2.8 score, and narrows the diversity eligibility window. Fixed double hood, competing evidenced large prints, explicit summer items in cold weather, heavy underlayers below close midlayers are rejected.
- Slightly increased sample budget and shape-stratified sampling preserve affordable, store-balanced and locked candidates. Existing evaluator is shared by outfits, replacements, personal wardrobe and capsule selection.
- Bumped script/worker cache keys, so the page and all three workers load the same engine.
- Tests: node test.js, node test-capsule.js, node tests/stylist29.cjs, worker syntax checks, all PASS. The new suite is included in scanner regression CI.

## Catalog snapshot comparison

352 rows from four repository catalog snapshots (GATE31, FABLE, KANZLER, CHERNIMCHERNO); 350 classified before and after, 51 corrected subtype classifications, no additional removed products. Shoes disabled because these four catalogs primarily contain clothing. Same 2.9 internal metric applied to the old and new selected outfits, not stylist/user ratings.

| Scenario | Budget RUB | Complete before / after | Whole-look quality before / after | Silhouette before / after |
|---|---:|---|---|---|
| Mid 10 C | 25000 | 5 / 5 | 84.3 / 85.2 | 73.8 / 75.6 |
| Winter -5 C | 50000 | 5 / 5 | 90.3 / 90.3 | 90.6 / 90.6 |
| Mid 16 C | 30000 | 5 / 5 | 86.7 / 86.8 | 73.8 / 73.8 |
| Summer 25 C | 18000 | 5 / 5 | 83.3 / 84.3 | 74.0 / 79.4 |

20/20 new outcomes accepted under 2.9; no duplicate categories, budget or three-color violations. Timing in this environment ranged from 0.8 to 3.2 seconds for new generation. Sampling increases cost; full production mobile performance and real visual human judgment are not verified. No image-based inference was added.
