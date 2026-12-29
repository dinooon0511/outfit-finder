# Stylist Engine 2.8 editorial audit

Audience: men aged 18–30, relaxed contemporary default, classic and smart choices preserved. Historic image-by-image review unavailable in current session; do not treat the synthetic editorial metric as human ratings.

Rules: balanced trouser/outer proportions, collar and hood crowding, light shirt layering, formal/performance footwear, deliberate visible accent, quiet base, season and warm footwear. Retain all 2.7 hard constraints; restore ordinary shirt + blazer when not bulky, without hood, short sleeve or competing polo collar. No new store exclusions; no unsupported visual classification. Bounded editorial score replaces saturation of cumulative legacy score; diversity restricted to comparable quality. Prioritize user filters, price, category, completeness, no more than three colors.

Regression checks in JS harness: 20/20. Sampled 332 catalog records from three stores; new quality metric used for both versions, not an independent stylist rating.

mid 10C, 20000 RUB: 5/5 -> 5/5 complete; new internal metric 97 -> 98.4.
winter -5C, 35000 RUB: 5/5 -> 5/5 complete; new internal metric 97.8 -> 99.4.
