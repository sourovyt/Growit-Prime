# Contributing to Growit Prime

Thanks for your interest in improving **Growit Prime**!

## Development Setup

- **Node.js 22+** and `npm`
- **Rust 1.85+** (`rustup`)
- **Platform toolchains** (optional, depending on what you build):
  - Windows: Visual Studio C++ Build Tools + WebView2
  - Android: JDK 17 + Android SDK/NDK + `aarch64-linux-android` Rust target
  - macOS / iOS: Xcode + `xcodegen`

```bash
npm ci
npm run build
```

## Submitting Changes

1. Fork the repository and create a feature branch from `main` (e.g. `fix/android-icon` or `feat/new-setting`).
2. Keep commits focused and clear.
3. Verify that `npm run build` passes cleanly (and any platform build you touched).
4. Open a pull request against `main` describing the change and how you tested it.

## Guidelines

- Never commit session cookies, API keys, keystores, or personal account data.
- Preserve existing Apache-2.0 license headers and upstream attribution notices.
