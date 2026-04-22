// Project file IO: atomic load + save with full schema validation.

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { atomicWriteFile, ensureDir, safeJoin } from './paths.js';
import { validateProjectConfig } from './schemas.js';
import type { ProjectConfig } from './types.js';

export const PROJECT_FILE = 'project.json';
export const ASSETS_DIR = 'assets';

export interface ProjectHandle {
  /** Absolute path to the project root directory. */
  root: string;
  /** Parsed config. */
  config: ProjectConfig;
}

export async function loadProject(rootDir: string): Promise<ProjectHandle> {
  // npm sets INIT_CWD to the original working directory when scripts are
  // invoked via `npm run -w`. Honour it so relative paths resolve from
  // where the user actually typed the command.
  const baseCwd = process.env.INIT_CWD ?? process.cwd();
  const abs = path.isAbsolute(rootDir) ? rootDir : path.resolve(baseCwd, rootDir);
  const file = path.join(abs, PROJECT_FILE);
  const raw = await fs.readFile(file, 'utf8');
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    throw new Error(`Project file is not valid JSON (${file}): ${(e as Error).message}`);
  }
  validateProjectConfig(parsed);
  return { root: abs, config: parsed };
}

export async function saveProject(handle: ProjectHandle): Promise<void> {
  const updated: ProjectConfig = {
    ...handle.config,
    updatedAt: new Date().toISOString()
  };
  validateProjectConfig(updated);
  await ensureDir(handle.root);
  await atomicWriteFile(
    path.join(handle.root, PROJECT_FILE),
    JSON.stringify(updated, null, 2)
  );
  handle.config = updated;
}

/** Make a fresh project on disk. Does not generate any AI content. */
export async function createProject(rootDir: string, init: {
  name: string;
  symbol: string;
  supply: number;
  canvas?: { width: number; height: number };
}): Promise<ProjectHandle> {
  const baseCwd = process.env.INIT_CWD ?? process.cwd();
  const abs = path.isAbsolute(rootDir) ? rootDir : path.resolve(baseCwd, rootDir);
  await ensureDir(abs);
  await ensureDir(path.join(abs, ASSETS_DIR));
  const now = new Date().toISOString();
  const config: ProjectConfig = {
    schemaVersion: 1,
    id: crypto.randomUUID(),
    name: init.name,
    symbol: init.symbol,
    descriptionTemplate: `${init.name} #{n}`,
    supply: init.supply,
    canvas: init.canvas ?? { width: 1024, height: 1024 },
    output: {
      format: 'png',
      quality: 90,
      naming: { kind: 'zero-padded', start: 1, width: 4 }
    },
    categories: [],
    rules: [],
    seed: crypto.randomBytes(16).toString('hex'),
    createdAt: now,
    updatedAt: now
  };
  const handle: ProjectHandle = { root: abs, config };
  await saveProject(handle);
  return handle;
}

/** Resolve an asset path declared in a variant safely against the project root. */
export function resolveAssetPath(handle: ProjectHandle, posixRelPath: string): string {
  // Project files always store POSIX paths; convert for the host.
  const native = posixRelPath.split('/').join(path.sep);
  return safeJoin(handle.root, native);
}
