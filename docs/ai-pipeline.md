# AI generation pipeline (recommended workflow)

NFT Forge structures AI generation as a multi-stage pipeline because
one-shot prompts produce inconsistent layers.

## Stages

### 1. Style lock
Generate a single **style reference** image — palette, line weight,
rendering technique. Caption it with the text model and store both.
Every subsequent prompt embeds the style caption.

### 2. Base character lock
Generate a transparent PNG of the **base character** centered on the
canvas. This is the anchor that all variants must respect.

### 3. Per-trait variants
For each category, generate variants with prompts of the form:

> Same character as the reference, transparent background,
> no body changes, only add: `<trait description>`.
> Style: `<style caption>`.

The image model is asked to return a PNG with transparency. This works
best for accessory-style traits (hats, glasses). Body-shape traits
(eyes, mouth) usually need manual editing.

### 4. Normalization
Every generated image goes through the normalizer in
`core/src/image/normalize.ts`:

- Forces RGBA.
- Thresholds near-transparent alpha to 0.
- Auto-trims to the visible bounding box.
- Re-fits centered on the canvas, transparent background.

### 5. Validation
Before approval, each variant runs through `validateImage`:

- Format == PNG.
- Dimensions == project canvas.
- Has alpha channel.
- File size under cap.

### 6. Duplicate detection
A perceptual hash (`pHash`) is stored on every variant. The UI flags
new variants that are within Hamming distance ≤ 6 of an existing one.

## What AI is bad at (still)

- **Subtle alignment**: don't trust pixel-perfect placement. Always
  review.
- **Persistent identity across many prompts**: lock with reference
  images, regenerate outliers.
- **Flat regions of true transparency**: occasionally an off-white
  fringe leaks in. The normalizer handles small fringes; large ones
  need manual cleanup.
