# Hush for Android

Android 9 (API 28) or newer. Builds from main package the React player from `web/dist` inside a WebView. The 0.19.0 release predates the React migration. The bundled UI can open offline. Online search, streaming, artwork, imports and online Jams depend on external services.

## Local build

Use Linux or macOS with Node.js 22.12 or later, npm, Java 17, ZIP and Android SDK Platform 35 plus Build Tools 35.0.0. Set ANDROID_HOME to your SDK path. From the repository root run

```sh
bash android/build.sh
adb install -r android/build/Hush.apk
```

The script installs the locked web dependencies, builds the web client, assembles Android resources, compiles Java and DEX, aligns the package, verifies its signature and writes a checksum. It creates a local development key in `~/.android/hush-community.jks` by default.

The 0.19.0 community release uses a disposable CI test key and the package ID `app.hush.player.community`. It installs separately from the original Hush and Preview builds. A future build signed by a different key requires exporting your library, uninstalling the community build and installing the new one. Keep the old app until the backup is safe. Local media needs to be selected again.

For a distribution build, set `HUSH_KEYSTORE` to a private keystore path and `HUSH_PASSWORD` to its password. Use one key per keystore and matching key and store passwords. Keep the same signing key for future updates. Never commit a keystore, signing password, library backup or Jam invite.

## Components

* **Main** serves packaged assets to a restricted WebView, handles file selection, backup, system settings and incoming Jam and listening links.
* **Stream** handles native playback, focus changes, device routing, position and timing. Local files and Web Audio effects use browser playback.
* **Playback** publishes metadata, position and transport actions through Android MediaSession and a foreground service.
* **Island** is an optional overlay. It hides while Hush is open and when the device locks. The system island on vivo and other phones depends on device support and app eligibility.
* **Widget** provides home screen playback controls.
* **Jam** hosts optional Wi-Fi rooms over plain HTTP. Use a trusted network. The web client also supports online rooms.

## Verification

The Android workflow builds, checks the APK and tests a clean launch and an offline Jam deep link on an Android 14 emulator. The smoke script changes emulator network state. Run it only on a disposable emulator.

For device testing, play a song, pause, seek and advance tracks from the notification, lock screen and Bluetooth controls. Check the floating player separately after granting display permission. Test library import, audio routing and Jam with another device. Firmware-specific island behavior needs real hardware.
