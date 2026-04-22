// Rules engine — applies conflicts, requires, and maxUsage rules
// while picking weighted variants for each category.

import type {
  ProjectConfig, TraitRule, TraitConflictRule, TraitRequiresRule,
  TraitMaxUsageRule, TraitRef, TokenDNA, LayerCategory, TraitVariant
} from '../types.js';
import { createRng, dnaHash, tokenSeed, type Rng } from '../dna/dna.js';

export class RulesError extends Error {
  constructor(msg: string) { super(msg); this.name = 'RulesError'; }
}

export interface ValidationIssue {
  code: string;
  message: string;
  path?: string;
}

/**
 * Static validation of the rules + categories: catches rule cycles,
 * impossible requires, references to unknown traits, weight problems.
 */
export function validateRules(project: ProjectConfig): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const catById = new Map<string, LayerCategory>();
  for (const c of project.categories) catById.set(c.id, c);

  function refExists(ref: TraitRef): boolean {
    const cat = catById.get(ref.categoryId);
    if (!cat) return false;
    if (ref.variantId === '*') return true;
    return cat.variants.some(v => v.id === ref.variantId);
  }

  for (let i = 0; i < project.rules.length; i++) {
    const r = project.rules[i]!;
    const base = `rules[${i}]`;
    switch (r.kind) {
      case 'conflict': {
        if (!refExists(r.a)) issues.push({ code: 'unknown_ref', message: `Unknown ref a`, path: base });
        if (!refExists(r.b)) issues.push({ code: 'unknown_ref', message: `Unknown ref b`, path: base });
        if (sameRef(r.a, r.b)) issues.push({ code: 'self_conflict', message: `Trait conflicts with itself`, path: base });
        break;
      }
      case 'requires': {
        if (!refExists(r.if)) issues.push({ code: 'unknown_ref', message: `Unknown ref if`, path: base });
        if (!refExists(r.then)) issues.push({ code: 'unknown_ref', message: `Unknown ref then`, path: base });
        if (sameRef(r.if, r.then)) issues.push({ code: 'self_require', message: `Trait requires itself`, path: base });
        if (r.then.variantId === '*') {
          // requires-any-variant is OK as long as the category exists.
        }
        break;
      }
      case 'maxUsage': {
        if (!refExists(r.target)) issues.push({ code: 'unknown_ref', message: `Unknown target`, path: base });
        if (r.target.variantId === '*') issues.push({ code: 'wildcard_max', message: `maxUsage requires a concrete variant`, path: base });
        break;
      }
    }
  }

  // Categories: at least one variant per non-optional category.
  for (const c of project.categories) {
    if (!c.optional && c.variants.length === 0) {
      issues.push({
        code: 'empty_required_category',
        message: `Required category "${c.name}" has no variants`,
        path: `categories.${c.id}`
      });
    }
    // Weight sanity.
    let total = 0;
    for (const v of c.variants) total += v.rarity.weight;
    if (c.variants.length > 0 && total <= 0) {
      issues.push({
        code: 'invalid_weights',
        message: `Category "${c.name}" has non-positive total weight`,
        path: `categories.${c.id}`
      });
    }
  }

  // Detect requires-cycles by walking the implication graph
  // restricted to concrete variant references.
  const adj = new Map<string, Set<string>>();
  for (const r of project.rules) {
    if (r.kind !== 'requires') continue;
    if (r.if.variantId === '*' || r.then.variantId === '*') continue;
    const from = refKey(r.if), to = refKey(r.then);
    if (!adj.has(from)) adj.set(from, new Set());
    adj.get(from)!.add(to);
  }
  if (hasCycle(adj)) {
    issues.push({ code: 'rule_cycle', message: 'requires-rule cycle detected' });
  }

  return issues;
}

function refKey(r: TraitRef): string { return `${r.categoryId}::${r.variantId}`; }
function sameRef(a: TraitRef, b: TraitRef): boolean { return refKey(a) === refKey(b); }

function hasCycle(adj: Map<string, Set<string>>): boolean {
  const WHITE = 0, GRAY = 1, BLACK = 2;
  const color = new Map<string, number>();
  for (const node of adj.keys()) color.set(node, WHITE);
  function dfs(n: string): boolean {
    color.set(n, GRAY);
    const next = adj.get(n);
    if (next) {
      for (const m of next) {
        const c = color.get(m) ?? WHITE;
        if (c === GRAY) return true;
        if (c === WHITE && dfs(m)) return true;
      }
    }
    color.set(n, BLACK);
    return false;
  }
  for (const n of adj.keys()) {
    if ((color.get(n) ?? WHITE) === WHITE && dfs(n)) return true;
  }
  return false;
}

/** Mutable usage counters, shared across a generation run. */
export interface UsageState {
  /** Variant key -> count used so far. */
  counts: Map<string, number>;
}
export function emptyUsage(): UsageState { return { counts: new Map() }; }

/**
 * Pick a single token's traits, honouring all rules.
 * Throws if it cannot satisfy the rules within `attempts` tries.
 */
export function pickToken(
  project: ProjectConfig,
  index: number,
  usage: UsageState,
  opts: { attempts?: number } = {}
): TokenDNA {
  const attempts = opts.attempts ?? 64;
  const rng = createRng(tokenSeed(project, index));
  const sortedCats = [...project.categories].sort((a, b) => a.zIndex - b.zIndex);

  for (let attempt = 0; attempt < attempts; attempt++) {
    const tryRng = forkRng(rng, attempt);
    const result = tryPick(project, sortedCats, usage, tryRng);
    if (result) {
      // Commit usage.
      for (const p of result) {
        const k = `${p.categoryId}::${p.variantId}`;
        usage.counts.set(k, (usage.counts.get(k) ?? 0) + 1);
      }
      const dna: TokenDNA = {
        index,
        picks: result,
        hash: dnaHash(result)
      };
      return dna;
    }
  }
  throw new RulesError(`Could not satisfy rules for token #${index} after ${attempts} attempts`);
}

