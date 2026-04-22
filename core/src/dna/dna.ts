// Deterministic seeded RNG + DNA hashing.
// We use SHA-256 of (seed || counter) as a stream of bytes — slow but
// trivially reproducible across machines and language runtimes.

import crypto from 'node:crypto';
import type { ProjectConfig, TokenDNA } from '../types.js';

export interface Rng {
  /** Uniform float in [0, 1). */
  next(): number;
  /** Integer in [0, n). */
  int(n: number): number;
  /** Pick by positive weights; returns index. */
  weightedPick(weights: number[]): number;
}

export function createRng(seed: string): Rng {
  let counter = 0;
  let buf = Buffer.alloc(0);
  let cursor = 0;

  function refill(): void {
    buf = crypto.createHash('sha256')
      .update(seed)
      .update(Buffer.from(String(counter++)))
      .digest();
    cursor = 0;
  }

  function nextU32(): number {
    if (cursor + 4 > buf.length) refill();
    const v = buf.readUInt32BE(cursor);
    cursor += 4;
    return v >>> 0;
  }

  return {
    next(): number {
      // 53-bit float from two u32s.
      const hi = nextU32() & 0x1fffff; // 21 bits
      const lo = nextU32();            // 32 bits
      return (hi * 0x100000000 + lo) / 0x20000000000000;
    },
    int(n: number): number {
      if (!Number.isInteger(n) || n <= 0) throw new RangeError('int(n>0)');
      // Rejection sampling for unbiased modulo.
      const limit = Math.floor(0x100000000 / n) * n;
      // eslint-disable-next-line no-constant-condition
      while (true) {
        const r = nextU32();
        if (r < limit) return r % n;
      }
    },
    weightedPick(weights: number[]): number {
      let total = 0;
      for (const w of weights) {
        if (!Number.isFinite(w) || w < 0) throw new RangeError('weight must be finite >= 0');
        total += w;
      }
      if (total <= 0) throw new RangeError('weights sum to 0');
      let r = this.next() * total;
      for (let i = 0; i < weights.length; i++) {
        r -= weights[i] ?? 0;
        if (r < 0) return i;
      }
      return weights.length - 1;
    }
  };
}

/** Deterministic, canonical hash of a DNA pick set. */
export function dnaHash(picks: TokenDNA['picks']): string {
  const sorted = [...picks].sort((a, b) => a.categoryId.localeCompare(b.categoryId));
  const canonical = sorted.map(p => `${p.categoryId}=${p.variantId}`).join('|');
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

/** Build the per-token RNG seed by combining project seed + token index. */
export function tokenSeed(project: ProjectConfig, index: number): string {
  return `${project.seed}::token::${index}`;
}
