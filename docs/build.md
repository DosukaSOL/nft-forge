# Building installers

## Prerequisites

- Node.js ≥ 20
- Rust toolchain (`rustup`) ≥ 1.77
- macOS: Xcode Command Line Tools
- Windows: Visual Studio 2022 Build Tools (Desktop development with C++)
- Linux (optional): `libwebkit2gtk-4.1-dev`, `libssl-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`

See https://tauri.app/start/prerequisites/ for the canonical list.

## Steps

```bash
npm install
npm run typecheck
npm test
npm run tauri:build
```

Output:

| Platform | Bundle |
| --- | --- |
| macOS | `src-tauri/target/release/bundle/dmg/NFT Forge_<version>_aarch64.dmg` |
| Windows | `src-tauri/target/release/bundle/msi/NFT Forge_<version>_x64_en-US.msi` |

## Code signing

Code signing is **not** automated in this repo. Configure your
certificate (Apple Developer ID / Windows Authenticode) per Tauri's
docs before distributing builds publicly.
