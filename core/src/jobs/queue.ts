// Persistent background job queue.
//
// - Stores state on disk so jobs can be resumed after a crash.
// - Atomic state writes.
// - Concurrency control + retries.
// - No timers run after `stop()`.

import path from 'node:path';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import { atomicWriteFile, ensureDir } from '../paths.js';
import type { JobKind, JobState, JobStatus } from '../types.js';
import { logger } from '../logger.js';

export type JobHandler<I = unknown, O = unknown> = (
  input: I,
  ctx: { onProgress: (p: number) => void; signal: AbortSignal }
) => Promise<O>;

export interface JobQueueOptions {
  /** Directory for state file + per-job logs. */
  dir: string;
  concurrency?: number;
  maxAttempts?: number;
}

export class JobQueue {
  private readonly dir: string;
  private readonly stateFile: string;
  private readonly concurrency: number;
  private readonly maxAttempts: number;
  private readonly handlers = new Map<JobKind, JobHandler>();
  private readonly aborters = new Map<string, AbortController>();
  private readonly jobs = new Map<string, JobState>();
  private running = 0;
  private stopped = false;
  private flushPromise: Promise<void> | null = null;

  constructor(opts: JobQueueOptions) {
    this.dir = opts.dir;
    this.stateFile = path.join(opts.dir, 'jobs.json');
    this.concurrency = Math.max(1, Math.min(opts.concurrency ?? 2, 16));
    this.maxAttempts = opts.maxAttempts ?? 3;
  }

  register<I, O>(kind: JobKind, handler: JobHandler<I, O>): void {
    this.handlers.set(kind, handler as JobHandler);
  }

  async load(): Promise<void> {
    await ensureDir(this.dir);
    try {
      const raw = await fs.readFile(this.stateFile, 'utf8');
      const arr = JSON.parse(raw) as JobState[];
      for (const j of arr) this.jobs.set(j.id, j);
      // Re-queue anything that was running when we crashed.
      for (const j of this.jobs.values()) {
        if (j.status === 'running') {
          j.status = 'queued';
          j.updatedAt = new Date().toISOString();
        }
      }
      await this.flush();
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
    }
  }

  list(): JobState[] { return [...this.jobs.values()]; }
  get(id: string): JobState | undefined { return this.jobs.get(id); }

  async enqueue(kind: JobKind, input: Record<string, unknown>): Promise<JobState> {
    if (!this.handlers.has(kind)) throw new Error(`No handler registered for job kind: ${kind}`);
    const now = new Date().toISOString();
    const job: JobState = {
      id: crypto.randomUUID(),
      kind, status: 'queued', progress: 0, attempts: 0,
      createdAt: now, updatedAt: now, input
    };
    this.jobs.set(job.id, job);
    await this.flush();
    queueMicrotask(() => this.tick());
    return job;
  }

  cancel(id: string): boolean {
    const j = this.jobs.get(id);
    if (!j) return false;
    if (j.status === 'done' || j.status === 'cancelled') return false;
    const ac = this.aborters.get(id);
    if (ac) ac.abort();
    j.status = 'cancelled';
    j.updatedAt = new Date().toISOString();
    void this.flush();
    return true;
  }

  async stop(): Promise<void> {
    this.stopped = true;
    for (const ac of this.aborters.values()) ac.abort();
    if (this.flushPromise) await this.flushPromise;
  }

  private tick(): void {
    if (this.stopped) return;
    while (this.running < this.concurrency) {
      const next = this.pickNext();
      if (!next) break;
      this.run(next);
    }
  }

  private pickNext(): JobState | undefined {
    for (const j of this.jobs.values()) if (j.status === 'queued') return j;
    return undefined;
  }

  private async run(job: JobState): Promise<void> {
    const handler = this.handlers.get(job.kind);
    if (!handler) {
      job.status = 'error';
      job.error = `No handler for ${job.kind}`;
      job.updatedAt = new Date().toISOString();
      await this.flush();
      return;
    }
    this.running++;
    job.status = 'running';
    job.attempts += 1;
    job.updatedAt = new Date().toISOString();
    await this.flush();

    const ac = new AbortController();
    this.aborters.set(job.id, ac);
    try {
      const out = await handler(job.input, {
        onProgress: (p) => {
          job.progress = Math.max(0, Math.min(1, p));
          job.updatedAt = new Date().toISOString();
          void this.flush();
        },
        signal: ac.signal
      });
      job.status = 'done';
      job.progress = 1;
      job.output = (out as Record<string, unknown>) ?? {};
    } catch (e) {
      const msg = (e as Error).message ?? String(e);
      logger.warn('job failed', { jobId: job.id, attempt: job.attempts, msg });
      if (ac.signal.aborted) {
        job.status = 'cancelled';
      } else if (job.attempts < this.maxAttempts) {
        job.status = 'queued';
      } else {
        job.status = 'error';
        job.error = msg;
      }
    } finally {
      this.aborters.delete(job.id);
      this.running--;
      job.updatedAt = new Date().toISOString();
      await this.flush();
      this.tick();
    }
  }

  private flush(): Promise<void> {
    // Coalesce concurrent flushes.
    if (this.flushPromise) return this.flushPromise;
    this.flushPromise = (async () => {
      try {
        const arr = [...this.jobs.values()];
        await atomicWriteFile(this.stateFile, JSON.stringify(arr, null, 2));
      } finally {
        this.flushPromise = null;
      }
    })();
    return this.flushPromise;
  }
}
