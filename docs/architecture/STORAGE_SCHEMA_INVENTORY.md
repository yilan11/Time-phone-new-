# Storage Schema & Migration Inventory

> Audit baseline: 2026-11-30  
> Original branch: `integration/safe-adoptions-2026-11-30`; communications/API and photo-widget ownership reconciled against main `b26957f2` on 2026-12-03. Other rows remain first-pass evidence; re-audit after PR #48 before changing contracts.  
> Purpose: establish the current persisted-data contract before schema normalization or migration work. This document is an evidence-based inventory, not permission to rewrite data.

## Standalone app backup policy

塔罗页面和备份共用 apps/tarot/record.js。五个历史键的格式沿用原约定。

index.html 的 publicAppRecords JSON 清单 登记无凭据的 snowfall-app-timetable-v1 和 snowfall-app-notes-demo-v1，两者沿用原校验。未登记的 snowfall-app-* 对象或数组仅允许明确包含密钥时原样导出，非法值两种模式均拒绝。未识别的 SECRET 后缀默认停止导出。既有 v1 导入维持原规则。

## 1. Scope and evidence rules

This inventory covers repository-owned browser persistence found in the main shell scripts, standalone HTML applications, widget documents, and embedded storage adapters. It distinguishes:

- **Owner**: the module/page that normally interprets and writes a key.
- **Representation**: JSON object/array, scalar string, raw text, or IndexedDB record.
- **Schema status**: explicit version, implicit/versionless, or dynamic key.
- **Migration behavior**: transformations performed during load/startup, not merely the current shape.
- **Backup coverage**: whether the current Settings backup exporter includes the key.

A versionless schema is not automatically safe to migrate. Do not add a `version` field, rename keys, merge namespaces, or delete legacy data until compatibility fixtures and an explicit migration/rollback contract exist.

The communications runtime and its persisted data remain a high-risk compatibility boundary. The destructive KK-only and legacy-name startup filters were removed in commit `b1f37fb26c10bfaee00f1fa693d57bbe2a5f2251`; current startup preserves imported contacts and adds a default KK helper only when absent. Any further communications migration or schema change still requires explicit compatibility tests and review.

## 2. Main shell storage domains

