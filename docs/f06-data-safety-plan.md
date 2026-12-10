# F06 — Data safety and recovery

Preliminary review of src/lib/storage.ts, src/components/DataTools.tsx and src/store.tsx at F05 commit 62bf4972cdf7c995ed8efa1755ecf1bc6fae1db0 (workflow update only).

Existing: localStorage version 1, revision check, schema validation, backup size limit, explicit destructive import confirmation, read failure preserves original raw data, storage errors surfaced, no encryption or cloud sync.

Acceptance criteria:
- Clearly explain local-only storage, browser/profile/origin dependence, lack of Labbb recovery, deletion/private browsing risks, backup contents and unencrypted backup handling before purchase and in-app.
- Use Spanish plain-language backup labels and correct singular/plural; do not claim a browser download has completed.
- Test version-1 backups with and without receivedPayments; never silently discard fields or accept unsupported future versions.
- Preserve existing data on invalid import, quota/write failure and canceled restore. Offer explicit pre-restore download; investigate durable previous snapshot with quota handling and clear privacy/deletion behavior before committing to implementation.
- Check cross-tab conflicts, recovery mode revision handling, safe reset and stale preview behavior. Existing revision check is not an atomic cross-tab lock.
- Verify payment decimal precision, bounds and dates consistently in schema and UI; add regression tests.
- Test export/import across browser contexts and retain original raw data on corruption. No production customer data in demos or tests.
- No automatic sync, encrypted backup, server storage or guaranteed recovery claims without explicit implementation and validation.
- F05 licensing and device checks remain independent release gates. No main merge or public commercial release without owner approval.
