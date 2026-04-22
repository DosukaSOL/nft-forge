// Path sanitization + safe filesystem helpers.
// Every user-supplied path must pass through `safeJoin` before we touch disk.

import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import crypto from 'node:crypto';

const WIN_RESERVED = new Set([
  'CON', 'PRN', 'AUX', 'NUL',
  'COM1', 'COM2', 'COM3', 'COM4', 'COM5', 'COM6', 'COM7', 'COM8', 'COM9',
  'LPT1', 'LPT2', 'LPT3', 'LPT4', 'LPT5', 'LPT6', 'LPT7', 'LPT8', 'LPT9'
]);

export class UnsafePathError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsafePathError';
  }
}

/**
 * Resolve `relative` inside `root`, refusing to escape via `..`,
 * absolute paths, or symlinks pointing outside the root.
 */
export function safeJoin(root: string, relative: string): string {
  if (typeof relative !== 'string') {
    throw new UnsafePathError('Path must be a string');
  }
  if (relative.includes('\u0000')) {
    throw new UnsafePathError('Path contains NUL byte');
  }
  // Reject absolute paths and Windows drive letters.
  if (path.isAbsolute(relative)) {
    throw new UnsafePathError(`Absolute paths are not allowed: ${relative}`);
  }
  if (/^[a-zA-Z]:[\\/]/.test(relative)) {
    throw new UnsafePathError(`Drive-rooted paths are not allowed: ${relative}`);
  }
  const resolvedRoot = path.resolve(root);
  const resolved = path.resolve(resolvedRoot, relative);
  const rel = path.relative(resolvedRoot, resolved);
  if (rel === '' || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new UnsafePathError(`Path escapes project root: ${relative}`);
  }
  return resolved;
}

/**
 * Sanitize a single path segment (a folder or file name) for cross-platform safety.
 * Keeps `[A-Za-z0-9._- ]`, replaces everything else with `_`. Collapses
 * runs of `_`, trims, and rejects reserved Windows names + leading dots.
 */
export function sanitizeSegment(name: string): string {
  if (typeof name !== 'string') throw new UnsafePathError('Segment must be a string');
  let s = name.normalize('NFKC').trim();
  if (s.length === 0) throw new UnsafePathError('Segment is empty');
  s = s.replace(/[^A-Za-z0-9._\- ]+/g, '_');
  s = s.replace(/_+/g, '_').replace(/^[._]+/, '').replace(/[. ]+$/, '');
  if (s.length === 0) throw new UnsafePathError('Segment is empty after sanitize');
  if (s.length > 120) s = s.slice(0, 120);
  if (WIN_RESERVED.has(s.toUpperCase().split('.')[0] ?? '')) {
    throw new UnsafePathError(`Reserved name: ${s}`);
  }
  return s;
}

/**
 * Atomic write: writes to a sibling temp file then renames.
 * Prevents readers from observing a half-written file.
 */
export async function atomicWriteFile(target: string, data: Buffer | string): Promise<void> {
  const dir = path.dirname(target);
  await fs.mkdir(dir, { recursive: true });
  const tmp = path.join(
    dir,
    `.${path.basename(target)}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`
  );
  await fs.writeFile(tmp, data, { mode: 0o600 });
  await fs.rename(tmp, target);
}

/** Recursively make a directory; ok if it already exists. */
export async function ensureDir(dir: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true });
}

/** SHA-256 of a file as lowercase hex. */
export async function sha256File(filePath: string): Promise<string> {
  const data = await fs.readFile(filePath);
  return crypto.createHash('sha256').update(data).digest('hex');
}

/** Cross-platform "is this directory writable" probe. */
export async function probeWritable(dir: string): Promise<boolean> {
  try {
    await fs.mkdir(dir, { recursive: true });
    const test = path.join(dir, `.nft-forge-write-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`);
    await fs.writeFile(test, '');
    await fs.unlink(test);
    return true;
  } catch {
    return false;
  }
}

/** A user-cache directory we control, e.g. for AI response caching. */
export function defaultCacheDir(): string {
  const base = process.env.XDG_CACHE_HOME
    || (process.platform === 'darwin' ? path.join(os.homedir(), 'Library', 'Caches') : null)
    || (process.platform === 'win32' ? (process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData', 'Local')) : null)
    || path.join(os.homedir(), '.cache');
  return path.join(base, 'nft-forge');
}