| Domain | Key(s) | Owner / write path | Current representation and validation | Version / migration status | Settings backup |
|---|---|---|---|---|---|
| Demo chat/feed | `little-phone-demo-v1` | `app.js` | Object: `messages[]`, `posts[]`, `notices[]`; boot checks all three are arrays, otherwise uses defaults | No schema version; invalid shape falls back in memory. If communications storage is unreadable, both communications persistence and the coupled legacy snapshot write are blocked; otherwise boot synchronizes KK messages and writes this key | Included |
| Main text API | `little-phone-api-v1` | `app.js` owns normal save/clear and exposes `snowfallApiConfig.restoreRaw()` for privileged backup restore; `settings.js` delegates import and rollback through that owner API | Object: `enabled`, `base`, `model`, `key`, `remember`; stored key is blank when remember is false | No schema version; explicit remember-key behavior covered by browser contract. Restore is a cross-domain privileged write | Included; key redacted unless credentials are included |
| Encounter/story | `little-phone-encounter-v1` | `app.js` | Object: `config` with `title/persona/world/opening`, `messages[]`, `demoStep` | No schema version; loader accepts only required string config fields and message array; otherwise default in memory | Included |
| Communications | `little-phone-communications-v1`; `little-phone-communications-v1-legacy-backup`; IndexedDB `snowfall-comm-v1` / `kv` / `comm` | `app.js` lifecycle; `comm-idb.js` I/O and snapshot helpers; read-only consumers use `comm-read-contract.js` | Full object in IndexedDB `{savedAt, comm}`; localStorage full legacy/fallback object or `lightSnapshot:{v:1,perContact,savedAt}` with recent messages | PR #52 adopted: first migration writes and reads back full history before light snapshot; legacy raw backup is best-effort and only created if absent. Snapshot defaults to 60 messages/contact and 1.5 MB target; image stripping and reduction down to 10 may occur. If history cannot load from an existing light snapshot, persistence is blocked. Existing contact/schema safeguards remain protected. | Included under original key; settings delegates to `snowfallCommStore.exportRaw()`/`restoreRaw()`; protected-state export can return local raw rather than full history |
| Desktop layout | `snowfall-desktop-layout-v4`; legacy `snowfall-desktop-layout-v3` | `desktop.js` | V4 object: `version:4`, `pages`, `current`, `items`, `widgets`; strict structural/range checks | Explicit V3→V4 migration in `migrateV3`; retired widget records are cleaned during load; migration/cleanup persists V4 | Included |
| New desktop widget settings | `snowfall-inswidgets-v1` | `widgets-ins.js` | Object with `todo[]` and `polaroid{img,cap}`; currently shallow-merges saved object over defaults | No schema version or deep validation | Included |
| Theme / appearance | `little-phone-beauty-v1` | `theme.js` | Object: title/subtitle/background/color/size/wallpaper/global CSS/apps; bounded image data, CSS allowlists and app-ID validation | No schema version; load normalizes values in memory; explicit save writes normalized canonical shape; failed theme-file import restores the original string or removes the key if originally absent | Included; preflight uses theme owner raw-record acceptance (no UI normalization) |
| Theme parts | `snowfall-desktop-parts-v1`, `snowfall-comm-parts-v1`, `snowfall-encounter-parts-v1` | `theme-parts.js` | Per-surface object keyed by registered part IDs; values are CSS declaration strings; background image may be stored as data URL | No schema version; per-part CSS parsing on application; no key migration | Included; owner raw-record validation, unknown fields preserved |
| Theme sets | `snowfall-theme-sets-v1` | `theme-parts.js` | Object with `desk[]`, `comm[]`, `enc[]`; each set has `name`, `data`, `at`; max 30 per surface | No schema version; imported theme files separately declare `type:xueluo-theme`, `version:1` | Included; owner raw-record validation, unknown fields preserved |
| Character memory | `snowfall-memory-v1` | `memory.js` | Object: `roles{}`, `settings{auto,every}`; per-role core, mems, bookmark, events and summary timestamp | No schema version; load shallow-merges settings and lazily fills missing role fields via `R(id)` | Included |
| Character profiles | `snowfall-char-profiles-v1` | `profiles.js` | Array of records with `id/name/gender/setting/image/updatedAt/commId/refs/face` and optional imported metadata | No schema version; rejects malformed top-level records and blocks writes; backfills invalid/missing `commId` and persists. Browser contracts cover backfill idempotency and preservation of linked communications `profileId`, messages, and unknown fields | Included |
| Masks | `snowfall-masks-v1` | `masks.js` | Object: `current`, `list[]`; records include identity, avatar, description, fields, refs and face reference | No schema version; `ensure()` creates a default mask if list empty and normalizes current selection; syncs active mask identity/avatar with communications profile | Included |
| Worldbook | `snowfall-worldbook-v1` | `worldbook.js` | Object: `books[]`; books contain scope, roles, enabled and entries; entries contain title/content/mode/keys/enabled/order | No schema version; accepts when `books` is an array; import supports app JSON and Tavern-style JSON | Included |
| Wardrobe | `snowfall-wardrobe-v1` | `wardrobe.js` | Object: `items[]`, `cats[]`; categories receive default `owner:'char'` and `roles:[]` when missing | No schema version; accepts valid items array and normalizes category defaults in memory | Included |
| Virtual wallet | `snowfall-wallet-v1` | `wallet.js` | Versioned object: `version:1`, integer-cent `balance`, `hidden`, `transactions[]`, `cards[]` | Explicit v1 validator; unsupported/malformed value falls back to default in memory and is not rewritten until a successful operation | Included |
| Gomoku | `snowfall-gomoku-v1` | `gomoku.js` | Array of integer board-cell indices, capped at 225; load replays valid unique moves and stops at the first invalid/repeated/out-of-range or terminal move | No schema version; malformed tail is ignored in memory; save occurs on user moves | Included |
| CSS presets | `snowfall-css-presets-v1` | `css-presets.js` | Object grouped by preset kind; each group contains named CSS preset records | No schema version; read helper accepts object else empty; explicit save | Included |
| Music | `snowfall-music-v1` | `music.js` | Object: `api`, `cookie`, `user`, `queue[]`, `index`; queue capped at 300 and entries filtered by numeric ID | No schema version; values are normalized in memory; save occurs on user operations | Included; cookie stripped unless credentials included |
| MCP configuration | `snowfall-mcp-v1` | `mcp.js` | Object: `servers[]`, `proxy`; server records include id/name/slug/enabled/url/token/proxy | No schema version; accepts servers array and fills default proxy if absent | Included; token and URL query credentials redacted by default |
| Time settings | `snowfall-time-v1` | `settings.js` | Object: `aware`, `custom`, `flow`, `setAt` | No schema version; read helper applies defaults and runtime time fallback | Included |
| Status-bar settings | `snowfall-statusbar-v1` | `settings.js` (adopted `snowStatusBar.isShown()` read-only consumer API) | Object: `show:boolean` | No schema version; default show=true | Included |
| Provider preference | `snowfall-text-provider-v1` | `settings.js` | JSON string scalar naming the selected text provider | No schema version | Included |
| API providers | `snowfall-sub-api-v1`, `snowfall-image-api-v1`, `snowfall-voice-api-v1` | `settings.js` | Object with provider/base/key/model and optional voice | No schema version; form validation on save | Included; keys redacted unless credentials included |
| API presets | `snowfall-api-presets-v1` | `settings.js` | Object grouped by `text/sub/image/voice`; each array stores provider/base/key/model/name and optional voice; max 20 per group | No schema version; save de-duplicates by name | Included; preset keys redacted by default |
| Error log | `snowfall-errorlog-v1` | `settings.js` | Array of `{t,kind,text}`, capped at 200 entries and 800 chars per message | No schema version; malformed log reads as empty; deliberately excluded from backup | Excluded intentionally |

