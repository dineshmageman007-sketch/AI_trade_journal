# Trading Journal - progress log (READ THIS FIRST when resuming)
Last updated: 2026-12-05 (milestone 2.3 - UI update shared through sync)

## CURRENT STATE
- Merged the PC (Python server + browser) and Android versions into ONE repo with ONE shared UI (`web/index.html`).
- PC is now a Tauri 2 app (WebView2) -> `.msi` built by GitHub Actions on push. Android = WebView shell loading the same `web/` (copied in by gradle `assets.srcDirs`).
- New mobile-first design (phone <=760px): bottom tab bar, large title, pill Real/Paper switch, floating "+" button, each trade is a tappable CARD (tap = expand all fields) instead of a 30-column table. Desktop keeps sidebar + table.
- Sync: private GitHub repo via Contents API, whole-journal last-write-wins with conflict prompt, chart images synced as files. Token only in localStorage `tj_sync`.
- App name is now "AI Trade Journal" (title, window, Android label, msi productName). Internal ids unchanged.
- Examples section REMOVED (norm() sets `examples=[]`; field kept for compatibility).
- Sync is fully automatic, NO prompts: opens -> fetch cloud first (overlay `#syncwait`); edits push after 2 s and when app is hidden. Both-changed conflict: newer `D.mt` wins, loser saved in localStorage `tj_lost` (button "Save replaced copy"). Only real data changes (not D.ui) bump `D.mt`/dirty, via `sigOf()` hash stored in `SY.sig`.
- CHARTS (M1.5): PC stores chart images as real files in `%APPDATA%\com.tradingjournal.desktop\trade charts\` (Rust commands chart_list/chart_read/chart_write, base64 over IPC; user copies the old folder there once). Phone/web keep them in IndexedDB. Presence is tracked in `CHN` (Set of names on this device), `CHB` = lazily created blob URLs. New images keep ORIGINAL bytes and the old naming `<Kind>_<date>_<type>_<market>_<lev>x_open<price>.<ext>` (+`_2`,`_3` if taken). Chart sync is silent like the other data; a trade without a chart / missing image never shows any popup or error. No import button, no chart status UI.
- All app logic (calc, auto simulator, percentiles, instances, etc.) is unchanged from the old files.
- VERIFIED in sandbox: JS syntax, element ids, simulated 2-device sync (push, pull, conflict both ways, charts) with `node tools/check_web.js`.
- NOT verified (no Rust/Android/Windows in sandbox): Tauri/Rust compile + .msi build, Gradle APK build, real GitHub API calls, real look of the new phone layout on a device, WebView2 downloads (Export/Backup). First CI run may need small fixes -> send the Actions log.

## DECISIONS
- PROFILES (M2.0, user request): several people share ONE private repo + ONE token (private friends learning to trade together). Each person has their own profile = own journal. Cloud layout: `p/<name>/journal.json` (one file per person, so friends never overwrite each other); chart images stay in the SHARED `charts/<name>` folder (names carry date/market/price; `RCH` = names already in the cloud, new names get `_2`.. to avoid collisions). Profile name rule: 1-24 chars, letters/digits/space/-/_ (`PRN`). Everyone can VIEW everyone else's journal; viewing is READ-ONLY (`window.__RO`: persist/flushLocal/syncNow are blocked, edit buttons hidden, banner `#robar`, "Back to my journal"). Trust model: anyone with the token could technically edit any file on GitHub; the app only protects against accidents.
- Word used in UI: "Profile" (the word "instances" already means the trade-instance tabs inside a journal).
- No server/cost: sync = private GitHub repo (user already uses GitHub). Alternatives considered: Syncthing (no code, but needs install on both), Google Drive (OAuth setup too heavy).
- PC = Tauri -> .msi (internal id `com.tradingjournal.desktop`, never rename). Android id `com.journal.app` (never rename).
- Old Python server version kept in `legacy/pc-server/` (not part of the build).

