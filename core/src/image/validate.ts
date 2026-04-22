// Image validation: dimensions, alpha channel, format, file size.

import fs from 'node:fs/promises';
import sharp from 'sharp';

export interface ImageValidationOptions {
  expectedWidth: number;
  expectedHeight: number;
  /** Hard cap on file size (bytes). */
  maxBytes?: number;
  /** True for layer assets (alpha required). False for final output. */
  requireAlpha?: boolean;
  /** Allowed format(s). */
  allowedFormats?: Array<'png' | 'jpeg' | 'webp'>;
}

export interface ImageValidationIssue {
  code: string;
  message: string;
}

const DEFAULT_MAX_BYTES = 32 * 1024 * 1024; // 32 MB hard cap

export async function validateImage(
  filePath: string,
  opts: ImageValidationOptions
): Promise<ImageValidationIssue[]> {
  const issues: ImageValidationIssue[] = [];
  const stat = await fs.stat(filePath);
  if (stat.size > (opts.maxBytes ?? DEFAULT_MAX_BYTES)) {
    issues.push({ code: 'too_large', message: `File ${filePath} exceeds ${opts.maxBytes ?? DEFAULT_MAX_BYTES} bytes` });
    return issues;
  }
  let meta;
  try {
    meta = await sharp(filePath, { failOn: 'error' }).metadata();
  } catch (e) {
    issues.push({ code: 'unreadable', message: `Cannot decode ${filePath}: ${(e as Error).message}` });
    return issues;
  }
  const fmt = meta.format;
  const allowed = opts.allowedFormats ?? ['png'];
  if (!fmt || !(allowed as string[]).includes(fmt)) {
    issues.push({ code: 'bad_format', message: `Unsupported format ${fmt} (allowed: ${allowed.join(',')})` });
  }
  if (meta.width !== opts.expectedWidth || meta.height !== opts.expectedHeight) {
    issues.push({
      code: 'wrong_size',
      message: `Expected ${opts.expectedWidth}x${opts.expectedHeight}, got ${meta.width}x${meta.height}`
    });
  }
  if (opts.requireAlpha) {
    const hasAlpha = meta.hasAlpha === true || (meta.channels ?? 0) >= 4;
    if (!hasAlpha) {
      issues.push({ code: 'no_alpha', message: 'Image lacks an alpha channel' });
    }
  }
  return issues;
}