通讯联系人可选的 `replySettings` 包含布尔值 `auto` 与整数秒数 `seconds`（1–86400）。缺失时界面使用关闭和 5 秒。该字段随原有通讯快照、IndexedDB 全量记录与备份保存，由 `app.js` 独占正常写入。

## 3. Standalone HTML application storage

| Domain | Key(s) | Owner | Representation / current contract | Version / migration | Settings backup |
|---|---|---|---|---|---|
| Schedule (课程表) | `snowfall-app-timetable-v1` | `schedule.js` | Object: `version:1`, `courses[]` ({id,name,day 0–6,period,periodEnd?,room,note,color, optional start/end}), `settings` (7 arrays of {start,end} HH:MM, 1–20 each), `prefs.theme`, `prefs.bgGrid` (inside the grid: `default` sky image/`custom`/`none`, default `default`), `prefs.bgPage` (outside page: `default`/`custom`/`none`, default `none`; legacy `prefs.bg: custom` read as page custom), `updatedAt`; `prefs.bgAll` (`default`/`custom`/`none`) + `prefs.bgAllKey` (IndexedDB record used, `background` or legacy `grid`) — one background for the whole page since 2026-12-02; older `prefs.bgGrid`/`prefs.bgPage` are kept untouched and only used to derive the first display when `bgAll` is absent. Read-only consumer: `schedule-widget.js` (desktop 课程表 widget, never writes); unknown fields kept on save. Custom background image Blob lives in IndexedDB `snowfall-schedule-bg-v1` (store `images`, records `grid` and `background` (page), **not included** in settings backup) | Explicit v1 validation; malformed or newer-version data is preserved and saving disabled (copy-raw button). Legacy `timetable.v1` (original standalone page) is imported read-only only when the v1 key is absent and is never written | Included (key begins with `snowfall`) |
| Calendar events | `schedule.calendar.v1` | `apps/calendar/runtime.js`; pure acceptance in `apps/calendar/record.js` | Array of non-array objects with nonempty string `id`, valid local-calendar `YYYY-MM-DD` date (year 0001–9999), string `title`, absent/null/string `note`, absent or finite numeric `createdAt` | Versionless; damaged values block normal writes; unknown fields allowed by predicate | Included; owner predicate in backup preflight |
| Calendar preferences | `schedule.calendar.preferences.v1` | `apps/calendar/runtime.js`; pure acceptance in `apps/calendar/record.js` | Non-array object; absent or numeric `version:1`, optional string `caption`, absent/null/empty/valid date `manualDate`; optional non-array `decorations` map with valid date keys and objects (optional string emoji/note, null or 6-digit hex color, boolean bold/dot) | Versionless legacy accepted; runtime normalization and UI limits are separate from raw restore acceptance; unknown fields allowed | Included; owner predicate in backup preflight |
| Calendar reminder marker | `schedule.reminded.date` | `apps/calendar/runtime.js`; pure acceptance in `apps/calendar/record.js` | Empty string or valid local-calendar `YYYY-MM-DD` | No version; reads adapter then localStorage; attempts separate writes (dual-write seam) | Included; owner predicate in backup preflight |
| Calendar photo background | IndexedDB `snowfall-calendar-photo-v1`, store `images`, key `background` | `apps/calendar/photo-store.js`; `calendar.html` normal UI, settings privileged restore | Blob with accepted MIME and size; `readRaw()` returns `{present,value}` including malformed stored values | DB v1 unchanged; normal save validates Blob type/size; raw compensation preserves presence and exact value | Included as top-level `calendarPhoto` in backup v1; malformed stored value blocks export |
| Tarot history | `tarot_history_v1` | `tarot.html` | Array of draw records; newest first, capped at 30; includes timestamp, spread, question and card positions | No schema version | Included |
| Tarot daily draw | `tarot_daily_v1` | `tarot.html` | Object: `date`, card `key`, `rev` | No schema version | Included |
| Tarot flip mode | `tarot_flip_v1` | `tarot.html` | Scalar string: `auto` or `manual` | No schema version | Included |
| Tarot custom spreads | `tarot_spreads_v1` | `tarot.html` | Array of custom spread records with id/name/positions | No schema version | Included |
| Tarot interpretation | `tarot_interp_v1` | `tarot.html` | Object: `mode`, `name`, `persona`, `charVer`, `charStyle` | No schema version | Included |
| Theater selected character | `snowfall-theater-char-v1` | `theater.html` | Scalar character ID | No schema version | Included (key begins with `snowfall`) |
| Theater studio | `rain_theater_studio_v1` | `theater.html` via page-local `window.rain.storage`; Settings backup includes its raw localStorage mirror | Object containing files, categories, history, running, kkChats, preferences, avatars and recent material | No schema version. Startup converts interrupted `running[]` entries to failed history, caps `kkChats` to last 2, purges legacy code-like material and seeds initial material | Included by explicit backup allow-pattern |
| Theater theme | `theater_theme` | `theater.html`; Settings backup includes its raw localStorage mirror | Scalar `light` / `dark`, read through page-local storage adapter | No schema version | Included by explicit backup allow-pattern |
| Notes demo | `snowfall-app-notes-demo-v1` | `notes-demo.js` | Object: `version:1`, `title`, `body`, `updatedAt`; title ≤120, body ≤50000 | Explicit v1 validation; malformed data is preserved and saving disabled | Included |

