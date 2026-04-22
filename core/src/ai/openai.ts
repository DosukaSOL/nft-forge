// Thin OpenAI wrapper used by the AI generation pipeline.
//
// - Reads OPENAI_API_KEY from the environment, never from project files.
// - Honours NFT_FORGE_OFFLINE=1 by refusing to make any network call.
// - Retries transient errors with exponential backoff.
// - Writes images to disk via atomicWriteFile.

import OpenAI from 'openai';
import { atomicWriteFile } from '../paths.js';
import { logger } from '../logger.js';

export interface AiClientOptions {
  apiKey?: string;
  baseURL?: string;
  organization?: string;
  imageModel?: string;
  textModel?: string;
  timeoutMs?: number;
  maxRetries?: number;
}

export class OfflineError extends Error {
  constructor() { super('NFT_FORGE_OFFLINE is set; refusing to make network call.'); this.name = 'OfflineError'; }
}

export class AiClient {
  private readonly client: OpenAI;
  readonly imageModel: string;
  readonly textModel: string;
  private readonly maxRetries: number;

  constructor(opts: AiClientOptions = {}) {
    const apiKey = opts.apiKey ?? process.env.OPENAI_API_KEY ?? '';
    if (!apiKey && process.env.NFT_FORGE_OFFLINE !== '1') {
      throw new Error('OPENAI_API_KEY is not set');
    }
    const cfg: ConstructorParameters<typeof OpenAI>[0] = {
      apiKey: apiKey || 'offline',
      timeout: opts.timeoutMs ?? 120_000,
      maxRetries: 0 // we handle retries ourselves
    };
    if (opts.baseURL ?? process.env.OPENAI_BASE_URL) {
      cfg.baseURL = (opts.baseURL ?? process.env.OPENAI_BASE_URL)!;
    }
    if (opts.organization ?? process.env.OPENAI_ORG) {
      cfg.organization = (opts.organization ?? process.env.OPENAI_ORG)!;
    }
    this.client = new OpenAI(cfg);
    this.imageModel = opts.imageModel ?? process.env.NFT_FORGE_IMAGE_MODEL ?? 'gpt-image-1';
    this.textModel = opts.textModel ?? process.env.NFT_FORGE_TEXT_MODEL ?? 'gpt-4o-mini';
    this.maxRetries = opts.maxRetries ?? 3;
  }

  /** Generate an image and write it to disk as PNG. */
  async generateImageToFile(prompt: string, outputPath: string, opts: {
    width: number; height: number;
  }): Promise<void> {
    if (process.env.NFT_FORGE_OFFLINE === '1') throw new OfflineError();
    const size = pickSize(opts.width, opts.height);
    const log = logger.child({ op: 'image.generate', size });
    log.info('requesting image', { promptLen: prompt.length });

    const res = await this.withRetry(async () => {
      return this.client.images.generate({
        model: this.imageModel,
        prompt,
        size,
        n: 1,
        // Image API returns base64 by default for gpt-image-1
        response_format: 'b64_json' as never
      } as never);
    });

    type ImageData = { b64_json?: string; url?: string };
    const data = (res as { data?: ImageData[] }).data?.[0];
    if (!data) throw new Error('Image API returned no data');
    if (data.b64_json) {
      await atomicWriteFile(outputPath, Buffer.from(data.b64_json, 'base64'));
    } else if (data.url) {
      const r = await fetch(data.url);
      if (!r.ok) throw new Error(`Failed to fetch image url: ${r.status}`);
      const buf = Buffer.from(await r.arrayBuffer());
      await atomicWriteFile(outputPath, buf);
    } else {
      throw new Error('Image API returned neither b64_json nor url');
    }
    log.info('image written', { path: outputPath });
  }

  /** Short text helper for prompt scaffolding. */
  async completeText(system: string, user: string): Promise<string> {
    if (process.env.NFT_FORGE_OFFLINE === '1') throw new OfflineError();
    const res = await this.withRetry(async () => {
      return this.client.chat.completions.create({
        model: this.textModel,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user }
        ],
        temperature: 0.4
      });
    });
    return res.choices[0]?.message?.content ?? '';
  }

  private async withRetry<T>(fn: () => Promise<T>): Promise<T> {
    let lastErr: unknown;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        return await fn();
      } catch (e) {
        lastErr = e;
        const status = (e as { status?: number }).status;
        const transient = status === 429 || (status !== undefined && status >= 500);
        if (!transient || attempt === this.maxRetries) break;
        const wait = 500 * Math.pow(2, attempt) + Math.floor(Math.random() * 250);
        logger.warn('AI request failed, retrying', { attempt, wait, status });
        await new Promise(r => setTimeout(r, wait));
      }
    }
    throw lastErr;
  }
}

function pickSize(w: number, h: number): '1024x1024' | '1024x1536' | '1536x1024' {
  if (w === h) return '1024x1024';
  return w > h ? '1536x1024' : '1024x1536';
}
