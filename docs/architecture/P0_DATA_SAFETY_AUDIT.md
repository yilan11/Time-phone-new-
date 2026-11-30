# P0 persisted-data safety audit

> Read-only source audit: 2026-11-30  
> Repository: `yilan11/Time-phone-new-`  
> Branch: `architecture/agent-onboarding-2026-11-30`  
> Audited head before this report: `b761b1b4ba0ed647b2cedf59a29752e5691e6896`  
> Scope: persistence owners, storage adapters, Settings backup export/import, and rollback paths. No runtime or user-data changes were made.

## Executive findings

1. **The current Settings backup is not a full-device backup.** `settings.js` enumerates only same-origin `localStorage` keys matching `/^(little-phone|snowfall|snow-|calendar|gomoku|tarot|wallet|music|profiles|notes)/i`. It cannot capture IndexedDB records or arbitrary standalone/widget namespaces.
2. **Confirmed omissions:** `rain_theater_studio_v1`, `theater_theme`, photo/polaroid/collage widget keys (`pw*`, `pl*`, `dc*`), note/vertical-text/weekly-widget keys (`ntText`, `nw*`, `wkTitle`, `wkDone-*`), and IndexedDB `snowfall-calendar-photo-v1/images/background` (Blob).
3. **Adapter boundary is not one global store.** Calendar and Tarot optionally use `window.rain.storage` before localStorage fallback; Theater defines a page-local `window.rain.storage` backed by its own page localStorage. The adapter's backing store and origin/host relationship must be verified per entrypoint before claiming it is included by the Settings exporter.
4. **Import is an opaque multi-key restore, not a schema-aware restore.** It checks app identity and a data object, filters keys through the prefix regex and string values, snapshots destinations, writes sequentially, and compensates in reverse order on failure. It does not validate every domain schema or explicitly reject unsupported backup versions. Unknown serialized fields survive only because values are copied opaquely; this is not a deliberate compatibility validator.
5. **Rollback is best-effort, not transactional.** Existing tests prove successful rollback after a partial write and explicit reporting if rollback itself fails. When rollback fails, the UI reports affected keys, but the device can remain in a mixed state and needs a recovery procedure.
6. **Communications remains a high-risk compatibility boundary, but the destructive startup filters are no longer active.** Commit `b1f37fb` removed KK-only filtering and hard-coded legacy-name deletion after a failing-first fixture demonstrated the loss. The passing synthetic browser contract verifies preservation of non-KK contacts, groups, profile associations, historical messages, unknown fields, and subsequent normal save. Backup/restore and broader source-format compatibility remain open.

## Verified ownership and storage surfaces

| Surface | Current owner / implementation | Backup status |
|---|---|---|
| Main shell domains | Domain scripts and `app.js`; mostly direct localStorage keys | Included only when key matches Settings prefix regex |
| Communications | `app.js`; read-only consumers use `comm-read-contract.js` | Key included; startup preserves contacts under the tested legacy fixture; backup restore remains a privileged cross-domain write path |
| Calendar events/preferences/reminder | `calendar.html` and `calendar-snow.html`; optional `window.rain.storage` plus localStorage fallback | localStorage copy included; adapter-only value not proven covered |
| Calendar photo | `calendar.html`; IndexedDB database `snowfall-calendar-photo-v1`, store `images`, key `background` | Not included |
| Tarot | `tarot.html`; optional `RAIN.storage` then localStorage | localStorage values included; adapter-only value not proven covered |
| Theater studio/theme | `theater.html`; page-local `window.rain.storage` backed by localStorage | Not included (`rain_theater_studio_v1`, `theater_theme`) |
| Standalone widgets | Each widget owns raw localStorage keys; photo runtime is shared only for mechanics | Not included for `pw*`, `pl*`, `dc*`, `ntText`, `nw*`, `wk*` |
| Error log | `settings.js` | Intentionally excluded |

## Import/restore behavior observed

- Backup envelope currently emits `{app:'雪落机', version:1, exportedAt, includesKeys, data}`.
- Default export strips recognized API/MCP/preset/music secrets. Keyless import attempts to preserve matching secrets already on the device.
- Import accepts any present `version` value (including absent/unknown) so long as app/data checks pass; it silently ignores non-allowlisted keys and non-string values.
- Destination snapshots are captured before writes. Completed writes are rolled back in reverse order after a write failure.
- A rollback failure is reported with exact failed key names; successful rollback is not claimed when any rollback write fails.
- Per-domain schema validation and historical-version policy are absent.

## First-batch test evidence

