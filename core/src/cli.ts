#!/usr/bin/env node
// NFT Forge CLI.
//
// Subcommands:
//   nft-forge init       --dir <path> --name <n> --symbol <s> --supply <N>
//   nft-forge validate   --project <path>
//   nft-forge export launchmynft --project <path> --out <path>
//   nft-forge export local       --project <path> --out <path> [--supply N]
//   nft-forge phash      --file <path>

import path from 'node:path';
import { loadProject, createProject } from './project.js';
import { validateRules } from './rules/engine.js';
import { exportLaunchMyNft } from './export/launchmynft.js';
import { exportLocal } from './export/local.js';
import { pHash } from './image/phash.js';
import { logger } from './logger.js';

interface Args { _: string[]; opts: Record<string, string | boolean> }

function parseArgs(argv: string[]): Args {
  const out: Args = { _: [], opts: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) {
        out.opts[key] = true;
      } else {
        out.opts[key] = next;
        i++;
      }
    } else {
      out._.push(a);
    }
  }
  return out;
}

function need(args: Args, key: string): string {
  const v = args.opts[key];
  if (typeof v !== 'string' || v.length === 0) {
    throw new Error(`Missing required --${key}`);
  }
  return v;
}

function help(): void {
  process.stdout.write(`nft-forge — AI-assisted NFT collection generator

Usage:
  nft-forge init       --dir <path> --name <name> --symbol <SYM> --supply <N> [--canvas WxH]
  nft-forge validate   --project <path>
  nft-forge export launchmynft --project <path> --out <path>
  nft-forge export local       --project <path> --out <path> [--supply <N>] [--concurrency <N>]
  nft-forge phash      --file <path>
  nft-forge --help

Environment:
  OPENAI_API_KEY        OpenAI key (required for AI generation)
  NFT_FORGE_OFFLINE=1   Disable all network calls
  NFT_FORGE_LOG_LEVEL   error | warn | info (default) | debug
`);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.opts.help || args._.length === 0) { help(); return; }

  const cmd = args._[0];
  switch (cmd) {
    case 'init': {
      const dir = need(args, 'dir');
      const name = need(args, 'name');
      const symbol = need(args, 'symbol');
      const supply = parseInt(need(args, 'supply'), 10);
      const canvasOpt = args.opts.canvas;
      let canvas = { width: 1024, height: 1024 };
      if (typeof canvasOpt === 'string') {
        const m = /^(\d+)x(\d+)$/.exec(canvasOpt);
        if (!m) throw new Error('Invalid --canvas, expected WxH');
        canvas = { width: parseInt(m[1]!, 10), height: parseInt(m[2]!, 10) };
      }
      const handle = await createProject(dir, { name, symbol, supply, canvas });
      logger.info('project created', { root: handle.root, id: handle.config.id });
      return;
    }
    case 'validate': {
      const handle = await loadProject(need(args, 'project'));
      const issues = validateRules(handle.config);
      if (issues.length === 0) {
        logger.info('project valid', { name: handle.config.name });
      } else {
        for (const i of issues) logger.warn('issue', { ...i });
        process.exitCode = 1;
      }
      return;
    }
    case 'export': {
      const sub = args._[1];
      if (sub === 'launchmynft') {
        const handle = await loadProject(need(args, 'project'));
        const res = await exportLaunchMyNft(handle, { outDir: need(args, 'out') });
        logger.info('launchmynft export complete', { ...res });
        return;
      }
      if (sub === 'local') {
        const handle = await loadProject(need(args, 'project'));
        const supplyOpt = args.opts.supply;
        const concOpt = args.opts.concurrency;
        const res = await exportLocal(handle, {
          outDir: need(args, 'out'),
          ...(typeof supplyOpt === 'string' ? { supply: parseInt(supplyOpt, 10) } : {}),
          ...(typeof concOpt === 'string' ? { concurrency: parseInt(concOpt, 10) } : {})
        });
        logger.info('local export complete', { ...res });
        return;
      }
      throw new Error(`Unknown export target: ${sub}`);
    }
    case 'phash': {
      const file = path.resolve(need(args, 'file'));
      const h = await pHash(file);
      process.stdout.write(h + '\n');
      return;
    }
    default:
      help();
      process.exitCode = 2;
  }
}

main().catch((e: Error) => {
  logger.error('cli error', { msg: e.message });
  process.exitCode = 1;
});
