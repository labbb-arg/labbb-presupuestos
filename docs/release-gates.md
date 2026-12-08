# Labbb Express — Mandatory release gates

Owner direction, 2026-12-08: prioritize safe operation, maintainability and legal compliance over speed. No commercial release without documented evidence and owner final approval.

## Engineering
- Commit reviewed dependency manifest and lockfile; install frozen lockfile in CI; audit production and development separately. No unresolved critical/high vulnerabilities without documented remediation and release review; investigate moderate advisories and applicability.
- Preserve upstream MIT copyright and permission notice; inventory direct/transitive licenses and distributed assets, fonts, icons; include required notices in distributed build. Verify trademark and product name separately.
- Test calculation rounding, discounts, tax, deposits, balances, bounds, malformed input, XSS, storage quota, backup round-trip, corrupt imports, migration, concurrent tabs, data deletion and origin separation.
- Test Android Chrome, iOS Safari, desktop browsers and actual PDF export/sharing; offline recovery and updates. Test hosting limits and expected load with synthetic data only.
- Define entitlement model and test unauthorized access, revoked/refunded purchases, duplicate events and payment verification. Private URLs alone are not authentication; do not promise DRM for client-side code.
- Maintain versioned release, rollback plan, incident procedure, support FAQ and documented recovery limitations. No real client records or credentials in GitHub.

## Argentina commercial/legal review
- Review actual product and checkout flow against applicable consumer protection rules, including Disposicion 954/2025 and Civil and Commercial Code arts. 1110 and 1116; do not assume all software purchases are non-refundable. https://www.argentina.gob.ar/normativa/nacional/disposicion-954-2025-417152/texto
- Map data processing for app, website, hosting, payment and WhatsApp separately; assess obligations under Law 25.326 and AAIP guidance. https://www.argentina.gob.ar/aaip/datospersonales/responsables/obligaciones
- Confirm fiscal registration and invoicing with qualified accountant before sale; ARCA guidance https://www.arca.gob.ar/monotributo/ayuda/facturacion.asp . Quotes are not fiscal invoices.
- Publish clear seller identity, price, scope, delivery, support, compatibility, privacy and refund terms; review applicable withdrawal mechanism. Obtain Argentine legal/accounting review for unresolved applicability questions.

## Status
All release gates are pending until evidence is recorded. F01 passed 15 unit and 6 E2E tests in Chromium. Candidate pnpm run 47982922755 reported zero production advisories and four moderate development advisories; candidate lockfile not yet committed. No release approval, deployment or merge into main.