- Existing backup contracts cover default secret redaction, preservation of local secrets during keyless import, invalid app-envelope rejection, partial-write rollback, and rollback-failure reporting.
- Existing browser storage contracts cover multiple domain fixtures, calendar adapter/localStorage reminder dual-write behavior, and retention of the calendar photo IndexedDB Blob in the browser. They do **not** prove that Settings backup exports or restores those adapter/IndexedDB/widget records.
- Last verified GitHub Actions on the audited head: Architecture checks run `46296981114` succeeded; Browser smoke run `46296981116` succeeded with **41/41** Playwright tests. Job logs were inspected. These are baseline results, not proof of full backup coverage.

## Implemented safety behavior — 2026-11-30

1. Settings export now includes the standalone widget key families used by the repository: `pw*`, `pl*`, `dc*`, `ntText`, `nw*`, and `wk*`. This covers their saved image data URLs, captions, notes, vertical text, and weekly check-ins.
2. Theater studio state (`rain_theater_studio_v1`) and theme (`theater_theme`) are localStorage-backed on the theater page. Startup and save paths keep the same-origin backup-visible representation current; the theme remains JSON-serialized for compatibility.
3. Calendar photo data is read from IndexedDB database `snowfall-calendar-photo-v1`, store `images`, key `background`. The version-1 envelope adds optional `calendarPhoto: { type, dataUrl }` (or null), encoding the original Blob bytes as base64 without re-encoding the image.
4. Import fails closed for wrong app identity, unsupported versions, malformed envelope shapes, non-string values under recognized application keys, and malformed/unsupported photo payloads. Legacy version-1 backups without `calendarPhoto` remain accepted and leave the current photo untouched.
5. Before writes, import snapshots all destination localStorage values and (when the photo field is present) the existing photo Blob. If a write fails, it compensates in reverse order for localStorage and restores/deletes the IndexedDB photo to its previous state. If compensation itself fails, the status names the exact localStorage key or photo record. This is intentionally best-effort compensation, not a cross-store atomic transaction.
6. Existing default secret redaction and keyless secret preservation remain unchanged. Unknown fields inside serialized domain values are copied opaquely, not normalized or discarded.

## Verification

- Added three Playwright contracts for widget/theater/Blob byte-for-byte export-import round-trip, malformed/unsupported backup rejection, and cross-store compensation after a simulated IndexedDB write failure.
- Existing contracts continue to cover secret redaction, secret preservation, invalid top-level backups, localStorage rollback, and explicit rollback-failure reporting.
- Final browser smoke run `46388582879`: **44/44 passed**. Job log inspected; runtime `1.1m`.
- Final architecture check run `46388582907`: **Success**. Job log inspected.
- No cross-database atomic transaction framework was introduced. No communications filtering or persisted communications data was changed.

## Explicit non-goals in this batch

- No communications code or KK-only migration change.
- No reset, normalization, key rename, schema rewrite, or deletion of persisted data.
- No assumption that all `rain.storage` adapters share the same backing store.
- No claim that current 41 browser tests establish complete backup/restore safety.


## Communications backup contract checkpoint — 2026-11-30

- Added browser coverage for Settings backup export/import of `little-phone-communications-v1`.
- Verified with synthetic fixtures that the serialized payload retains non-KK contacts, group records and member lists, historical chat messages, legacy message fields/attachments, and unknown fields at root/contact/profile/message levels.
- Verified compensating rollback when the communications key is written but a later domain write fails: the previous communications JSON is restored exactly.
- The test fixture includes `kkOnlyMigrated: true` and uses non-legacy display names. This is intentional: it tests the backup boundary while leaving the existing startup filter untouched. It does not establish safety for an unmarked legacy payload that enters the still-destructive first-run migration.
- Browser CI: `46392846971` and `46392858452`, both **46/46 passed**. Architecture CI: `46392846750` and `46392858373`, both **Success**. Job logs inspected.
- No runtime code, communications records, migration marker, KK-only filter, or `main` branch changed. PR #1 remains Draft.
- Open safety boundary: the existing `app.js` startup migration still filters contacts. Before any removal is considered, separate tests must cover unmarked historical payloads, legacy aliases, profile-linked records, arbitrary import sources, and recovery when the first migration write fails. This checkpoint does not authorize migration or filter removal.


## First-run migration write-failure contract — 2026-11-30

