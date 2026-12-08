# Generic Quotation Management System

A lightweight, open-source quotation management system for small businesses, freelancers, and service providers.

Create a quotation, add line items, review the totals, and print a professional document. All calculations and data storage happen in your browser. No account, database, paid service, or application backend is required.

## Features

- Dashboard with quotation counts, recent activity, and total quoted value grouped by currency.
- Search, status filtering, and sorting by update time, date, number, customer, or amount within each currency.
- Create, edit, duplicate, reorder items, and delete quotations.
- Draft, Sent, Accepted, Rejected, and Expired statuses. Sent quotations become Expired after their validity date; other statuses remain unchanged.
- Automatically incrementing `QT-YYYY-001` numbers, including after deletion and backup imports.
- Customer details, quantities, units, prices, percentage discounts, taxes, notes, payment terms, and delivery terms.
- USD, EUR, GBP, CNY, and custom currency codes.
- Distinct Classic and Modern document templates, signatures, and A4 printing.
- Business settings, optional local logo upload, and reusable defaults.
- Local persistence, validated JSON backup imports, and JSON exports.
- Unsaved-change prompts and detection of conflicting writes from another browser tab.
- Responsive desktop and mobile interfaces.
- Offline use after the production application has loaded and its assets have been cached.

The application starts with an empty workspace. All placeholders and test fixtures are fictional; reserved `example.com` addresses are used where needed.

## Tech Stack

- React and TypeScript
- Vite and Tailwind CSS
- React Router with hash-based routes for static hosts
- Decimal.js for decimal arithmetic
- Zod for data validation
- Lucide icons
- Vite PWA / Workbox for production asset caching
- Vitest and Playwright for automated checks

## Getting Started

### Installation

Install Node.js 22.12 or newer and pnpm 10.30.0 (see packageManager in package.json). Download or clone the repository, open a terminal in the project directory, and run:

```bash
pnpm install --frozen-lockfile
```

The lockfile is committed. Use `pnpm install --frozen-lockfile` for reproducible CI installs.

### Run Locally

```bash
pnpm run dev
```

Open `http://127.0.0.1:5178`. The port is fixed to avoid silently opening a different browser storage workspace. Stop any other process using that port or explicitly choose another port.

### Build

```bash
pnpm run build
pnpm run preview
```

The production output is in `dist/`. Preview it at `http://127.0.0.1:4178`. A static HTTP server is required to serve these assets; there is no application backend. Opening `index.html` directly using `file://` is unsupported.

### Testing

```bash
pnpm test
pnpm run build
pnpm exec playwright install chromium
pnpm run test:e2e
```

The browser suite starts its own production preview server and covers creation, calculation, editing, persistence, duplication, deletion, search, filtering, sorting, settings, logos, templates, printing, backup round trips, mobile layouts, unsaved changes, and offline reloads. Tests run in isolated browser contexts with fictional data. Test outputs and downloaded backups are ignored by Git.

To use a locally installed Chromium-family browser, set `BROWSER_EXECUTABLE` to its executable path before running browser tests. This optional environment variable belongs in your local shell, never in committed configuration.

## Data Storage

Data is stored under the `quotation-manager:v1` localStorage key as a versioned JSON document containing quotations, business settings, preferences, and numbering counters.

- Data survives ordinary reloads on the same browser and origin.
- Different browsers, browser profiles, hostnames, and ports have separate storage. Development and production preview therefore use separate workspaces.
- Clearing site data, private browsing cleanup, or storage eviction can remove data. Export backups regularly.
- Storage is not encrypted or synchronized. Anyone with access to the browser profile may be able to read it.
- A failed save is reported. Corrupt stored data is preserved for recovery; Settings lets you export the original contents or restore a valid backup.
- A quotation snapshots business information at creation. Changing settings affects future quotations; it does not rewrite historical documents.
- Logos use local image data URLs. PNG, JPEG, and WebP are supported, up to 500 KB and 4096 × 4096 pixels. Keep them small because each quotation includes its own business snapshot.

### Calculation Rules

Each line is calculated in this order:

