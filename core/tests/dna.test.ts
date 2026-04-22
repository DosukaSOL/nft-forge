import test from 'node:test';
import assert from 'node:assert/strict';
import { createRng, dnaHash } from '../src/dna/dna.js';

test('createRng is deterministic for the same seed', () => {
  const a = createRng('hello');
  const b = createRng('hello');
  for (let i = 0; i < 10; i++) {
    assert.equal(a.next(), b.next());
  }
});

test('createRng diverges for different seeds', () => {
  const a = createRng('hello');
  const b = createRng('world');
  let same = 0;
  for (let i = 0; i < 32; i++) if (a.next() === b.next()) same++;
  assert.ok(same < 4, `seeds should diverge, matched ${same}/32`);
});

test('rng.int returns within range', () => {
  const r = createRng('seed');
  for (let i = 0; i < 200; i++) {
    const v = r.int(7);
    assert.ok(Number.isInteger(v));
    assert.ok(v >= 0 && v < 7);
  }
});

test('weightedPick respects weights statistically', () => {
  const r = createRng('weighted');
  const counts = [0, 0, 0];
  for (let i = 0; i < 5000; i++) counts[r.weightedPick([1, 1, 8])]!++;
  // Index 2 should dominate.
  assert.ok((counts[2] ?? 0) > 3500);
  assert.ok((counts[0] ?? 0) > 100 && (counts[1] ?? 0) > 100);
});

test('weightedPick rejects invalid weights', () => {
  const r = createRng('x');
  assert.throws(() => r.weightedPick([0, 0, 0]));
  assert.throws(() => r.weightedPick([NaN, 1]));
  assert.throws(() => r.weightedPick([-1, 1]));
});

test('dnaHash is order-independent and stable', () => {
  const h1 = dnaHash([
    { categoryId: 'bg', variantId: 'blue' },
    { categoryId: 'hat', variantId: 'crown' }
  ]);
  const h2 = dnaHash([
    { categoryId: 'hat', variantId: 'crown' },
    { categoryId: 'bg', variantId: 'blue' }
  ]);
  assert.equal(h1, h2);
  assert.equal(h1.length, 64);
});