- Added a browser fault-injection test with an unmarked legacy communications payload. When the startup migration's first communications-key write throws a simulated quota error, the original serialized payload remains unchanged in persistent localStorage.
- Fixture includes legacy KK and external non-KK records, old messages, profile extensions, and unknown fields. The assertion is intentionally limited to persistent storage after the failed write; it does not imply the in-memory startup state is safe, nor that a later successful save preserves the filtered records.
- Browser CI: `46396641909` (push) and `46396650875` (PR), both **47/47 passed**. Architecture CI: `46396641873` and `46396650074`, both **Success**. Job logs inspected.
- No runtime code, persisted user data, KK-only filter, or `main` branch changed. PR #1 remains Draft.
- Known limitation: a successful first-run migration still filters non-KK records. This test only protects against the immediate failed-write case; it does not solve the destructive migration path.


## Follow-up write guard after failed first-run migration — 2026-11-30

- Extended the communications backup round-trip fixture to include the contact-to-profile association fields `profileId` and `commId`; both are asserted after export and restore.
- Added a regression test that injects a one-time failure on the first startup write to `little-phone-communications-v1`, then allows later writes. It explicitly calls the normal `window.commPersist()` path and asserts that the original legacy JSON remains byte-for-byte unchanged.
- The test-only commit reproduced the defect: the browser suite reported 46 passed and 1 failed because the later save persisted the already-filtered in-memory contacts.
- Updated `app.js` so a failed initial communications-key write sets a page-session persistence guard. Subsequent `commPersist()` calls return without writing and show one protection warning. The unrelated main-shell state write is handled separately so its failure does not incorrectly block communications persistence.
- Final CI on commit `dd490f36bfd4b3cf9fabcd5cce5d8f2c3b773146`: Browser smoke run `46399396209` passed **47/47**; Architecture checks run `46399396235` succeeded. Both job logs were inspected.
- No KK-only filter or legacy-name filter was removed. No migration semantics were changed. No real user data was read, migrated, deleted, or overwritten; all fault injection used synthetic browser fixtures.
- Remaining boundary: a successful first-run migration still filters non-KK records. This guard only prevents a later same-session save from overwriting the original payload after the initial migration write itself failed. It does not make successful legacy migration non-destructive, and it does not restore filtered records into the current in-memory UI.


## Preserve all contacts during legacy startup migration — 2026-11-30

- Added a failing-first regression fixture for an unmarked legacy communications payload containing the KK contact, the historical `ayao` / 阿遥 default contact, an external-platform character, a profile-linked contact (`profileId` / `commId`), a group chat, historical messages, and unknown fields at root/contact/message/profile levels.
- The test-only commit `1a2b52060fe5a665fbcb3594586b32bad05e40f5` failed exactly at the expected assertion: startup retained only `kk` and dropped `ayao`, the external character, and the group. The browser log was inspected.
- Updated `app.js`: the legacy startup migration now sets the historical `kkOnlyMigrated` compatibility marker without filtering contacts by ID or display name. Removed both the first-run KK-only filtering and the subsequent hard-coded removal of `ayao` / 阿遥 / 阿瑶. Existing behavior that inserts a default KK helper when one is absent remains unchanged; it does not replace or remove imported contacts.
- The new regression test verifies all contact IDs, group membership and metadata, profile associations, old messages, unknown fields, and a subsequent normal `commPersist()` save.
- Final commit `b1f37fb26c10bfaee00f1fa693d57bbe2a5f2251`: Browser push run `46404740677` **48/48 passed**; Browser PR run `46404731120` succeeded; Architecture push run `46404740724` and PR run `46404731092` both succeeded. Browser and architecture job logs were inspected.
- This is a runtime behavior change, but it only stops destructive contact filtering. It does not delete records or reset storage. All validation uses synthetic browser fixtures; no real user communications data was accessed or modified.
- Remaining risks for later batches: verify arbitrary backup imports and restore paths across older schemas, duplicate/invalid IDs, profile record referential integrity, and every communications write entry point. The migration marker is retained for backward compatibility and no longer grants permission to filter.


## Current status correction — 2026-11-30

The historical checkpoints below retain their original wording as dated evidence; they are not the current runtime status. Commit `b1f37fb26c10bfaee00f1fa693d57bbe2a5f2251` removed the KK-only and legacy-name filters. Current `app.js` retains the old `kkOnlyMigrated` marker for compatibility, does not discard contacts, and adds the default KK helper only if absent. Browser CI passed 48/48 on the unmarked legacy preservation fixture, and the architecture check passed. No real user data was accessed or changed. Remaining communications work concerns full backup/restore validation, all import sources, referential integrity, and failure recovery—not removal of the already-removed filter.
