// LaunchMyNFT export.
//
// LaunchMyNFT consumes a layered folder structure where:
//   <Collection>/<TraitName>/<RarityLabel>/<file>.png
// We also write a sidecar `manifest.json` (next to the collection
// folder) capturing layer order, weights, and rules — useful when
// re-importing the collection or for local rendering.

import fs from 'node:fs/promises';
import path from 'node:path';
import { atomicWriteFile, ensureDir, sanitizeSegment, sha256File } from '../paths.js';
import type { ExportManifest } from '../types.js';
import { validateExportManifest } from '../schemas.js';
import { resolveAssetPath, type ProjectHandle } from '../project.js';
import { validateImage } from '../image/validate.js';
import { validateRules } from '../rules/engine.js';

export interface LaunchMyNftExportOptions {
  /** Absolute output directory. Will create `<outDir>/<collectionName>`. */
  outDir: string;
  /** If true, run image validation (size + alpha) before exporting. Default true. */
  validateAssets?: boolean;
  /** If true, fail when any required category is empty or rules are invalid. Default true. */
  strict?: boolean;
}

export interface LaunchMyNftExportResult {
  collectionDir: string;
  manifestPath: string;
  fileCount: number;
  warnings: string[];
}

export async function exportLaunchMyNft(
  handle: ProjectHandle,
  opts: LaunchMyNftExportOptions
): Promise<LaunchMyNftExportResult> {
  const { config } = handle;
  const warnings: string[] = [];

  // Pre-flight rule + structural validation.
  const issues = validateRules(config);
  const fatal = issues.filter(i => i.code !== 'wildcard_max');
  if (fatal.length > 0 && (opts.strict ?? true)) {
    throw new Error(`Project has ${fatal.length} validation issue(s): ${JSON.stringify(fatal)}`);
  }

  const baseCwd = process.env.INIT_CWD ?? process.cwd();
  const outResolved = path.isAbsolute(opts.outDir) ? opts.outDir : path.resolve(baseCwd, opts.outDir);
  const collectionDir = path.join(outResolved, sanitizeSegment(config.name));
  await ensureDir(collectionDir);

  // LaunchMyNFT is happiest with an empty collection folder.
  await assertEmptyOrEmpty(collectionDir);

  const manifest: ExportManifest = {
    schemaVersion: 1,
    generatedBy: 'nft-forge',
    generatedAt: new Date().toISOString(),
    projectId: config.id,
    collectionName: config.name,
    symbol: config.symbol,
    canvas: { ...config.canvas },
    layers: [],
    rules: config.rules
  };

  let fileCount = 0;
  const validate = opts.validateAssets ?? true;

  for (const cat of [...config.categories].sort((a, b) => a.zIndex - b.zIndex)) {
    if (cat.variants.length === 0) {
      if (cat.optional) {
        warnings.push(`Category "${cat.name}" is optional and empty; skipping.`);
        manifest.layers.push({ name: sanitizeSegment(cat.name), zIndex: cat.zIndex, optional: true, variants: [] });
        continue;
      }
      throw new Error(`Required category "${cat.name}" has no variants; cannot export.`);
    }
    const catSeg = sanitizeSegment(cat.name);
    const catDir = path.join(collectionDir, catSeg);
    await ensureDir(catDir);

    const layerEntry: ExportManifest['layers'][number] = {
      name: catSeg,
      zIndex: cat.zIndex,
      optional: cat.optional,
      variants: []
    };

    // Detect duplicate variant filenames within the same rarity tier.
    const seen = new Set<string>();

    for (const v of cat.variants) {
      const src = resolveAssetPath(handle, v.assetPath);
      if (validate) {
        const probs = await validateImage(src, {
          expectedWidth: config.canvas.width,
          expectedHeight: config.canvas.height,
          requireAlpha: true,
          allowedFormats: ['png']
        });
        if (probs.length > 0) {
          throw new Error(
            `Asset "${v.name}" failed validation: ${probs.map(p => p.message).join('; ')}`
          );
        }
      }
      const raritySeg = sanitizeSegment(v.rarity.label);
      const rarityDir = path.join(catDir, raritySeg);
      await ensureDir(rarityDir);

      const baseName = sanitizeSegment(v.name);
      let fileName = `${baseName}.png`;
      let dedupeIx = 1;
      const dupKey = `${raritySeg}/${fileName}`;
      while (seen.has(`${raritySeg}/${fileName}`)) {
        fileName = `${baseName}_${++dedupeIx}.png`;
      }
      seen.add(`${raritySeg}/${fileName}`);
      void dupKey;

      const dst = path.join(rarityDir, fileName);
      await copyFile(src, dst);
      const sha = await sha256File(dst);
      fileCount++;

      layerEntry.variants.push({
        name: baseName,
        rarity: { label: raritySeg, weight: v.rarity.weight },
        file: `${catSeg}/${raritySeg}/${fileName}`,
        sha256: sha
      });
    }
    manifest.layers.push(layerEntry);
  }

  validateExportManifest(manifest);
  const manifestPath = path.join(collectionDir, 'manifest.json');
  await atomicWriteFile(manifestPath, JSON.stringify(manifest, null, 2));

  return { collectionDir, manifestPath, fileCount, warnings };
}

async function assertEmptyOrEmpty(dir: string): Promise<void> {
  let entries: string[] = [];
  try { entries = await fs.readdir(dir); } catch { return; }
  if (entries.length > 0) {
    throw new Error(
      `Refusing to export into non-empty directory: ${dir}. Move or delete existing contents first.`
    );
  }
}

async function copyFile(src: string, dst: string): Promise<void> {
  const data = await fs.readFile(src);
  await atomicWriteFile(dst, data);
}
