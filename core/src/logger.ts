// Tiny structured logger that redacts secrets.
// We deliberately avoid pulling in a logging dependency.

export type LogLevel = 'error' | 'warn' | 'info' | 'debug';

const ORDER: Record<LogLevel, number> = { error: 0, warn: 1, info: 2, debug: 3 };

const SECRET_PATTERNS: RegExp[] = [
  /sk-[A-Za-z0-9_\-]{16,}/g,                       // OpenAI-style keys
  /Bearer\s+[A-Za-z0-9._\-]+/gi,                   // Bearer tokens
  /xox[baprs]-[A-Za-z0-9-]{10,}/g,                 // Slack
  /AKIA[0-9A-Z]{16}/g,                             // AWS access key
  /ghp_[A-Za-z0-9]{20,}/g,                         // GitHub PATs
  /[A-Za-z0-9_\-]{32,}\.[A-Za-z0-9_\-]{32,}\.[A-Za-z0-9_\-]{32,}/g // JWTs
];

export function redact(input: unknown): unknown {
  if (input == null) return input;
  if (typeof input === 'string') {
    let s = input;
    for (const re of SECRET_PATTERNS) s = s.replace(re, '[REDACTED]');
    return s;
  }
  if (Array.isArray(input)) return input.map(redact);
  if (typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      const lk = k.toLowerCase();
      if (
        lk.includes('key') || lk.includes('token') ||
        lk.includes('secret') || lk.includes('password') ||
        lk === 'authorization'
      ) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redact(v);
      }
    }
    return out;
  }
  return input;
}

export interface Logger {
  error(msg: string, meta?: Record<string, unknown>): void;
  warn(msg: string, meta?: Record<string, unknown>): void;
  info(msg: string, meta?: Record<string, unknown>): void;
  debug(msg: string, meta?: Record<string, unknown>): void;
  child(bindings: Record<string, unknown>): Logger;
}

function envLevel(): LogLevel {
  const raw = (process.env.NFT_FORGE_LOG_LEVEL ?? 'info').toLowerCase();
  if (raw === 'error' || raw === 'warn' || raw === 'info' || raw === 'debug') return raw;
  return 'info';
}

export function createLogger(bindings: Record<string, unknown> = {}): Logger {
  const minLevel = ORDER[envLevel()];
  function emit(level: LogLevel, msg: string, meta?: Record<string, unknown>): void {
    if (ORDER[level] > minLevel) return;
    const record = {
      ts: new Date().toISOString(),
      level,
      msg,
      ...bindings,
      ...(meta ?? {})
    };
    const safe = redact(record);
    const line = JSON.stringify(safe);
    if (level === 'error' || level === 'warn') {
      // eslint-disable-next-line no-console
      console.error(line);
    } else {
      // eslint-disable-next-line no-console
      console.log(line);
    }
  }
  return {
    error: (m, meta) => emit('error', m, meta),
    warn:  (m, meta) => emit('warn',  m, meta),
    info:  (m, meta) => emit('info',  m, meta),
    debug: (m, meta) => emit('debug', m, meta),
    child: (b) => createLogger({ ...bindings, ...b })
  };
}

export const logger = createLogger();