## UPDATE PROCEDURE (MANDATORY - follow every time the project is changed)
How the user asks: attach the LATEST progress.zip + progress.md (+ the two rule files) and describe the change. Claude returns a full new progress.zip + progress.md. User then: unzip over the project folder -> `git add -A` -> `git commit -m "msg"` -> `git push`. GitHub Actions builds the new .msi and .apk. Never edit files by hand.

Claude must, for every change:
1. Change ONLY `web/index.html` for UI/logic (shared by PC + phone). Touch `src-tauri/` or `android/` only if native behaviour needs it. Keep the folder structure and file names exactly as in MAP.
2. DATA COMPATIBILITY (protects sync + existing data):
   - Only ADD fields. Never rename, remove or change the meaning of an existing field in D (journal/paper/compound/strategic/auto/split/ui/jspan/examples, trade fields, `charts`). Every new field needs a default applied in `norm()` / the `D.x??=` lines so old data still loads.
   - If a breaking data change is truly unavoidable: raise `SCHEMA` in web/index.html, write a migration in `norm()` for the old version, and tell the user. The app already refuses to pull cloud data with a higher `v` than it knows ("Update this app first"), so an old device can never damage newer data.
   - Never change: localStorage keys `tj_v2` / `tj_sync`, IndexedDB `tj_charts`, cloud file names `p/<profile>/journal.json` + shared `charts/<name>`, data file name `trading_journal_data.json`, app ids (`com.tradingjournal.desktop`, `com.journal.app`).
   - Trade table column ORDER is used by the phone card CSS (see RULES). Add new columns only at the END and update the CSS.
2b. UI-ONLY CHANGES (no rebuild needed): every change to `web/index.html` MUST bump `<meta name="tj-ui" content="N">` (integer, +1). Deliver the changed `index.html` ALONE (user uploads it in More -> Update app) AND the full zip (so the repo stays current). Only bump the native versions (step 3) when src-tauri/ or android/ changed. A rebuilt app only uses an uploaded index.html whose N is >= its own built-in N (older ones are discarded).
3. VERSION BUMP on every release (otherwise the installers will not upgrade in place): `src-tauri/tauri.conf.json` "version", `src-tauri/Cargo.toml` version (same number, e.g. 1.0.1), `android/app/build.gradle` versionCode (+1) and versionName.
4. Run `node tools/check_web.js` (must print "all checks passed"); extend it when sync logic changes. Say what was NOT tested.
5. Update this file (CURRENT STATE, HISTORY, REMAINING WORK) and README/docs if behaviour changed; deliver the full zip.

User-side update steps (also tell the user after each change):
- PC: install the new .msi over the old one (data is kept; it lives in %APPDATA%\com.tradingjournal.desktop).
- Phone: BEFORE updating, open More and check it says "Synced ✓". The APK is signed with a FIXED key committed at `android/app/debug.keystore` (never delete/regenerate it), so a new APK installs over the old one and keeps data. If Android ever says "App not installed", uninstall, install the new APK and reconnect Sync (same repo + token); data returns from the cloud.
- Update one device at a time and let it sync before using the other.

## RULES / DO NOT BREAK
- Never use `<form>`-less changes to the trade table column ORDER: mobile card CSS targets `td:nth-child(n)` (date=2, type=3, market=4, capital=8, lev=13, open=14, close=15, net=27, net%=28, actions=31). If columns change, update the CSS block "v2 design".
- Charts live in IndexedDB (`tj_charts`), data in: Tauri file / Android file / browser localStorage `tj_v2`. Sync token/repo in localStorage `tj_sync` only (never in D).
- The app script is inside `<script id="app" type="text/plain">` and started by the loader (so data can be loaded async first). Keep it that way.
- Sync needs `INTERNET` permission in AndroidManifest (added).

