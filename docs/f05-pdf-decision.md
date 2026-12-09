# F05 — PDF generation decision (2026-12-09)

Status: candidate selected, not installed or approved for release.

Candidate: pdfmake 0.3.16, MIT. Generate PDFs locally from an explicit customer-facing document model, never HTML from arbitrary user input. Preserve native print as fallback. No external URLs, remote fonts, remote images or customer-data uploads; only bundled licensed fonts and validated local logos. Verify exact release, dependency tree, license notices and production audit before adoption. Review prior SSRF and resource-cache advisories and confirm patched ranges. Use a separate experiment workflow to resolve a pinned pnpm lockfile; do not weaken audit gates.

Sharing: prepare a PDF File before the share click, use navigator.canShare({files}) and navigator.share({files}) only on explicit user action, otherwise offer download and manual attachment. Do not infer delivery or change quote status from sharing. Keep payment records excluded.

Acceptance: A4 multi-page output, both templates, Spanish accents, exact totals and advance amounts, long descriptions, logos, filename sanitization, no private payment notes, no external network requests for generation. Test actual PDF text extraction and page counts plus Android/iOS/desktop manual checks. Browser capability detection is not proof of physical-device compatibility.

References:
- https://www.npmjs.com/package/pdfmake
- https://security.snyk.io/package/npm/pdfmake
- https://github.com/advisories/GHSA-wp52-r2fp-4vmr
- https://pdfmake.github.io/docs/getting-started/client-side/methods/
- https://developer.mozilla.org/en-US/docs/Web/API/Navigator/canShare
- https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share
