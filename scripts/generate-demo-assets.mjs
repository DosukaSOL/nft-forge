#!/usr/bin/env node
// Generates the placeholder PNGs for the demo project so the
// `nft-forge validate` / `export` commands work end-to-end without
// requiring an OpenAI key.
//
// Run with: node scripts/generate-demo-assets.mjs

import path from 'node:path';
import fs from 'node:fs/promises';
import url from 'node:url';
import sharp from 'sharp';

const here = path.dirname(url.fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', 'examples', 'demo-project', 'assets');

const W = 64;

async function solid(filePath, rgba) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const buf = await sharp({
    create: { width: W, height: W, channels: 4, background: rgba }
  }).png().toBuffer();
  await fs.writeFile(filePath, buf);
}

// A simple "shape" overlaid on a transparent canvas.
async function shape(filePath, rgba, kind) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const px = Buffer.alloc(W * W * 4, 0);
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      let on = false;
      if (kind === 'cat') {
        // Round body in the lower 2/3.
        const cx = W / 2, cy = W * 0.6, r = W * 0.32;
        if ((x - cx) ** 2 + (y - cy) ** 2 < r * r) on = true;
        // Ears.
        if (y < W * 0.35 && (Math.abs(x - W * 0.35) < 6 || Math.abs(x - W * 0.65) < 6)
            && y > W * 0.15) on = true;
      } else if (kind === 'cap') {
        if (y > W * 0.18 && y < W * 0.30 && x > W * 0.30 && x < W * 0.70) on = true;
        if (y > W * 0.28 && y < W * 0.34 && x > W * 0.20 && x < W * 0.80) on = true;
      } else if (kind === 'crown') {
        if (y > W * 0.20 && y < W * 0.30 && x > W * 0.28 && x < W * 0.72) on = true;
        // Spikes.
        for (const px0 of [0.30, 0.45, 0.60]) {
          if (Math.abs(x - W * px0) < 3 && y > W * 0.12 && y < W * 0.22) on = true;
        }
      }
      if (on) {
        const i = (y * W + x) * 4;
        px[i]     = rgba.r;
        px[i + 1] = rgba.g;
        px[i + 2] = rgba.b;
        px[i + 3] = 255;
      }
    }
  }
  const buf = await sharp(px, { raw: { width: W, height: W, channels: 4 } })
    .png().toBuffer();
  await fs.writeFile(filePath, buf);
}

await solid(path.join(root, 'bg', 'blue.png'), { r: 60, g: 120, b: 200, alpha: 1 });
await solid(path.join(root, 'bg', 'gold.png'), { r: 220, g: 180, b: 60,  alpha: 1 });
await shape(path.join(root, 'body', 'tabby.png'), { r: 120, g: 90, b: 40 }, 'cat');
await shape(path.join(root, 'hat', 'cap.png'),    { r: 200, g: 60, b: 60 },  'cap');
await shape(path.join(root, 'hat', 'crown.png'),  { r: 250, g: 220, b: 80 }, 'crown');

console.log('Demo assets written to', root);