## 4. Standalone widget storage

| Widget | Key(s) | Owner | Representation | Version / notes | Settings backup |
|---|---|---|---|---|---|
| Photo widget | `pwImg1`, `pwImg2`, `pwName1`, `pwName2` | `widgets/photo-widget-runtime.js` (page-specific variant) | Raw text values and image data URLs | Distinct legacy keys; shared mechanics; no schema change | Included (verified round-trip at candidate baseline) |
| Polaroid widget | `plImg1`, `plImg2`, `plTxt` | `widgets/photo-widget-runtime.js` (page-specific variant) | Raw text values and image data URLs | Distinct legacy keys; shared mechanics; no schema change | Included (verified round-trip at candidate baseline) |
| Photo collage widget | `dcImg1`, `dcImg2` | `widgets/photo-widget-runtime.js` (page-specific variant) | Image data URLs | Distinct legacy keys; shared mechanics; no schema change | Included (verified round-trip at candidate baseline) |
| Note widget | `ntText` | `nt.html` | Raw text | No version | Included by current allow-pattern; restore preflight applies |
| Vertical text panel | `nwText`, `nwColor` | `nw.html` | Raw text and CSS hex color | No version | Included by current allow-pattern; restore preflight applies |
| Weekly check-in | `wkTitle`, dynamic `wkDone-YYYY-M-D` | `wk.html` | Raw title text; seven-character `0/1` completion string keyed by Monday date | Dynamic per-week namespace; old week keys are not automatically pruned | Included by current allow-pattern; restore preflight applies |
| Link card | none found | `lc.html` | No direct localStorage access | No persistence contract currently identified | N/A |

## 5. Storage adapters and ownership seams

