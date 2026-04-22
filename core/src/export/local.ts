// Local export — full collection rendering (mode B).

import path from 'node:path';
import { atomicWriteFile, ensureDir } from '../paths.js';
import type { TokenDNA, TokenMetadata } from '../types.js';
import { validateTokenMetadata } from '../schemas.js';
import { generateCollection, validateRules } from '../rules/engine.js';
import { renderToken, tokenName } from '../render/render.js';
import type { ProjectHandle } from '../project.js';

export interface LocalExportOptions {
  outDir: string;
  /** Override project supply if you want to render fewer tokens for testing. */
  supply?: number;
  /** Concurrency for rendering. */
  concurrency?: number;
}

export interface LocalExportResult {
  imagesDir: string;
  metadataDir: string;
  manifestPath: string;
  statsPath: string;
  count: number;
}

export async function exportLocal(
  handle: ProjectHandle,
  opts: LocalExportOptions
): Promise<LocalExportResult> {
  const { config } = handle;

  // Pre-flight validation.
  const issues = validateRules(config);
  if (issues.length > 0) {
    throw new Error(`Project has ${issues.length} validation issue(s): ${JSON.stringify(issues)}`);
  }

  const supply = opts.supply ?? config.supply;
  if (!Number.isInteger(supply) || supply <= 0) {
    throw new Error(`Invalid supply: ${supply}`);
  }

  const baseCwd = process.env.INIT_CWD ?? process.cwd();
  const outRoot = path.isAbsolute(opts.outDir) ? opts.outDir : path.resolve(baseCwd, opts.outDir);
  const imagesDir = path.join(outRoot, 'images');
  const metadataDir = path.join(outRoot, 'metadata');
  await ensureDir(imagesDir);
  await ensureDir(metadataDir);

  const ext = config.output.format;
  const dnas = generateCollection(config, supply);

  const concurrency = Math.max(1, Math.min(opts.concurrency ?? 4, 16));
  await runConcurrent(dnas, concurrency, async (dna) => {
    const name = tokenName(config, dna.index);
    const imagePath = path.join(imagesDir, `${name}.${ext}`);
    await renderToken(handle, dna, imagePath);

    const metadata = buildMetadata(handle, dna, name, ext);
    validateTokenMetadata(metadata);
    await atomicWriteFile(
      path.join(metadataDir, `${name}.json`),
      JSON.stringify(metadata, null, 2)
    );
  });

  const stats = computeStats(dnas, handle);
  const manifest = {
    schemaVersion: 1 as const,
    generatedBy: 'nft-forge' as const,
    generatedAt: new Date().toISOString(),
    projectId: config.id,
    collectionName: config.name,
    symbol: config.symbol,
    supply,
    seed: config.seed,
    canvas: { ...config.canvas },
    output: { format: ext, quality: config.output.quality }
  };
  const manifestPath = path.join(outRoot, 'manifest.json');
  const statsPath = path.join(outRoot, 'stats.json');
  await atomicWriteFile(manifestPath, JSON.stringify(manifest, null, 2));
  await atomicWriteFile(statsPath, JSON.stringify(stats, null, 2));

  return {
    imagesDir, metadataDir, manifestPath, statsPath,
    count: dnas.length
  };
}

function buildMetadata(
  handle: ProjectHandle, dna: TokenDNA, name: string, ext: string
): TokenMetadata {
  const { config } = handle;
  const catById = new Map(config.categories.map(c => [c.id, c]));
  const attrs = dna.picks.map(p => {
    const cat = catById.get(p.categoryId)!;
    const v = cat.variants.find(x => x.id === p.variantId)!;
    return { trait_type: cat.name, value: v.name };
  });
  const md: TokenMetadata = {
    name: `${config.name} #${dna.index}`,
    description: config.descriptionTemplate.replace(/\{n\}/g, String(dna.index)),
    image: `images/${name}.${ext}`,
    attributes: attrs,
    forge: { projectId: config.id, seed: config.seed, dnaHash: dna.hash }
  };
  if (config.externalUrlTemplate) {
    md.external_url = config.externalUrlTemplate.replace(/\{n\}/g, String(dna.index));
  }
  return md;
}

function computeStats(dnas: TokenDNA[], handle: ProjectHandle) {
  const catById = new Map(handle.config.categories.map(c => [c.id, c]));
  const counts: Record<string, Record<string, number>> = {};
  for (const dna of dnas) {
    for (const p of dna.picks) {
      const cat = catById.get(p.categoryId);
      const v = cat?.variants.find(x => x.id === p.variantId);
      if (!cat || !v) continue;
      const c = counts[cat.name] ??= {};
      c[v.name] = (c[v.name] ?? 0) + 1;
    }
  }
  return { total: dnas.length, traits: counts };
}

async function runConcurrent<T>(items: T[], n: number, fn: (item: T) => Promise<void>): Promise<void> {
  let i = 0;
  const workers = Array.from({ length: n }, async () => {
    while (true) {
      const idx = i++;
      if (idx >= items.length) return;
      await fn(items[idx]!);
    }
  });
  await Promise.all(workers);
}
