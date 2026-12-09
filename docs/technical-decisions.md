# Labbb Express — Technical decisions

## F01 — Argentina foundation (2026-12-08)

- Upstream: henlenw/quotation-management-system. Preserve original MIT license and copyright.
- Default currency ARS; Argentine currency formatting for ARS; retain other currency codes.
- Shared maximum unit price: 100,000,000. This limit is provisional until boundary and precision testing.
- Existing browser-local storage architecture retained; no remote customer database.
- No production deployment or commercial release authorized at this stage.

## Quality gates

Before merging F01: inspect the diff, run npm ci, unit tests, production build and Chromium E2E checks. Investigate failures before merge. A successful run is not a full security audit.

Before commercial release: review resolved dependencies and their licenses and advisories; verify mobile PDF output, backup recovery, privacy, access model and all financial calculations. No fiscal invoice claims. Do not commit credentials or customer data.

## Status

F01 implemented, automated verification pending. F02 dependency audit and remaining functional adaptations pending. No paid infrastructure contracted.