1. **Calendar adapter:** both calendar variants prefer optional `window.rain.storage.get/set`, then fall back to localStorage. The reminder marker attempts adapter and localStorage writes separately. The intended host synchronization semantics are not yet defined by a contract.
2. **Tarot adapter:** `tarot.html` prefers `RAIN.storage`, then localStorage. Its adapter is tolerant and swallows write failures; tests must distinguish adapter success from fallback.
3. **Theater adapter:** `theater.html` creates its own `window.rain.storage` backed by that page's localStorage. It is not automatically the same persistence domain as the parent shell.
4. **Backup importer (at `af0939c`):** settings coordinates privileged restore. Preflight validates accepted entries and optional photo payload before writes; user confirmation is required. Snapshot destination localStorage values (null means absent), communications via `snowfallCommStore.exportRaw()` when included, and photo via `snowfallCalendarPhotoStore.readRaw()` when the backup has its own `calendarPhoto` field. The photo snapshot is `{present,value}` (count/get in one readonly transaction), not just a Blob: absent and stored undefined/malformed values are distinct. API apply/rollback delegate to `snowfallApiConfig.restoreRaw()` / `restoreRawForRollback()`; communications uses owner restore; photo save/clear and raw rollback delegate to its store. Other selected keys use generic localStorage writes. Compensation visits recorded writes in reverse and attempts photo restoration when included, reporting failed restorations. It is not atomic across stores or tabs, and does not prove all attempted writes/cached state are coordinated. Per-domain validation is still incomplete.
5. **Backup coverage (at `af0939c`):** the actual settings allow-pattern is `/^(little-phone|snowfall|snow-|calendar|schedule\.|gomoku|tarot|wallet|music|profiles|notes|pw|pl|dc|ntText$|nw|wk|rain_theater_studio_v1$|theater_theme$)/i`. Export scans matching localStorage keys except the error-log key; secrets are stripped by the existing policy unless inclusion is selected. Communications full history is obtained through its owner when available, replacing the local snapshot in data. The v1 envelope retains `app,version,exportedAt,includesKeys,data,calendarPhoto`; valid photo bytes are encoded as a typed data URL and missing photo as null. Invalid stored photo blocks export. Restore: omitted photo field leaves it untouched, null clears it, valid payload replaces it. Matching import entries still require preflight; matching a prefix does not prove domain validity. The pattern includes schedule calendar keys, pw/pl/dc, ntText, nw/wk (including dynamic week keys) and theater mirrors. Legacy `timetable.v1`, timetable IndexedDB background bytes and arbitrary nonmatching keys are not exported by this path; host-only adapter state is not automatically included. Do not silently expand backup scope or change format.
6. **Large binary data:** themes, profiles, masks, wardrobe, music and widgets may contain data URLs inside localStorage JSON. Calendar photo is a Blob in IndexedDB. Storage quota and backup size limits need explicit domain-specific handling.



## 5A. Corrupt / unsupported data recovery behavior (high-risk audit)

The current code does not apply one consistent preservation policy. These are existing behaviors observed in the current source; this inventory does not approve changing them:

| Domain | Read failure / unsupported shape | Startup write behavior | Data-loss risk |
|---|---|---|---|
| Main demo/feed | `app.js` falls back to `initial()` if the stored object is malformed or missing required arrays | If communications storage is unreadable, the coupled legacy snapshot write is blocked; otherwise communications initialization writes the in-memory state back to `little-phone-demo-v1` | **Mitigated for unreadable communications storage; malformed demo/feed shape alone still needs a dedicated preservation policy** |
| Masks | Parse failure leaves the in-memory DB empty; missing/invalid list/current is repaired by `ensure()` | `masks.js` startup calls `ensure()`, which can persist a newly created default mask | **High:** malformed prior mask data can be replaced on boot |
| Theater studio | Adapter/localStorage parse failure leaves default state | Startup seeds missing starter materials and persists the state | **High:** malformed prior theater data can be replaced during startup |
| Profiles | Invalid top-level array/record sets `storageReadable=false` | Writes are blocked | **Protected:** fail-closed behavior already exists |
| Calendar events/preferences | Damaged JSON or invalid shape adds the key to a blocked set | Writes for the damaged key are blocked | **Protected:** fail-closed behavior already exists |
| Notes demo | Invalid schema marks the record unreadable | Autosave is blocked and original raw value remains | **Protected:** fail-closed behavior already exists |
| Desktop layout | Invalid/unsupported layout marks layout unreadable | Persistence is gated by readability | Requires dedicated failure-path contract confirmation |
| Wallet | Invalid or unsupported version falls back to default in memory | No eager write; a later successful wallet operation may write the default-derived state | **Medium/high:** later user action can replace an unsupported wallet record |
| Memory / worldbook / wardrobe / music / MCP | Parse/shape failures generally fall back to empty/default in memory | No common raw-value preservation lock; a later save may replace the original value | **Medium:** domain-specific behavior needs tests and a recovery policy |
| Tarot | Adapter read/parse errors return null; adapter write failures are swallowed before local fallback | Key-specific startup and later user actions can write defaults/updated values | **Medium:** adapter error and fallback behavior need isolated tests |

