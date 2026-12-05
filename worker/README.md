# Cloudflare Worker (experimental)

Deploy from the GitHub repository using Workers & Pages, root directory `/`, deploy command `npx wrangler deploy`. Use free plan. Verify `/health`, then set the Worker HTTPS origin in `worker-config.js`.

GET `/scan?url=https%3A%2F%2Fshop.example.org%2Fcatalog` returns a bounded JSON-LD sample, not a complete catalog. Only HTTPS, no automatic redirects, robots checks, maximum 8 linked product pages plus initial page, 1 MB per response. No AI API. Before public activation, implement DNS/IP egress restrictions and abuse/rate limiting; Origin header is not authentication. Do not attach private network bindings. Validate on real shops. Sitemap, pagination and platform adapters are next steps.