function forkRng(parent: Rng, salt: number): Rng {
  // Use parent's stream to derive a child seed.
  const s = `${parent.next().toString(16)}::${salt}`;
  return createRng(s);
}

function tryPick(
  project: ProjectConfig,
  sortedCats: LayerCategory[],
  usage: UsageState,
  rng: Rng
): Array<{ categoryId: string; variantId: string }> | null {
  const picks: Array<{ categoryId: string; variantId: string }> = [];
  const pickedByCat = new Map<string, string>();

  for (const cat of sortedCats) {
    const chosen = chooseVariant(project, cat, picks, pickedByCat, usage, rng);
    if (!chosen) {
      if (cat.optional) continue; // skip optional category
      return null;
    }
    picks.push({ categoryId: cat.id, variantId: chosen.id });
    pickedByCat.set(cat.id, chosen.id);
  }

  // Verify "requires" rules with the final pick set.
  for (const r of project.rules) {
    if (r.kind !== 'requires') continue;
    if (!ruleMatchesIf(r, pickedByCat)) continue;
    if (!ruleSatisfiesThen(r, pickedByCat)) return null;
  }
  return picks;
}

function chooseVariant(
  project: ProjectConfig,
  cat: LayerCategory,
  picks: Array<{ categoryId: string; variantId: string }>,
  pickedByCat: Map<string, string>,
  usage: UsageState,
  rng: Rng
): TraitVariant | null {
  // Filter out variants that violate maxUsage or conflicts with already-picked.
  const eligible: TraitVariant[] = [];
  const weights: number[] = [];
  for (const v of cat.variants) {
    const k = `${cat.id}::${v.id}`;
    if (overMax(project.rules, cat.id, v.id, usage)) continue;
    if (conflictsWith(project.rules, cat.id, v.id, pickedByCat)) continue;
    eligible.push(v);
    weights.push(v.rarity.weight);
  }
  void picks;
  if (eligible.length === 0) return null;
  const idx = rng.weightedPick(weights);
  return eligible[idx]!;
}

function overMax(rules: TraitRule[], catId: string, varId: string, usage: UsageState): boolean {
  const k = `${catId}::${varId}`;
  for (const r of rules) {
    if (r.kind !== 'maxUsage') continue;
    if (r.target.categoryId !== catId) continue;
    if (r.target.variantId !== varId) continue;
    if ((usage.counts.get(k) ?? 0) >= r.max) return true;
  }
  return false;
}

function conflictsWith(
  rules: TraitRule[], catId: string, varId: string, pickedByCat: Map<string, string>
): boolean {
  for (const r of rules) {
    if (r.kind !== 'conflict') continue;
    if (refMatchesPicked(r.a, catId, varId, pickedByCat) &&
        refMatchesAny(r.b, pickedByCat)) return true;
    if (refMatchesPicked(r.b, catId, varId, pickedByCat) &&
        refMatchesAny(r.a, pickedByCat)) return true;
  }
  return false;
}

function refMatchesPicked(ref: TraitRef, catId: string, varId: string, _picked: Map<string, string>): boolean {
  if (ref.categoryId !== catId) return false;
  return ref.variantId === '*' || ref.variantId === varId;
}

function refMatchesAny(ref: TraitRef, picked: Map<string, string>): boolean {
  const v = picked.get(ref.categoryId);
  if (v === undefined) return false;
  return ref.variantId === '*' || ref.variantId === v;
}

function ruleMatchesIf(r: TraitRequiresRule, picked: Map<string, string>): boolean {
  return refMatchesAny(r.if, picked);
}
function ruleSatisfiesThen(r: TraitRequiresRule, picked: Map<string, string>): boolean {
  return refMatchesAny(r.then, picked);
}

/**
 * Generate a full collection of unique-DNA tokens.
 * Honours conflicts, requires, maxUsage, and optional categories.
 */
export function generateCollection(
  project: ProjectConfig,
  supply: number,
  opts: { perTokenAttempts?: number; uniqueAttempts?: number } = {}
): TokenDNA[] {
  const out: TokenDNA[] = [];
  const seen = new Set<string>();
  const usage = emptyUsage();
  const uniqueAttempts = opts.uniqueAttempts ?? 32;

  for (let i = 1; i <= supply; i++) {
    let token: TokenDNA | null = null;
    for (let attempt = 0; attempt < uniqueAttempts; attempt++) {
      const candidate = pickToken(
        project, i * 1009 + attempt /* perturb seed via index space */, usage,
        { ...(opts.perTokenAttempts !== undefined ? { attempts: opts.perTokenAttempts } : {}) }
      );
      if (!seen.has(candidate.hash)) {
        token = { ...candidate, index: i };
        break;
      }
      // Roll back usage from rejected pick.
      for (const p of candidate.picks) {
        const k = `${p.categoryId}::${p.variantId}`;
        const cur = usage.counts.get(k) ?? 0;
        if (cur > 0) usage.counts.set(k, cur - 1);
      }
    }
    if (!token) {
      throw new RulesError(`Could not produce a unique DNA for token #${i} (collection space too small or rules too tight)`);
    }
    seen.add(token.hash);
    out.push(token);
  }
  return out;
}
