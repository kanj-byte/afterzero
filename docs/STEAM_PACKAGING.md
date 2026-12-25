# AFTERZERO Desktop Packaging & Steam Readiness

Status: **packaging spike complete on macOS** (Electron window + embedded server + ASAR package verified).
**Windows installer not yet built** — it must be produced on Windows or CI (see below); Steamworks is **not integrated** yet.

## What exists now

| Piece | Path | State |
| --- | --- | --- |
| Desktop shell (Electron main) | `electron/main.cjs` | Verified — launches the game in a native window |
| Preload bridge (`window.afterzeroDesktop`) | `electron/preload.cjs` | Verified — exposes `isDesktop`, `platform`, Electron/Chrome versions only |
| Genuine Steamworks seam | `electron/steam.cjs` | Inactive by design until `steamworks.js` + real `AZ_STEAM_APP_ID` are provided |
| Server bundle for desktop | `build/server.cjs` (esbuild, generated) | Verified — loaded from inside `app.asar` |
| electron-builder config | `package.json` → `"build"` | Verified for `--mac dir`; Windows targets configured, not built here |
| Windows/macOS/Linux CI build | `.github/workflows/desktop-build.yml` | Added, not yet run |

### How the desktop shell works
1. Electron picks a free loopback port and sets `AFTERZERO_HOST=127.0.0.1`, `AFTERZERO_APP_ROOT=<app root>` (the `app.asar` path when packaged) and `AFTERZERO_DATA_DIR=<userData>/data`.
2. It loads `build/server.cjs` (the game's own Express + WebSocket server, bundled by esbuild). The same server powers browser/desktop multiplayer, so co-op keeps working unchanged.
3. It opens `http://127.0.0.1:<port>/` in a 1600×900 native window (F11 fullscreen, single-instance lock, external links in the system browser).

`server.ts` was made desktop-safe for this: configurable host, `AFTERZERO_APP_ROOT` (never `chdir` into `app.asar`), `AFTERZERO_DATA_DIR` for writable creator-world storage. Web deployment behaviour is unchanged (defaults: `0.0.0.0`, `process.cwd()`, `./data`).

## Commands

```bash
# Run the desktop app in development (builds dist + server bundle first)
npm run build
npm run desktop

# Package installers
npm run desktop:dist          # host-platform default targets (mac: .app dir, linux: AppImage)
npm run desktop:dist:win      # Windows: NSIS installer + portable .exe (run on Windows or CI)

# Automated smoke test (boots the app, prints window.game.state, captures a screenshot, quits)
AZ_SMOKE_TEST=1 AZ_SMOKE_SHOT=/tmp/afterzero-electron.png npx electron .
```

If you launch Electron from a terminal hosted inside another Electron app (e.g. an IDE or the AI Game Dev desktop app), unset `ELECTRON_RUN_AS_NODE` first: `env -u ELECTRON_RUN_AS_NODE …`.

### Verified output (macOS, this machine)
- `npm run desktop` → `[AFTERZERO] Server listening on http://127.0.0.1:<port> (prod)` → `[AZ_SMOKE] {"title":"AFTERZERO: Fracture Worlds","canvases":1,"game":{"screen":"title",…}}` + 2940×1662 screenshot.
- `electron-builder --mac dir` → `release/mac-arm64/AFTERZERO.app` launches, serves the game from inside ASAR, and passes the same smoke test.

## Windows PC build

The Windows targets (`nsis` installer + `portable` exe, x64) are configured in `package.json`. Building them needs Windows (or Wine); neither was available in this session, so **no `.exe` has been produced or tested yet**.

Options:
1. Push a tag / run **Actions → Desktop Build → Windows** (`.github/workflows/desktop-build.yml`) and download the artifacts.
2. On a Windows machine: `npm ci && npm run desktop:dist:win`, output in `release/`.

## Steamworks — honest status

**Not integrated.** Nothing is faked: `electron/steam.cjs` only calls `steamworks.init(appId)` when `steamworks.js` is installed **and** `AZ_STEAM_APP_ID` is the real numeric App ID; otherwise it logs `Steam bridge: inactive (<reason>)`.

To reach genuine Steam integration:
1. Register the Steamworks partner App ID (and give the game a `steam_appid.txt` in dev builds).
2. `npm i steamworks.js` and rebuild its native module against the Electron 45 ABI (`@electron/rebuild`).
3. Wire `client.achievement.activate(apiName)` to the game's existing `unlockAchievement(id)` call sites (achievement API names must match Steamworks portal configuration 1:1).
4. Steam Cloud: either map the existing `localStorage` save (`afterzero_save_v3` + slot keys) to Steam Remote Storage, or move saves to files under `app.getPath('userData')` and enable Auto-Cloud.
5. Call `client.processCallbacks()` periodically; add the Steam overlay launch option; enable `steamworks` only in packaged builds.
6. Test with Steam running and a real App ID — until then, treat multiplayer/achievements/cloud as **web-only verified**.

## Known gaps before a store-ready PC build
- **Code signing / notarisation** not configured (macOS build is unsigned; Windows SmartScreen will warn until signed).
- **App icon** is still the default Electron icon (`electron/resources/` + builder `icon` not set).
- `package.json` has no `description`/`author` (electron-builder warns).
- Packaged app is ~303 MB because production `dependencies` include build-only packages (`three`, `tsx`, `@types/*`) and Electron ships the full Chromium runtime. Moving dev-only packages out of `dependencies` / bundling `express`+`ws` would slim this down.
- Windows build not run; Windows-specific runtime behaviour (loopback port, firewall prompt, fullscreen) is untested.
- The page still loads a Google-hosted `touch-gamepad` script in `index.html`; offline desktop launches will simply skip it (no error observed), but it should eventually be vendored or removed.
- Desktop-only features planned on the seam: Steam overlay/cloud, native fullscreen/gamepad polish, crash reporter.