1. **Subtotal** = quantity × unit price, rounded to the currency precision.
2. **Discount** = subtotal × discount percentage, rounded.
3. **Tax** = (subtotal − discount) × tax percentage, rounded.
4. **Line total** = subtotal − discount + tax.
5. **Grand total** = sum of the rounded line totals.

Rounding uses decimal arithmetic and half-up rounding. Currency precision follows `Intl.NumberFormat` (for example, two decimal places for USD, zero for JPY, three for KWD). Custom nonstandard codes use two decimal places. Unit prices can contain up to four decimal places. Discounts and tax rates range from 0 to 100%; negative values are not supported. Quantity is limited to 10,000 and unit price to 1,000,000 per line, with a maximum of 500 lines.

The dashboard includes all statuses in total quoted value and groups currencies separately. No exchange-rate conversion is performed. This tool does not calculate jurisdiction-specific tax rules.

## Import / Export

Open **Settings → Data & backups**.

- **Export Data** downloads a complete `.backup.json` file.
- **Import Data** validates the version, fields, dates, IDs, numbers, and line items before displaying a replacement confirmation.
- Imports replace the workspace, including business settings and preferences. They do not merge records. Export your current workspace first if you need to keep it.
- Unsupported or invalid files leave the current data unchanged. Imports are limited to 15 MB; the browser's localStorage quota may be smaller.

Backups may contain information entered by you. Store them privately and do not commit them to the public repository. The `backups/` directory and `*.backup.json` files are ignored.

## Printing / PDF

1. Save a quotation and open its preview.
2. Choose **Classic** or **Modern**.
3. Select **Print Quotation**.
4. Choose a printer or the browser's **Save as PDF** destination.
5. Use A4 paper and disable browser headers and footers. Enable background graphics to retain the Modern template's table shading.

Print styles hide navigation, controls, and notifications. Table headers repeat on multipage documents where supported. Extremely long text can span pages; final pagination depends on your browser and printer settings. PDF export uses the browser and does not call a remote service.

## Project Structure

```text
public/                 Favicon and static assets
src/
  components/           Reusable UI, item editor, totals, document, data tools
  pages/                Dashboard, list, editor, preview, settings
  lib/
    calculations.ts     Decimal arithmetic and currency formatting
    quotations.ts       Numbering, date, and quotation helpers
    storage.ts          Persistence and backup validation
  types.ts              Schemas and inferred TypeScript types
  store.tsx             Application state and save operations
  main.tsx              Routes and application entry
  styles.css            Responsive interface and print templates
tests/
  core.test.ts          Calculation, numbering, validation, storage tests
  e2e/                  Browser workflow tests
.github/workflows/      Continuous integration
```

## Customization

Use Settings for business details, a logo, currency, tax, default terms, and the document template. Notes and terms remain editable on each quotation. Quote numbers can be edited and must remain unique.

Change design tokens and document styles in `src/styles.css`. Calculation rules live in `src/lib/calculations.ts`; update their tests when changing behavior. If changing the data format, implement an explicit migration and preserve existing backups rather than silently resetting storage.

## Deployment

Run `pnpm run build` and serve only the contents of `dist/` from any static hosting provider or local static web server. Hash routing and relative asset paths allow deployment at the domain root or in a subdirectory without application route rewrites.

For GitHub Pages, build with GitHub Actions and upload `dist/` using the official Pages deployment actions, or publish the built assets using your preferred static deployment workflow. No environment variables, credentials, or backend services are needed by the application.

Use HTTPS for production. Service workers require a secure context (HTTPS or localhost). After the first successful production load and cache installation, the application can reopen offline. Development mode does not provide this offline cache. Browser storage and cache limits still apply.

## Privacy

The application does not include analytics, tracking, remote fonts, external image requests, or application API calls. Business details, logos, and customer records remain in browser storage unless you explicitly export or print them. A hosting provider can still receive normal requests for static assets.

The source contains generic labels and fictional fixtures only. The repository excludes local environment files, personal editor configuration, dependencies, build artifacts, browser reports, and backups. The initial commit uses a generic project contributor identity. GitHub publishes repositories under the authenticated account; that account association is separate from the source code and cannot be made anonymous by this application.

## License

MIT. See [LICENSE](LICENSE).
