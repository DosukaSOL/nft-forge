import test from 'node:test';
import assert from 'node:assert/strict';
import { validateProjectConfig, validateExportManifest, validateTokenMetadata, SchemaValidationError } from '../src/schemas.js';

test('valid project passes schema', () => {
  const now = new Date().toISOString();
  const p = {
    schemaVersion: 1, id: '12345678-aaaa-bbbb-cccc-1234567890ab',
    name: 'X', symbol: 'X1',
    descriptionTemplate: 'X #{n}',
    supply: 10,
    canvas: { width: 1024, height: 1024 },
    output: { format: 'png', quality: 90, naming: { kind: 'numeric', start: 1 } },
    categories: [{
      id: 'a', name: 'A', zIndex: 0, optional: false,
      variants: [{ id: 'v', name: 'V', rarity: { label: 'Common', weight: 1 }, assetPath: 'a.png', approved: true }]
    }],
    rules: [],
    seed: 'seed',
    createdAt: now, updatedAt: now
  };
  validateProjectConfig(p);
});

test('invalid project (missing field) fails', () => {
  assert.throws(
    () => validateProjectConfig({ schemaVersion: 1, name: 'x' }),
    SchemaValidationError
  );
});

test('invalid project (extra field) fails', () => {
  const now = new Date().toISOString();
  assert.throws(() => validateProjectConfig({
    schemaVersion: 1, id: '12345678', name: 'X', symbol: 'X',
    descriptionTemplate: '', supply: 1,
    canvas: { width: 16, height: 16 },
    output: { format: 'png', quality: 90, naming: { kind: 'numeric', start: 0 } },
    categories: [{ id: 'a', name: 'A', zIndex: 0, optional: false, variants: [] }],
    rules: [], seed: 's', createdAt: now, updatedAt: now,
    secretKey: 'shouldNotBeAllowed'
  }), SchemaValidationError);
});

test('valid token metadata passes', () => {
  validateTokenMetadata({
    name: 'X #1', description: 'd', image: 'images/1.png',
    attributes: [{ trait_type: 'Background', value: 'Blue' }]
  });
});

test('invalid token metadata (number value) fails', () => {
  assert.throws(() => validateTokenMetadata({
    name: 'x', description: 'd', image: 'i',
    attributes: [{ trait_type: 't', value: 7 }]
  }), SchemaValidationError);
});

test('valid export manifest passes', () => {
  validateExportManifest({
    schemaVersion: 1, generatedBy: 'nft-forge',
    generatedAt: new Date().toISOString(),
    projectId: 'p', collectionName: 'C', symbol: 'C',
    canvas: { width: 1, height: 1 },
    layers: [], rules: []
  });
});
