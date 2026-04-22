// Image normalization: enforce canvas size, add alpha channel,
// auto-trim transparent edges, and re-anchor centered.

import sharp from 'sharp';
import { atomicWriteFile } from '../paths.js';

export interface NormalizeOptions {
  width: number;
  height: number;
  /** Pixel alpha threshold (0..255). Below this is treated as fully transparent. */
  alphaThreshold?: number;
  /** Re-center the visible content on the canvas. */
  recenter?: boolean;
}

/**
 * Normalize an image in-memory and write it back atomically as PNG.
 * Output is always RGBA PNG matching the requested canvas size.
 */
export async function normalizeImage(
  inputPath: string,
  outputPath: string,
  opts: NormalizeOptions
): Promise<void> {
  const threshold = opts.alphaThreshold ?? 6;

  // Decode + ensure RGBA.
  const base = sharp(inputPath, { failOn: 'error' }).ensureAlpha();
  const meta = await base.metadata();
  if (!meta.width || !meta.height) {
    throw new Error(`Cannot read image dimensions for ${inputPath}`);
  }

  // Threshold near-transparent alpha to fully transparent so the
  // trim step finds a clean bounding box.
  const { data, info } = await base
    .raw()
    .toBuffer({ resolveWithObject: true });

  const px = Buffer.from(data); // RGBA
  for (let i = 3; i < px.length; i += 4) {
    if ((px[i] ?? 0) < threshold) px[i] = 0;
  }

  let img = sharp(px, {
    raw: { width: info.width, height: info.height, channels: 4 }
  });

  if (opts.recenter !== false) {
    // Find tight bounding box of non-transparent pixels.
    const bbox = findAlphaBBox(px, info.width, info.height);
    if (bbox) {
      img = img.extract({
        left: bbox.left, top: bbox.top,
        width: bbox.width, height: bbox.height
      });
    }
  }

  // Fit into the target canvas, centered, transparent background.
  const out = await img
    .resize({
      width: opts.width,
      height: opts.height,
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
      withoutEnlargement: false
    })
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toBuffer();

  await atomicWriteFile(outputPath, out);
}

interface BBox { left: number; top: number; width: number; height: number; }

function findAlphaBBox(rgba: Buffer, w: number, h: number): BBox | null {
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = rgba[(y * w + x) * 4 + 3] ?? 0;
      if (a > 0) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null; // fully transparent
  return { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}