## MAP
- `web/index.html` shared UI + all logic + sync (search "const SYK" for sync, "v2 design" for CSS)
- `src-tauri/` Cargo.toml, tauri.conf.json, src/lib.rs (load_data/save_data/data_path, daily backups), app-icon.png (CI makes .ico via `cargo tauri icon`)
- `android/` Gradle project; MainActivity.java bridge (loadData/saveData/saveFile)
- `.github/workflows/build.yml` builds msi + apk on every push; tags v* -> Release
- `docs/SYNC.md`, `tools/check_web.js`, `legacy/`

## TESTS
- `node tools/check_web.js` (Node 18+). Gotcha: it extracts the sync block between `function sigOf(` and `function openSync`; keep those markers.

## WORKFLOW + PREFS
- User: Windows, pushes to GitHub, downloads artifacts from Actions. Wants full project zip each time (progress.zip, one top-level folder), plain-language short replies, pacing rule: stop after ~10 tool calls.

## REMAINING WORK
0. Check profiles on real devices (first connect, move original journal, view a friend, back).
1. Run the CI; fix any Tauri/Gradle build errors (send logs).
2. Check the phone layout on the real device; user feedback -> design tweaks (and add each correction to a DESIGN RULES section).
3. Optional: per-trade merge (needs trade ids + updatedAt) so two devices editing at once never need the "keep one copy" prompt.
4. Optional: PC desktop layout polish (sidebar/table), app-lock, release signing for APK.
---
# HISTORY
- M2.3 (2026-12-05): UI UPDATES SYNC BETWEEN DEVICES. When an index.html is uploaded in More -> Update app and Sync is connected, it is also pushed to the repo at `app/index.html` (shared by everyone using the repo; option "Update my other devices through sync" in the Update dialog, `SY.noapp`). Every syncNow() first runs `syncApp()`: lists `/contents/app`; if the cloud file has a higher `tj-ui` number than the running/stored one it is validated (`uiCheck`), stored in `tj_ui` and the app screen restarts (`uiReload`, only if no dialog is open and not viewing a friend); if this device holds a newer uploaded UI than the cloud it pushes it. SY.appsha/appver remember the last cloud file seen. A cloud file that crashed on this device is remembered in `tj_ui_bad` (= its sha, via `tj_ui_sha`) and never downloaded again; a fixed upload (new number) installs normally. Built-in UI newer than the cloud file -> cloud file ignored. `tj-ui` is now 2. Native versions unchanged (1.3.0 / 9 / 2.3.0). Tested: check_web.js (47 checks incl. push, pull, no repeat, newer wins, bad file memory, option off, sync-triggered restart) + real Chromium upload/restart/reset. NOT tested in Tauri/Android WebView or against real GitHub. Security note: anyone with the repo token can change app/index.html, and that code then runs on every device that syncs (friends sharing the repo included).
- M2.2 (2026-12-05): IN-APP UI UPDATE. More -> "Update app" lets the user upload a new `index.html`; it is validated (has tj-ui meta + app script, JS syntax check via new Function) and stored in localStorage `tj_ui`. A tiny head script (marked "IN-APP UI UPDATE") replaces the page at start with document.write (flags: `window.__OVR` = running uploaded copy, `window.__SKIP` = bundled loader must not start). Safety: `tj_ui_boot` is set before start and cleared at the end of the app script; if still set on the next start the upload is dropped + message `tj_ui_msg`. "Back to built-in version" button. Current UI version = `<meta name="tj-ui" content="1">` (baseline for this build). NEVER remove the head script, the `if(window.__SKIP)return` in the loader, or the last-line boot-flag clear. Only web/index.html changed natively-free; needs ONE rebuild (versions 1.3.0 / versionCode 9 / versionName 2.3.0) to install the feature, after that UI changes need no rebuild. Tested: check_web.js (6 head-script scenarios) + real Chromium run (upload via UI, restart, bad file rejected, reset). NOT tested inside Tauri/Android WebView (they should behave the same; localStorage persists there).
- M2.1 (2026-12-05): TP1 + TP2. Trade form has two NEW optional fields: `tp1` (TP1 price) and `tp1p` (% of the position closed at TP1). The existing `close` field is now the TP2 / final exit, so old trades load unchanged (no tp1 = single exit). `calc()` (via `tpSplit()`) splits the position into two legs: P/L per leg, exit fee charged on each leg, entry fee + funding once, `mv` = weighted price move. Ignored unless tp1>0 and 0<tp1p<100. Table Close cell shows "TP1 (x%) → close". Same exit type (Maker/Taker) for both legs. Auto simulator NOT changed. Versions 1.2.0 / versionCode 8 / versionName 2.2.0. Tested: check_web.js (new TP1/TP2 math checks + all old sync checks). NOT tested on real devices. Update ALL devices; an old app ignores tp1/tp1p and would show only the TP2 result for such trades.
- M2.0 (2026-12-03): PROFILES. `SY.me` = this device's profile. New: Profiles dialog (More -> Profiles, or the chip above the page title): pick who you are on first connect (existing profile = cloud copy wins; new name = this device's data is pushed), view other people's journals read-only, switch identity. Existing single-journal users: the old root `journal.json` is offered once as "Move my original journal to this name" (copied to `p/<name>/`, root file deleted, git history keeps it). Sync now reads/writes `p/<me>/journal.json`. Versions 1.1.0 / versionCode 7 / versionName 2.1.0. Tested: check_web.js (separate journals, listing, viewing, read-only guard, legacy move, create). NOT tested on real devices/GitHub. NOTE: update ALL devices - an old app keeps writing the old root `journal.json`.
- M1.6 (2026-12-02): FIX drag & drop of chart images on PC. Cause: Tauri 2 window option `dragDropEnabled` defaults to true and swallows the browser's drop events in WebView2, so the existing drop code in web/index.html (drop on a trade row, or onto the open chart viewer) never ran. Set `"dragDropEnabled": false` in src-tauri/tauri.conf.json. No web code change. Versions 1.0.4 / versionCode 6 / versionName 2.0.4. Tested: check_web.js passes. NOT tested: real drag on Windows (config-only fix; needs the new .msi). RULE: never set dragDropEnabled back to true.
- M1.5 (2026-12-02): charts on PC = files in data folder `trade charts` (removed Import chart images button + chart sync UI/warnings; original naming restored; originals no longer converted to jpg). Versions 1.0.3 / versionCode 5 / versionName 2.0.3. NOT compiled here: Rust change (new `base64` dependency + 3 commands) - first CI run may need a fix; send the log.
- M1.4 (2026-12-02): renamed app to AI Trade Journal; removed Examples; automatic sync without prompts (fixed ping-pong caused by tab changes marking data dirty); chart sync robustness + status + on-demand download + immediate upload on Import chart images. Versions 1.0.2 / versionCode 4 / versionName 2.0.2. Root cause of missing charts: images from the old `trade charts` folder were never in the new app's storage, so nothing could be uploaded; they must be imported once on the PC (More -> Import chart images).
- M1.3 (2026-12-02): FIX "Sync failed: GitHub 422 sha wasn't supplied" (found on real PC): GitHub caches API GETs ~60 s, so the file list was stale. Now all GETs bypass cache, and a 409/422 on push re-checks the cloud first. Versions bumped to 1.0.1 / versionCode 3.
- M1.2 (2026-12-02): CI caches the Tauri CLI so later pushes build faster (first run is slow: compiles Rust + CLI; expected ~3-6 min afterwards, not yet measured).
- M1.1 (2026-12-02): fixed signing keystore for Android updates; added UPDATE PROCEDURE, data schema version `SCHEMA` + refusal to pull newer cloud data.
- M1 (2026-12-02): merged repos, shared redesigned UI, Tauri msi, GitHub sync, CI, tests.
