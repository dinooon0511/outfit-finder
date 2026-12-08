# Outfit Finder Worker

The Worker serves the GitHub Pages frontend. Deploy from the repository root with `npx wrangler deploy` in the Cloudflare project that owns the existing Worker. Verify `/health` after deployment. The frontend and the scheduled collector use the Worker URL configured in `worker-config.js` and `scripts/refresh-outfit-catalog.mjs`, respectively.

A scan discovers public product links through same-origin navigation, catalog pagination, sitemap entries and embedded storefront data. It then reads the product pages in batches. Platform detection supplies extraction hints. Store adapters cover fields that are specific to individual storefronts. Browser rendering is available for configured hosts when the Browser Run binding is present.

The staged HTTP API uses `/scan?url=…&staged=1&scanId=…&step=0`. Follow `nextStep` during discovery, then send the returned `snapshot` with each `offset` request. If the cache returns `http-restart`, keep the products received so far and restart discovery with a new scan ID. The snapshot token keeps offsets attached to the same set of links during a concurrent refresh. Cloudflare Cache API entries can expire or be absent in a different data center.

Only public HTTPS pages that pass the Worker’s address and robots checks are scanned. Access denials are surfaced to the client. For a store that restricts automation, the current import path is a catalog JSON file obtained from an authorized source. Browser rendering requires a configured public host and respects the same access checks and quota.

Run `node tests/platform.test.mjs`, `node tests/tilda.test.mjs`, and `node tests/scan-continuation.test.mjs` from the repository root.
