# F07 — External backup storage evaluation (2026-12-14)

Provisional engineering recommendation: Cloudflare R2 Standard as independent encrypted-license-backup storage; Backblaze B2 as alternative. No account creation, billing authorization, purchase, bucket creation, credentials or production deployment performed. Owner approval needed for any billing setup.

Official sources reviewed:
- https://developers.cloudflare.com/r2/pricing/
- https://developers.cloudflare.com/changelog/post/2026-12-08-r2-pricing-update/
- https://developers.cloudflare.com/r2/buckets/bucket-locks/
- https://developers.cloudflare.com/r2/buckets/object-lifecycles/
- https://www.backblaze.com/cloud-storage/pricing
- https://www.backblaze.com/cloud-storage/transaction-pricing

R2 Standard published monthly included usage: 10 GB-month, one million Class A operations and ten million Class B operations, free direct egress. Announced storage rate above included allowance: USD 0.0185 per GB-month from 2027-01-01 (previous USD 0.015). B2 advertises first 10 GB free and free egress subject to allowance. Verify terms, fees, account eligibility and applicable taxes before activation. Free usage is not a guaranteed spending cap.

Implementation gates:
- Private bucket under Labbb-controlled account, no public access. Credentials scoped to dedicated backup bucket; runtime cannot manage account or retention rules. Verify exact permission capabilities and protect against deletion using separate administrative credentials and retention policy.
- Use reviewed S3-compatible adapter with timeouts, immutable unique object names, checksum readback and externally confirmed checkpoints. Never claim local storage or a mock adapter is independent backup.
- Keep encryption key outside bucket and repository, independent secure recovery copy. Review privacy and international transfers before storing real commercial metadata.
- Configure billing notifications and measure actual encrypted snapshot size and operation count. Estimate costs from measured retention, not number of customers alone.
- Worker currently evaluates daily threshold from latest successful checkpoint, not separate calendar-day archive; implement independent archive cadence and retention before claiming daily historical copies. Do not prune unverified or sole recoverable copies.
- Event snapshots are asynchronous; confirmed external persistence is required before claiming zero loss of acknowledged sales. Outage procedure, independent reconciliation record and alerting remain open.
- Test actual external upload/readback and restore on synthetic data after account authorization. No VPS changes now. No new dependency or provider account created in this evaluation.
