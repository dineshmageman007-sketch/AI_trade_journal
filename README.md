# AI Trade Journal

One journal, two apps, same data: a **Windows installer (.msi)** and an **Android app (.apk)**, both built from ONE shared screen design in `web/`.
Data is kept in sync through a **private GitHub repository** you already have access to (free, no server).

## Get the apps
1. Push this folder to your GitHub repo (`main` branch).
2. GitHub -> **Actions** -> latest "Build" run -> download
   - `AITradeJournal-msi` -> unzip -> run the `.msi` (Windows installer, Start-menu shortcut)
   - `AITradeJournal-apk` -> install `app-debug.apk` on the phone
3. Tag a version (`git tag v1.0.0 && git push --tags`) to also get both files on the repo's **Releases** page.

## Sync the PC and the phone
See `docs/SYNC.md` (2-minute one-time setup; on both devices open **More -> Sync devices**).

## Share with friends
Everyone connects with the same private repo + token and creates their own **profile**; you can look at each other's journals (read-only). See `docs/SYNC.md`.

## Move your old data
Old PC version is kept in `legacy/pc-server/`. In the new app: **More -> Import JSON** (`trading_journal_data.json`). For chart images, copy your old `trade charts` folder into the PC app's data folder `%APPDATA%\com.tradingjournal.desktop\` (so you get `...\com.tradingjournal.desktop\trade charts\`) and restart the app. New chart images are saved there with the same file naming as before, and sync to the phone together with the other data.

## Develop / test
- `node tools/check_web.js` - syntax check + simulated two-device sync (no internet needed)
- `web/index.html` is the whole UI (shared). `src-tauri/` is the Windows shell. `android/` is the phone shell (it copies `web/` in at build time).
- Local PC run (needs Rust + `cargo install tauri-cli`): `cargo tauri dev`

## Folders
`web/` UI - `src-tauri/` Windows app (.msi) - `android/` phone app - `docs/` guides - `tools/` tests - `legacy/` old Python-server version
