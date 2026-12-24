# Admitad import: private SELA pilot

The existing P:CLO `catalogs/<host>.json` contract is retained. The importer downloads (or reads) YML XML, checks freshness, filters the merchant's verified men's category and product path, validates price/availability/images and exact tracking/merchant hosts, and normalizes duplicate variants. It retains the original tracking URL separately from the canonical URL used by the outfit engine. The export URL is a **secret**, never commit it, downloaded XML, or the private snapshots.

## Run the pilot

```sh
python3 tests/test-admitad-import.py
# Set ADMITAD_SELA_FEED_URL privately in the shell or your secret manager (HTTPS export URL).
python3 scripts/admitad_import.py --store sela --output-dir "$HOME/pclo-admitad-private" --preview
# Or use an already downloaded XML file:
python3 scripts/admitad_import.py --store sela --file /path/to/sela.xml --output-dir "$HOME/pclo-admitad-private" --preview
python3 -m http.server 8765 --bind 127.0.0.1 --directory "$HOME/pclo-admitad-private/preview"
```

Open http://127.0.0.1:8765 and select SELA. Use only a local test browser, do not sign in or share preview outfits. The local preview overlays the prepared SELA catalog in a private copy of the normal Pages build and disables the live scanner/marketing worker. It strips affiliate URLs from the browser copy, intentionally keeping direct merchant links while approval is pending. Production `dist/` retains its existing public catalog. The preview does not deploy or alter production. An import without `--preview` only writes the private normalized snapshot/report.

## Before launch

- Confirm the publication of photos, the mixed-brand recommendation format, traffic sources and marking with the partner. The token in a feed URL is not blanket approval of new creative.
- Obtain the missing SELA size/colour data or establish a separately validated photo enrichment process; do not infer exact size or colour from the SKU. Current engine can classify clothing with unknown colour, but the palette quality is not verified. Audit photo preference and real stock.
- Keep an explicit per-store authorization flag at the server/publisher; add a reviewed purchase-link resolver that uses `affiliateUrl` only for an authorized, current catalog and preserves canonical URL identity. Do not mix legacy affiliate redirects with raw product identity. Do not activate from a client query string. Preview intentionally does not generate tracked clicks.
- Add scheduled refresh (e.g. six-hour interval) on an existing private server/CI runner with HTTPS feed URL secret, last-known-good retention, age/coverage alarms, and explicit stale publication policy. Never publish an empty feed; review major coverage changes. The pilot refuses feeds over 72 hours old and requires positive prices. The source date has no timezone; confirm it before production automation.
- FABLE, GATE31, KANZLER: add independently verified host/tracking/category profiles, not blind defaults. GATE31 needs a full male feed; FABLE is empty, KANZLER stale. Profile extensions can reuse parsing, deduplication, and export logic.
- No changes to authentication, personal data, production Worker, or live Pages assets are required for this pilot. No cron or automatic public publish is enabled yet.

## Colour enrichment

Every import writes a private `sela-color-review.json` with numeric suffix groups and up to four distinct-model examples per code. The suffix is matched to the actual model field; it is not assumed to be a colour. The current feed has no colour parameters. Ask SELA for its official colour-code dictionary, or use individually reviewed product mappings. Never assign a code's colour from one sample, especially for prints/multicolour.

A private reviewed dictionary can be supplied on every refresh with `--color-map /private/path/colors.json`. Example schema below is synthetic, not actual SELA colours:

```json
{"store":"sela","codes":{"123":{"family":"black","source":"brand-confirmed"}},"products":{}}
```

Per-product direct URL overrides with source `product-reviewed` or `brand-confirmed` take priority over code mappings; native feed colour takes priority over both. Unmapped and uncertain products stay unknown. A code map requires a brand-confirmed correspondence, not an image guess. The dictionary and review file stay outside git and are not deployed. Valid family values match the engine's existing palette. For photo inference, use category-aware garment isolation and multiple images; it is a separate unimplemented enrichment step, not a confirmed code dictionary.

## Optional automatic vision pass

The universal CPU module is documented in [product-vision.md](product-vision.md).
Pass `--vision-model-dir /private/models` to an import to run gallery choice and
colour enrichment after confirmed colour mapping. Use `--vision-limit 10` for a
pilot or omit the limit for the full incremental batch. The original source
snapshot is retained, and the enriched snapshot/cache/review stay private.
The preview uses the new image and colour data with direct links only; no
production deployment or scheduled job is enabled.
