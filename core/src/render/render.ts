// Deterministic layer compositor. Stacks layers in z-index order on a
// transparent canvas and writes the chosen output format.

import sharp from 'sharp';
import { atomicWriteFile } from '../paths.js';
import type { ProjectConfig, TokenDNA } from '../types.js';
import { resolveAssetPath, type ProjectHandle } from '../project.js';

export interface RenderOptions {
  /** Override the output format (default = project.output.format). */
  format?: 'png' | 'jpeg' | 'webp';
  /** Override the output quality (default = project.output.quality). */
  quality?: number;
}

export async function renderToken(
  handle: ProjectHandle,
  dna: TokenDNA,
  outputPath: string,
  opts: RenderOptions = {}
): Promise<void> {
  const { config } = handle;
  const format = opts.format ?? config.output.format;
  const quality = opts.quality ?? config.output.quality;

  // Sort the picks by their category zIndex to guarantee draw order.
  const catById = new Map(config.categories.map(c => [c.id, c]));
  const ordered = [...dna.picks].sort((a, b) => {
    const za = catById.get(a.categoryId)?.zIndex ?? 0;
    const zb = catById.get(b.categoryId)?.zIndex ?? 0;
    return za - zb;
  });

  const composites: sharp.OverlayOptions[] = [];
  for (const p of ordered) {
    const cat = catById.get(p.categoryId);
    if (!cat) throw new Error(`Unknown category in DNA: ${p.categoryId}`);
    const variant = cat.variants.find(v => v.id === p.variantId);
    if (!variant) throw new Error(`Unknown variant in DNA: ${p.categoryId}/${p.variantId}`);
    const abs = resolveAssetPath(handle, variant.assetPath);
    composites.push({ input: abs, top: 0, left: 0 });
  }

  const base = sharp({
    create: {
      width: config.canvas.width,
      height: config.canvas.height,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 }
    }
  });

  let pipeline = composites.length > 0 ? base.composite(composites) : base;
  let buf: Buffer;
  switch (format) {
    case 'png':
      buf = await pipeline.png({ compressionLevel: 9 }).toBuffer();
      break;
    case 'jpeg':
      // JPEG has no alpha; flatten on white.
      pipeline = pipeline.flatten({ background: { r: 255, g: 255, b: 255 } });
      buf = await pipeline.jpeg({ quality, mozjpeg: true }).toBuffer();
      break;
    case 'webp':
      buf = await pipeline.webp({ quality }).toBuffer();
      break;
  }
  await atomicWriteFile(outputPath, buf);
}

export function tokenName(config: ProjectConfig, index: number): string {
  const n = (config.output.naming.kind === 'numeric'
    ? index + (config.output.naming.start - 1)
    : config.output.naming.kind === 'zero-padded'
      ? index + (config.output.naming.start - 1)
      : index);
  switch (config.output.naming.kind) {
    case 'numeric':       return String(n);
    case 'zero-padded':   return String(n).padStart(config.output.naming.width, '0');
    case 'template':      return config.output.naming.template.replace(/\{n\}/g, String(n));
  }
}
