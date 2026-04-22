// Average-hash perceptual hash (aHash) — small, fast, good enough for
// detecting accidental near-duplicate trait variants.
// Returns 64 bits as a 16-char lowercase hex string.

import sharp from 'sharp';

export async function pHash(filePath: string): Promise<string> {
  const { data, info } = await sharp(filePath, { failOn: 'error' })
    .removeAlpha()
    .grayscale()
    .resize(8, 8, { fit: 'fill' })
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (info.width !== 8 || info.height !== 8) {
    throw new Error('pHash resize produced unexpected size');
  }
  let sum = 0;
  for (let i = 0; i < 64; i++) sum += data[i] ?? 0;
  const avg = sum / 64;
  let bits = 0n;
  for (let i = 0; i < 64; i++) {
    if ((data[i] ?? 0) >= avg) bits |= 1n << BigInt(63 - i);
  }
  return bits.toString(16).padStart(16, '0');
}

/** Hamming distance between two equal-length hex hashes. */
export function hammingHex(a: string, b: string): number {
  if (a.length !== b.length) throw new Error('hash length mismatch');
  let d = 0;
  for (let i = 0; i < a.length; i++) {
    const x = parseInt(a[i]!, 16) ^ parseInt(b[i]!, 16);
    d += POPCOUNT4[x] ?? 0;
  }
  return d;
}

const POPCOUNT4 = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];
