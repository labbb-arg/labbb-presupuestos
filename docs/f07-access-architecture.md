# F07 — Access and activation

Owner requirements: low initial cost, individual activation after verified payment, initially manual WhatsApp delivery, eventual automated payment confirmation and delivery, scalable infrastructure, quotation data stays local. A private URL alone is not authentication.

Proposed architecture (not yet implemented or commercially approved):
- Static browser application plus separate activation service with minimal buyer/entitlement metadata. No quotations, customers, prices, payments recorded in quotations, or backup content sent to activation service.
- Manual verification of actual Mercado Pago payment by owner; administrator creates a unique, cryptographically random, single-use activation token. Store only token hash server-side; expiry and atomic redemption. Do not trust screenshots, redirects or self-reported payment.
- Establish authenticated entitlement using server-managed session or signed limited-duration credential; define device changes, recovery, revocation and offline grace explicitly. Never expose signing keys or service credentials to client code.
- Public static client cannot provide absolute DRM. Server-side entitlement checks protect service access, not copying of already delivered browser code. Do not promise piracy-proof protection. Evaluate alternative hosting if paid application distribution terms disallow commercial use.
- Separate admin authorization, rate limits, generic errors, HTTPS, least privilege, audit trail, secret rotation and minimal retention. Do not collect phone number unless required for recovery or delivery.
- Future payment automation: verify webhook authenticity and query authoritative payment state, idempotent fulfillment, amount/currency/product match, refunds and chargebacks, no duplicate entitlement. No automatic WhatsApp sending assumed.
- Acceptance: valid token, invalid/expired/reused token, concurrent redemption, unauthorized admin, revocation, recovery, offline policy, data isolation, network failure, load/quota/cost review. Test with fictional buyers. No paid subscriptions or commercial deployment without owner approval.

F06 evidence: run 48486480651 successful, 52 automated tests. Stale-snapshot detection is not an atomic lock across simultaneous writes; retain as F08 residual gate. F05 missing upstream notices for brotli/dfa, visual PDF inspection and physical device checks remain open. Main and public demo not changed.
