# Mall Bats on Steam

Run from the game repository on macOS with npm dependencies installed, including steamworks.js. The store art, captures, and builds stay under ignored directories. Keep the store kit backed up separately.

## Play and check the current build

Quit any running copy before rebuilding. Use `npm run steam:run` on macOS or Windows to open the local package. It builds the production web game, compares it with the package for this machine, and repackages only when needed. Opening the app directly always runs whatever was last packaged. Steam features require a launch through Steam.

`npm run steam:check` refreshes `dist/` and checks both unpacked depots. It compares game files and Electron scripts inside each `app.asar` byte for byte, checks the native modules, and compares a fingerprint of the packaging configuration and dependency lockfile. Missing or stale files fail the check. SteamPipe manifest generation runs the same check before writing files.

## Refresh local downloads

On a Mac, run `npm run build:sync` to build both depots from one production build and create fresh ZIPs. It uses the system `zip` and `unzip` tools, preserves Mac symlinks and tests the archives before replacing the previous downloads.

- `release/mall-bats-web.zip` contains the web build with `index.html` at the root.
- `release/steam/Mall-Bats-Windows-x64.zip` and `release/steam/Mall-Bats-macOS-Universal-TEST.zip` contain the unpacked games.
- `release/steam/SHA256SUMS.txt` covers both desktop ZIPs and the existing Steam store ZIP if present.

Only `build:sync` refreshes those downloads. It leaves store art and trailers alone. These commands run locally and never deploy the website or upload to Steam.

## Build and configure

```sh
npm run steam:build -- --win --mac
bun scripts/steam/achievements.ts
```

The build refreshes the production renderer and packages unpacked games. A single platform flag builds just that depot. The second command exports the achievement reference CSV and icon pairs to `release/steam/achievements`. Enter the API names exactly as written under Steamworks achievements. Publish those settings before testing.

| Platform | Root relative to release/steam/depots | Steam launch option |
| --- | --- | --- |
| Windows x64 | win-unpacked | Mall Bats.exe |
| macOS Intel and Apple silicon | mac-universal | Mall Bats.app |

Set each depot and launch option to its own OS, check package access for developer and customer packages and enable 64-bit Mac support. Steam supplies the App ID at launch. Standalone mode skips Steam. Keep `steam_appid.txt` out of packaged releases as described in the [API guide](https://partner.steamgames.com/doc/sdk/api).

## Sign before uploading

For final Mac distribution, configure a Developer ID Application identity and notarization credentials in the private build environment. Keep credentials out of this repo. Rebuild with `npm run steam:build -- --mac`. The Steam target specifies hardened runtime and the [Steam overlay entitlements](https://partner.steamgames.com/doc/store/application/platforms). Confirm electron-builder signed and notarized the final universal app. If notarization was skipped, submit the signed app to Apple using your keychain profile and staple the accepted ticket before continuing.

```sh
app="release/steam/depots/mac-universal/Mall Bats.app"
codesign --verify --deep --strict --verbose=2 "$app"
codesign -dv --verbose=4 "$app"
xcrun stapler validate "$app"
spctl --assess --type execute --verbose=4 "$app"
lipo -archs "$app/Contents/MacOS/Mall Bats"
```

When electron-builder leaves the Mac bundle unsigned, the build applies an ad hoc signature for local testing only. Confirm the Developer ID authority, both architectures and accepted notarization before marking notarization in Steamworks. Recheck the overlay on a clean Steam install. Test Windows on actual Windows, including its first launch and any signing warnings.

## Generate SteamPipe files

Replace all three uppercase placeholders with numeric IDs from your app's Steamworks configuration. Keep both depot roots on this machine. Paths are absolute. Regenerate after moving them.

```sh
node scripts/steam/manifests.mjs APP_ID WINDOWS_DEPOT_ID MAC_DEPOT_ID
```

Run the SDK ContentBuilder SteamCMD client, sign in interactively with a build account, then run `run_app_build "/absolute/path/to/app_APP_ID_preview.vdf"` using the generated path. Verify that the preview output maps each OS correctly. Exclude secrets, development files, saves and promotional material. Use the unpacked depot directories directly. Keep the Mac bundle and its symlinks intact.

Only when ready to upload, generate a separate VDF with the following command.

```sh
node scripts/steam/manifests.mjs APP_ID WINDOWS_DEPOT_ID MAC_DEPOT_ID --upload-config
```

The generator only writes local files. Running `run_app_build` on the resulting `_upload.vdf` in SteamCMD will upload. No branch is set live automatically. Follow the [SteamPipe guide](https://partner.steamgames.com/doc/sdk/uploading) for credentials, build logs and branches. Test on a private branch before selecting the candidate for Valve’s default branch review. Verify clean install, update, saves, overlay, achievements, offline play, pause audio and quit on every target.
