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
6. **Communications remains protected.** `app.js` owns `little-phone-communications-v1`; current startup migration filters contacts to KK and later legacy names. This is destructive and must not be touched until the requested import/export/restore, unknown-field, group, non-KK and legacy compatibility tests exist.

## Verified ownership and storage surfaces

| Surface | Current owner / implementation | Backup status |
|---|---|---|
| Main shell domains | Domain scripts and `app.js`; mostly direct localStorage keys | Included only when key matches Settings prefix regex |
| Communications | `app.js`; read-only consumers use `comm-read-contract.js` | Key included; migration remains destructive/protected |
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

## Safety gates before implementation

1. Add failing-first backup round-trip tests for every confirmed omitted storage surface, including IndexedDB Blob bytes and standalone widget raw values.
2. Define a versioned representation for binary records and a deterministic storage-source contract. Do not silently stringify Blob data or claim an adapter is captured when its owner is inaccessible.
3. Make import fail closed on malformed envelope/unsupported version/invalid key-value representation; preserve unknown domain fields by validating only required invariants and retaining the full original object.
4. Test full restore and rollback across localStorage plus IndexedDB. If atomic rollback cannot be guaranteed, report exactly which stores/keys remain changed and retain the source backup.
5. Only after these contracts pass should the exporter/importer be changed. Communications filtering removal is a separate later batch and remains prohibited in this batch.

## Explicit non-goals in this batch

- No communications code or KK-only migration change.
- No reset, normalization, key rename, schema rewrite, or deletion of persisted data.
- No assumption that all `rain.storage` adapters share the same backing store.
- No claim that current 41 browser tests establish complete backup/restore safety.