A consistent fail-closed policy would preserve the exact raw value, block writes to that domain, and require an explicit recovery action (export, repair, or deliberate reset). This changes current user-facing behavior and must be approved before implementation. Do not implement a bulk "reset corrupt data to defaults" migration.


## 6. Migration register

| Migration / normalization | Source → target | Trigger | Risk | Status / guard |
|---|---|---|---|---|
| Desktop layout | `snowfall-desktop-layout-v3` → `snowfall-desktop-layout-v4` | Desktop boot when V3 exists and V4 absent | Medium: layout positions/settings transformed | Existing V3→V4 converter; browser migration contract exists |
| Desktop retired-widget cleanup | V4 retired `letter` widget records → removed | Desktop boot | Low-to-medium: deletes retired widget record | Existing browser contract asserts unrelated widget preservation |
| Profiles commId backfill | Missing/invalid `commId` → generated ID in same array | Profiles boot | Medium: mutates records on startup | Needs dedicated repeatability/idempotency test |
| Masks default/current normalization | Empty list → generated default; invalid current → first mask | Masks boot | Medium: writes on user path/ensure | Needs empty/corrupt fixture tests |
| Communications legacy filter removal | Historical `kkOnlyMigrated` marker retained; no contact filtering; default KK helper added only if absent | `app.js` boot | Prior behavior was destructive; current startup preserves contacts | **Implemented** in `b1f37fb`; synthetic browser fixture covers unmarked legacy contacts, groups, profile links, messages, unknown fields, and subsequent save. Further schema/restore changes remain protected |
| Calendar preference normalization | Preference object → version 1 defaults and filtered decorations | Calendar boot | Low-to-medium; normalized value is saved only on later edit | Needs variant parity and no-overwrite tests |
| Theater interrupted-run recovery | `running[]` → failed history entries, clear running | Theater boot | Medium: rewrites transient jobs/history | Needs isolated fixture test |
| Theater startup cleanup | Trim KK chat history to last 2; purge code-like legacy material; seed starter materials | Theater boot | **High / destructive** for matching legacy content | No cleanup rule changes until preservation tests and product review |
| Wallet validation | Unsupported/invalid version → default in-memory wallet | Wallet boot | High if subsequent user save overwrites unreadable old value | Needs malformed/unsupported version preservation test |
| Music normalization | Filter invalid queue entries, cap queue at 300, clamp index | Music boot | Medium: invalid/overflow entries dropped in memory | Needs fixture coverage before versioning |
| Tarot | No explicit schema migration found | Tarot boot | Medium: adapter swallows failures and stores unversioned values | Add adapter/fallback and schema fixture tests |

## 7. P0 contract-test matrix

