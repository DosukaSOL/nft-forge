import test from 'node:test';
import assert from 'node:assert/strict';
import { validateRules, generateCollection, pickToken, emptyUsage } from '../src/rules/engine.js';
import type { ProjectConfig } from '../src/types.js';

function project(overrides: Partial<ProjectConfig> = {}): ProjectConfig {
  const now = new Date().toISOString();
  return {
    schemaVersion: 1,
    id: '00000000-0000-0000-0000-000000000000',
    name: 'Test', symbol: 'TST',
    descriptionTemplate: 'Test #{n}',
    supply: 4,
    canvas: { width: 64, height: 64 },
    output: { format: 'png', quality: 90, naming: { kind: 'numeric', start: 1 } },
    categories: [
      {
        id: 'bg', name: 'Background', zIndex: 0, optional: false,
        variants: [
          { id: 'blue', name: 'Blue', rarity: { label: 'Common', weight: 1 }, assetPath: 'a.png', approved: true },
          { id: 'gold', name: 'Gold', rarity: { label: 'Rare', weight: 1 }, assetPath: 'b.png', approved: true }
        ]
      },
      {
        id: 'hat', name: 'Hat', zIndex: 1, optional: false,
        variants: [
          { id: 'cap',   name: 'Cap',   rarity: { label: 'Common', weight: 1 }, assetPath: 'c.png', approved: true },
          { id: 'crown', name: 'Crown', rarity: { label: 'Rare', weight: 1 }, assetPath: 'd.png', approved: true }
        ]
      }
    ],
    rules: [],
    seed: 'fixed-seed',
    createdAt: now, updatedAt: now,
    ...overrides
  };
}

test('validateRules detects unknown refs', () => {
  const p = project({
    rules: [{ kind: 'conflict', a: { categoryId: 'bg', variantId: 'pink' }, b: { categoryId: 'hat', variantId: '*' } }]
  });
  const issues = validateRules(p);
  assert.ok(issues.some(i => i.code === 'unknown_ref'));
});

test('validateRules detects requires-cycles', () => {
  const p = project({
    rules: [
      { kind: 'requires', if: { categoryId: 'bg', variantId: 'blue' }, then: { categoryId: 'hat', variantId: 'crown' } },
      { kind: 'requires', if: { categoryId: 'hat', variantId: 'crown' }, then: { categoryId: 'bg', variantId: 'blue' } }
    ]
  });
  // not actually a cycle because the second's "then" doesn't equal the first's "if"... let's force a real one.
  const real = project({
    rules: [
      { kind: 'requires', if: { categoryId: 'bg', variantId: 'blue' }, then: { categoryId: 'hat', variantId: 'crown' } },
      { kind: 'requires', if: { categoryId: 'hat', variantId: 'crown' }, then: { categoryId: 'bg', variantId: 'blue' } }
    ]
  });
  void p;
  const issues = validateRules(real);
  assert.ok(issues.some(i => i.code === 'rule_cycle'));
});

test('pickToken honours conflict rules', () => {
  const p = project({
    rules: [{
      kind: 'conflict',
      a: { categoryId: 'bg', variantId: 'gold' },
      b: { categoryId: 'hat', variantId: 'crown' }
    }]
  });
  const usage = emptyUsage();
  for (let i = 0; i < 50; i++) {
    const t = pickToken(p, i, usage);
    const bg = t.picks.find(x => x.categoryId === 'bg')!.variantId;
    const hat = t.picks.find(x => x.categoryId === 'hat')!.variantId;
    assert.ok(!(bg === 'gold' && hat === 'crown'),
      `conflict violated: bg=${bg} hat=${hat}`);
  }
});

test('pickToken honours maxUsage', () => {
  const p = project({
    rules: [{
      kind: 'maxUsage',
      target: { categoryId: 'bg', variantId: 'gold' },
      max: 1
    }]
  });
  const usage = emptyUsage();
  let goldCount = 0;
  for (let i = 0; i < 20; i++) {
    const t = pickToken(p, i, usage);
    if (t.picks.find(x => x.categoryId === 'bg')!.variantId === 'gold') goldCount++;
  }
  assert.equal(goldCount, 1);
});

test('generateCollection produces unique DNAs', () => {
  // 4 unique combinations possible (2*2). Supply 4 should work.
  const p = project({ supply: 4 });
  const dnas = generateCollection(p, 4);
  const hashes = new Set(dnas.map(d => d.hash));
  assert.equal(hashes.size, 4);
});

test('generateCollection is deterministic with the same seed', () => {
  const p = project({ supply: 3 });
  const a = generateCollection(p, 3);
  const b = generateCollection(p, 3);
  assert.deepEqual(a.map(d => d.hash), b.map(d => d.hash));
});
