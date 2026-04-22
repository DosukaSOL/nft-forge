# NFT Forge

> AI-assisted, layer-based NFT collection generator for macOS and Windows.
> Builds clean, reusable layers and exports a folder structure that drops
> directly into [LaunchMyNFT](https://launchmynft.io/) — or renders the
> full collection locally with deterministic DNA, metadata, and stats.

NFT Forge is a desktop app (Tauri + React + TypeScript) built around a
strongly-typed TypeScript core engine. The same engine ships as a CLI so
generation, validation, and export can be scripted and tested headlessly.

---

## Why this exists

Most NFT generators do one of three things badly:

1. **One-shot AI generators** that produce a fixed PNG you can't re-mix.
2. **Pure trait-stacking tools** that have no help producing the trait art.
3. **Web tools** that hold your assets and keys hostage.

NFT Forge sits between them: it uses OpenAI to *produce* the layered trait
art, then runs a deterministic engine to *combine* it correctly — and the
default export is the exact folder shape LaunchMyNFT consumes, so you keep
your assets and your keys local.

---

## Highlights

- **LaunchMyNFT-first export** — `Collection / Trait / Rarity / image.png`
- **Local generation mode** — render the full collection yourself with
  unique DNA, rarity weights, conditional rules, and z-ordering.
- **Strict schemas** — every project, layer, rule, and token is validated
  against a JSON Schema before anything is written or exported.
- **Deterministic** — given the same project + seed, output is bit-stable.
- **AI pipeline** — style → base character → per-trait variants →
  normalization, instead of one-shot prompts.
- **Normalization engine** — enforces canvas size, alpha channel,
  alignment, and detects perceptual-hash duplicates.
- **Job queue** — background generation with cancel, retry, and resume.
- **Security-first** — no telemetry, no hardcoded keys, sandboxed paths,
  redacted logs.

---

## How LaunchMyNFT export works

LaunchMyNFT accepts a folder tree shaped like:

```
MyCollection/
  Background/
    Common/
      blue.png
    Rare/
      gold.png
  Body/
    Common/
      base.png
  Eyes/
    Common/
      normal.png
    Legendary/
      laser.png
```

- Each top-level folder under the collection is a **trait category**.
- Each subfolder is a **rarity tier** — LaunchMyNFT uses the folder name
  as the rarity label and weights it according to the project config.
- Each PNG inside is a **variant** of that trait.
- All variants must share the **same canvas size** and a real alpha
  channel (transparency) so the layers can be stacked.

NFT Forge enforces all of these constraints at export time and refuses to
write a broken collection.

A `manifest.json` is also written next to the collection folder
describing layer order (z-index), rarity weights, conflicts, and the
project hash — useful when you re-import or do local rendering.

---

## Two export modes

### A. LaunchMyNFT layered export (default)
```
nft-forge export launchmynft --project ./examples/demo-project
```
Writes a clean layered folder + `manifest.json` ready to upload.

### B. Full local generation
```
nft-forge export local --project ./examples/demo-project --supply 1000
```
Renders all `N` tokens locally:
- `output/images/0001.png … 1000.png`
- `output/metadata/0001.json … 1000.json` (ERC-721/Metaplex shape)
- `output/manifest.json`
- `output/stats.json` (trait distribution report)

Both modes share the same rules engine, DNA hashing, and validation
gates, so behavior is identical.

---

## Install / run

### Requirements
- Node.js ≥ 20
- (Desktop app only) Rust + Tauri prerequisites — see
  https://tauri.app/start/prerequisites/

### Clone and install
```bash
git clone https://github.com/DosukaSOL/nft-forge.git
cd nft-forge
npm install
cp .env.example .env   # then put your OPENAI_API_KEY in .env
```

### Run the desktop app (dev)
```bash
npm run tauri:dev
```

### Run the CLI (no UI needed)
```bash
npm run cli -- --help
npm run cli -- validate --project ./examples/demo-project
npm run cli -- export launchmynft --project ./examples/demo-project --out ./out
npm run cli -- export local --project ./examples/demo-project --out ./out --supply 100
```

### Build desktop installers
```bash
npm run tauri:build
# macOS  → src-tauri/target/release/bundle/dmg/*.dmg
# Windows → src-tauri/target/release/bundle/msi/*.msi
```

---

## Setting your OpenAI key safely

NFT Forge **never** stores your API key in the project file or in
generated output. It is read from the environment only:

1. `.env` in the project root (loaded by the CLI / dev server).
2. The OS environment when running the packaged desktop app.
3. The in-app *Settings → API Key* field, which writes to the OS
   keychain (macOS Keychain / Windows Credential Manager) via Tauri's
   secure storage — **never** to the project file.

The `.env` file is gitignored. The example file (`.env.example`) ships
with empty values only.

---

## Project layout (in repo)

```
core/                 TypeScript engine (types, schemas, rules, render, export, CLI)
  src/
  tests/
src/                  React UI (Tauri webview)
src-tauri/            Rust shell for the desktop app
examples/
  demo-project/       Runnable sample project (no secrets, no AI calls needed)
docs/                 Extra documentation
```

---

## Limitations of AI-generated layers

Be honest about what the AI can and cannot do:

- **Alignment drift.** Even with a locked base character, generated
  variants may shift by a few pixels. NFT Forge ships an alignment
  validator and an auto-normalizer, but for production collections you
  should still review every variant manually.
- **Style drift across long runs.** Generating 50+ traits in one session
  may slowly shift palette/line weight. Lock the style with the Style
  Lock pipeline (style ref image + caption) and regenerate outliers.
- **Transparency artifacts.** Some image models return near-transparent
  pixels with non-zero alpha. The normalizer thresholds these.
- **Not a replacement for an artist.** AI is great for filling out 30
  hat variants once you have a strong base. It is not great for
  inventing the base from scratch — supply your own when possible.

See `docs/ai-pipeline.md` for the full recommended workflow.

---

## Security

See [SECURITY.md](./SECURITY.md). Short version:

- No secrets in repo, no telemetry, no automatic uploads.
- All file paths are sanitized against traversal.
- All AI requests are explicit and user-initiated.
- Logs are redacted.

---

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).

---

## License

MIT — see [LICENSE](./LICENSE).