| Domain | Existing coverage | Next required contract |
|---|---|---|
| Main API config | `api-config-contract.spec.js` | Backup restore preserves secret semantics; malformed serialized value |
| Backup restore | `backup-contract.spec.js` | Per-domain schema validation; rollback failure recovery |
| Desktop layout | `desktop-layout-storage.spec.js` | V3 migration idempotency and unknown-version preservation |
| Theme | `theme-storage.spec.js` | Full theme envelope roundtrip and malformed data non-overwrite |
| Calendar | `calendar-variants.spec.js`, `storage-domain-contract.spec.js` | Both variants, valid/damaged data preservation, IndexedDB Blob retention, and the adapter + localStorage reminder dual-write contract |
| Notes | `notes-storage.spec.js` | Already covers v1 valid save/reload and malformed preservation |
| Photo widgets | `widget-template-contract.spec.js` | Add nt/nw/wk and exact per-widget key contracts |
| Profiles | None dedicated | commId backfill idempotency and malformed top-level preservation |
| Masks | None dedicated | current/list normalization and malformed fixture non-overwrite |
| Memory | None dedicated | role defaults and preservation of existing role records |
| Worldbook | None dedicated | book/entry envelope preservation and import shape |
| Wardrobe | None dedicated | category default normalization and item preservation |
| Wallet | None dedicated | v1 valid roundtrip and unsupported version no-overwrite |
| Gomoku | None dedicated | valid/invalid move replay and no eager rewrite of malformed tail |
| CSS presets | None dedicated | preset group shape and safe roundtrip |
| Music | None dedicated | queue filtering/cap/index normalization without eager destructive write |
| MCP | None dedicated | server list/default proxy and secret redaction |
| Tarot | None dedicated | all five keys, adapter fallback and malformed JSON |
| Theater | None dedicated | running-job recovery, starter seed idempotency, preservation of user files |
| Communications | Existing read-boundary contract only | Keep protected; any migration tests require explicit product decision |

## 8. Execution constraints

- Do not rename keys or add a new schema version to a versionless domain during inventory work.
- Do not merge calendar variants, widget key namespaces, or adapter stores.
- Do not include currently excluded standalone/widget/IndexedDB data in backups until the user chooses the intended backup scope and compatibility policy.
- Do not alter communications storage schemas or restore semantics without compatibility tests. The KK-only and legacy-name startup filters have already been removed; preserve that behavior.
- For every future migration: fixture old version → assert transformed in-memory state → assert target write → reload/idempotency → simulate write failure → assert source remains recoverable.
- Prefer additive tests and read-only maps first. Destructive cleanup is a separate reviewed step.

### Post-PR #52 review candidates (not verified defects)

- Exercise a light snapshot with stripped message image data, no matching suffix, and a full history longer than the snapshot: `mergeFull()` compares `time`, `text`, `mine` and skips unmatched history. Establish a regression fixture and recovery behavior before any protected runtime change.
- Exercise messages appended before hydration such that live length reaches/exceeds full history length, and backup export in protected state. Verify no older history is silently lost or represented as a complete backup.
- Re-audit cross-store rollback when the communications local key was absent before import; settings currently removes that key directly in that branch. Do not change this protected seam without end-to-end evidence.

## Registration rule for new features

Before adding persistence, record the exact key or dynamic key pattern, owner path, value schema/version, readers and writers, validation/failure behavior, migration/rollback and backup inclusion. Confirm no collision with the broad existing backup prefix matcher; do not assume a new key is included. This inventory is the canonical register; do not add an independent registry for the same facts without an approved migration. Existing shared/legacy exceptions are not authorization for new cross-domain writes. The current static checker only covers selected literal writes; test dynamic keys and backup behavior.

### Timetable integration acceptance gaps

Before #59, `settings.js` included the timetable JSON via prefix matching and generic object validation, not the owner's full v1 validation. `timetable.v1` is a read-only legacy input, not in the current allow-pattern; custom background IndexedDB bytes are excluded. A replacement background Blob is written before the preferences record; a failed localStorage save can leave a changed Blob. These are inherited deployed risks, not a new migration; establish focused failure/restore tests and fixes before any new production release. No backup format change in this baseline candidate.

Timetable candidate update: shared pure record validation extracted from the deployed owner unchanged in acceptance semantics (including versionless data, unknown fields, optional course id); desktop and backup import now reject records the owner rejects, rather than partially displaying or importing them. Export remains raw; no change to background Blob exclusion or cross-store save behavior. Adopted by #59; background Blob exclusion remains.

Background failure-handling adopted by #59: write the selected Blob in an abortable IndexedDB transaction, perform the synchronous preference save from the request success callback, abort on failed preferences; if the transaction aborts after preferences were written, compensate the exact prior localStorage value unless another document has changed it. Surface failed compensation and enter read-only protection. This is not crash-safe cross-store atomicity or cross-tab serialization. Same keys, same legacy records and unchanged backup scope. Regression tests cover old/absent Blob and post-preference IDB abort; see #59 acceptance in PROGRESS.md.

Photo runtime adopted by #61 moves nine established raw keys to one canonical implementation without changing keys, reset order or accepted on-page image syntax. Settings backup predicate remains stricter than page validation; do not silently broaden backup acceptance during migration. Exact ordinary backup round-trip verified at `18b784e`; malformed/noncanonical raw variants, partial reset failure and delayed upload races need separate focused tests if changed. No destructive migration.

