<p align="center">
  <img src="assets/logo.svg" alt="Growit Prime logo" width="128" height="128" />
</p>

# Growit Prime

One app for all your AI accounts. No browser tab chaos.

Growit Prime is a free and open source multi-account AI client for Android and Windows, maintained by **Sourov**. Keep many accounts in one place, each with its own isolated session, so you never have to log out just to switch accounts.

## Features

- **Unlimited accounts** for Muse, ChatGPT, Claude, Gemini, DeepSeek, Grok, Manus, Perplexity and more, all in one workspace.
- **Isolated sessions.** Every account gets its own storage, so logins and data stay separate.
- **Broadcast and compare.** Send one prompt to several accounts at once and compare 2 to 4 answers side by side.
- **Privacy PIN lock** for your logged in sessions, plus encrypted local backups.
- **Per-account proxy and timezone** settings, with cookie import if you need it.
- **No ads.** Sync is off by default. If you want sync, you connect your own self-hosted server.
- **Updates from GitHub.** The app checks this repository for new releases.

## Download

Get the latest build from the [Releases page](https://github.com/sourovyt/Growit-Prime/releases/latest).

| Platform | Package |
| --- | --- |
| Windows 10 / 11 (x64) | `.msi` installer, `.exe` setup, or portable `.zip` |
| Android 7.0+ | Universal `.apk` (ARM64 and ARMv7a) |

Windows note: the build is not code signed yet, so SmartScreen may show a warning. Click **More info**, then **Run anyway** if you trust this repository.

Android note: until a permanent release keystore is added in GitHub secrets, the APK is an optimized release build signed with a test key. The test signature may change between test releases, so uninstall the old version before installing a differently signed build. On Android you may also need to allow **Install unknown apps** for your browser or file manager.

## Build from source

You need Node.js 22 or newer.

```bash
npm ci
npm run build
```

Binary files such as icons, provider logos and sounds are stored in this repo as base64 text under `assets-binary/`. The build restores them automatically. You can also restore them by hand:

```bash
node scripts/restore-binary-assets.mjs
```

Windows desktop build, with Rust and MSVC Build Tools installed:

```bash
npm ci
node scripts/fetch-sing-box.mjs --targets x86_64-pc-windows-msvc
npm run tauri -- build --target x86_64-pc-windows-msvc --bundles nsis,msi --config src-tauri/tauri.desktop.conf.json
```

Android build, with JDK 17, the Android SDK and NDK, and the Rust Android targets installed:

```bash
npm ci
npm run tauri -- android init --ci --skip-targets-install
npm run tauri -- android build --apk --debug --target aarch64 --target armv7
```

## Signing and releases

Releases are built by GitHub Actions in `.github/workflows/release.yml`.

For a permanent Android release key, add these repository secrets in GitHub. Never commit a keystore or password to the repo.

- `SIGNING_KEY`: your keystore file encoded as base64
- `KEY_STORE_PASSWORD`: keystore password
- `ALIAS`: key alias
- `KEY_PASSWORD`: key password

Without those secrets the workflow builds an optimized release APK, signs it with a test key generated in CI, and says so in the release notes. It never pretends a test signed build is a permanently signed release.

## Privacy

Your AI accounts log in inside the app webview, and sessions are stored on your own device. There is no default Growit Prime sync server, relay or telemetry endpoint. Optional sync features only connect to a server you set up and enter yourself. The app only talks to the AI providers you use, and to GitHub when it checks for updates.

Still, be careful with any app that holds logged in sessions. Read the code, build it yourself if you can, and test with a secondary account first.

## Support

Found a bug or have an idea? Open an issue here: https://github.com/sourovyt/Growit-Prime/issues

## License and credits

Growit Prime is licensed under the **Apache License 2.0**. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

This project is a rebranded and modified version of open source work by others. The original code was not written by Sourov. Growit Prime is maintained by Sourov, with changes to the name, logo, package id, update source, support links and default endpoints. Full credit for the original projects is kept in [NOTICE](NOTICE), as the license requires.

Growit Prime is an independent open source project. It is not affiliated with or endorsed by Meta or any other AI provider. Provider names such as Muse and ChatGPT belong to their owners and are used only to name the services you can open in the app.
