# Stylist Engine 2.8 editorial audit

Audience: men aged 18–30, relaxed contemporary default, classic and smart choices preserved. Historic image-by-image review unavailable in current session; do not treat the synthetic editorial metric as human ratings.

Rules: balanced trouser/outer proportions, collar and hood crowding, light shirt layering, formal/performance footwear, deliberate visible accent, quiet base, season and warm footwear. Retain all 2.7 hard constraints; restore ordinary shirt + blazer when not bulky, without hood, short sleeve or competing polo collar. No new store exclusions; no unsupported visual classification. Bounded editorial score replaces saturation of cumulative legacy score; diversity restricted to comparable quality. Prioritize user filters, price, category, completeness, no more than three colors.

Regression checks in JS harness: 20/20. Sampled 332 catalog records from three stores; new quality metric used for both versions, not an independent stylist rating.

mid 10C, 20000 RUB: 5/5 -> 5/5 complete; new internal metric 97 -> 98.4.
winter -5C, 35000 RUB: 5/5 -> 5/5 complete; new internal metric 97.8 -> 99.4.

## 2.8.1 follow-up: real catalogue errors

ANTA COMMUTE generic sweatshirt title + negative graphic description, false linen match in «натуральная», mild weather priorities, unverified colorblock palettes, metadata confidence. These are catalogue-text corrections, not verified pixel analysis. Added four regression scenarios; 24/24 passed in JS harness.

mid 10C, shoes false, 20000 RUB: 5/5 -> 5/5 complete; new internal metric 84.9 -> 86.9.
winter -5C, shoes false, 35000 RUB: 5/5 -> 5/5 complete; new internal metric 84.3 -> 87.5.
mid 16C, shoes true, 25000 RUB: 5/5 -> 5/5 complete; new internal metric 89.5 -> 89.6.

### 2.8.2 mixed-store and capsule regression
Preserved mixed-store priority within equal-completeness, stylistically comparable, equal-severity candidates. Narrow denim is retained in the catalogue (existing 2.7 fit policy), deprioritized in modern auto and excluded from default capsule candidate pools only if enough affordable alternatives exist, with locks preserved. Updated obsolete test.js catalogue deletion assertion to require narrow-fit evidence, and assert that rejected competing statements are worse than a valid look. Full test.js and test-capsule.js passed in the JS harness.