Calendar common runtime adopted by #63: existing event/preference/reminder key interpretation and writes move unchanged to `apps/calendar/runtime.js`; both documents load it, with the existing rain adapter and dual-write reminder path preserved. At #63, photo I/O remained in the page; #67 subsequently centralizes it in `apps/calendar/photo-store.js`. Desktop preference read unchanged. No schema change or migration.

Phase 3 calendar record contract adopted by #66: `apps/calendar/record.js` owns pure calendar date/event/preferences/reminder validation; runtime and backup preflight share the existing runtime acceptance rules. Restore accepts owner-valid years 0001–0099 and Unicode/legacy caption strings; UI normalization and edit lengths unchanged. Invalid IDs, createdAt and non-string decoration colors are rejected before any restore write. Raw stored JSON, unknown fields, keys, adapter and backup envelope remain unchanged. No migration, no expanded domain coverage; owner-invalid backups require repair before restore.

Phase 3 photo store adopted by #67: keep database v1/store/record unchanged; one IndexedDB owner returns a presence/value snapshot (count and get in one transaction), validates normal Blob save, clears explicitly, and restores exact structured-clone raw value only for compensation. Invalid stored falsy values now block export/normal replacement rather than being silently treated as missing. Neither the envelope nor valid-photo acceptance changes. Transactions resolve after commit; blocked opens reject. Cross-tab write conflicts remain a separate concern.

`snowfall-reply-mode-v1` 由 `modules/reply-stream/index.js` 读写。可选字段 stream、keepAlive 为布尔值，缺失时分别取 true、false；编辑保留未知字段，异常原值暂停写入。settings 的 v1 备份随已有前缀规则收录此键，导入由所有者 validRecord 预检。

IndexedDB `snowfall-reply-jobs-v1` / `jobs` 归 modules/reply-jobs；普通任务保留 jobId、contactId、createdAt；重新生成任务额外保存本机 replace（contactId、index、time、text 原回复快照），外层 contactId 为 null，避免回滚至只支持追加的客户端时误追加。旧普通任务仍可恢复；旧客户端会安全丢弃未完成的替换任务。replace 不发送到云函数，用于同源恢复。任务不进个人备份。无法保存待取回记录时在 POST 前直连。Cloud Function 的 snowfall-reply-jobs Blob 存回复、状态、所有者摘要及时间，不存密钥或输入消息。完成交付后删除，遗留记录按 24 小时窗口机会性清理。

通讯 IDB 现有 kv/comm wrapper 可选 replacement 恢复元数据（previousRaw、nextRaw、contactId、index、original、entry），仅替换写入时与 full 同一事务存储；普通写清除。启动所有者恢复/阻断不确定状态；不进入个人备份、不新增存储键或改变聊天消息格式。

通讯联系人可选字段 `conversationPreferences`：已知字段 `muted`、`pinned`、`specialCare` 均为布尔值，缺失或非 true 时按关闭显示。由 app.js 通讯 owner 写入；保留未知同级字段，非对象旧值拒绝覆盖，持久化同步失败回滚。沿用现有通讯全量/轻量、备份键和 envelope；无迁移或新增键。

联系人可选 `chatFavorites` 数组，由 app.js 通讯 owner 写入，元素为 `{text,time,savedAt}` 文本快照。保留来源时间与原始文字，去重按当前联系人内的时间及文本，非数组/含不合法记录拒绝覆盖，轻量保存失败时恢复旧数组。沿用通讯快照和个人备份，无新增存储键。引用草稿仅内存 WeakMap，发送为普通文本消息，不更改消息格式。

通讯顶层可选 `chatAlbum`（照片记录 `{id,src,time}`；压缩 JPEG data URL 单张 ≤240000 字符、普通新增累计 ≤1200000 字符）。用户消息可选 `photoId` 引用本机相册记录；`text` 保持 `【图片】`，文字 API 不携带图片。app.js 唯一写入；通讯 full 与 light 都保留顶层相册，消息尾部截断不删除照片字节；同一次通讯同步保存新增照片与引用，失败恢复原状态。沿用现有备份 envelope 和键，未知字段保留；异常相册拒绝覆盖，不自动删除。不新增 DB 或跨存储事务。
