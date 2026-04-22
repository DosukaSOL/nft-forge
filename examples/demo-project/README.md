# Demo: Cats

This is a tiny, runnable example project — 3 categories, 5 placeholder
PNG variants, and a couple of rules — so you can exercise the engine
without needing an OpenAI key.

## (Re)generate the placeholder PNGs

The demo PNGs are committed so the project is runnable out of the box.
If you want to regenerate them (or after editing
`scripts/generate-demo-assets.mjs`):

```bash
node scripts/generate-demo-assets.mjs
```

## Validate the project

```bash
npm run cli -- validate --project ./examples/demo-project
```

## Export to LaunchMyNFT-style folder

```bash
npm run cli -- export launchmynft \
  --project ./examples/demo-project \
  --out ./out
```

You should get:

```
out/Demo Cats/
  Background/
    Common/Blue.png
    Rare/Gold.png
  Body/
    Common/Tabby.png
  Hat/
    Common/Cap.png
    Legendary/Crown.png
  manifest.json
```

## Render the full collection locally

```bash
npm run cli -- export local \
  --project ./examples/demo-project \
  --out ./out-local \
  --supply 8
```
