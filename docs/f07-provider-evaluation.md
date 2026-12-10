# F07 — Provider evaluation, 2026-12-10

Candidate: Cloudflare Workers with static assets and D1. No account or subscription created. Commercial terms and data processing review still required before deployment.
Sources:
- https://developers.cloudflare.com/workers/platform/pricing/ (updated 2026-12-08): Free 100,000 dynamic requests/day, 10ms CPU/invocation; static assets free and unlimited when not invoking Worker; paid minimum USD 5/account/month, 10m requests and 30m CPU-ms included.
- https://developers.cloudflare.com/d1/platform/pricing/: Free 5m rows read/day, 100k rows written/day, 5GB total across 10 databases; hitting daily limit interrupts queries; indexes count toward writes.
- https://supabase.com/docs/guides/platform/free-project-pausing: Free low-activity projects pause after seven days.
- https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits: commercial SaaS hosting prohibited.
- https://vercel.com/legal/terms: Hobby noncommercial only.

Illustrative model, not measured capacity: 1,000 daily active devices x 4 dynamic requests = 4,000 requests/day (4% of shared free quota); 10,000 x 4 = 40,000 (40%); 25,000 x 4 = 100,000 (100%, no headroom). Include admin, redemption, retries, abuse and other products in real capacity. No per-quote calls. Index token hashes and entitlement lookup; avoid per-check writes. Measure actual CPU and query row counts; test quota failure, latency, revocation and offline grace. Provider outage and plan limits can interrupt activation. Do not promise guaranteed availability or unlimited customers. No paid plan without owner approval.

Commercial launch requires review of service-specific terms, Argentina privacy and international transfer obligations, account security, secret management and disaster recovery. F05/F06 residual gates remain open.
