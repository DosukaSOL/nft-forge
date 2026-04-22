import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import sharp from 'sharp';
import { createProject, saveProject } from '../src/project.js';
import { exportLaunchMyNft } from '../src/export/launchmynft.js';

async function makeTransparentPng(p: string, w: number, h: number): Promise<void> {
  await fs.mkdir(path.dirname(p), { recursive: true });
  const buf = await sharp({
    create: { width: w, height: h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
  }).png().toBuffer();
  await fs.writeFile(p, buf);
}

test('LaunchMyNFT export writes correct folder structure', async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'forge-export-'));
  const projDir = path.join(tmp, 'proj');
  const handle = await createProject(projDir, {
    name: 'Test Coll', symbol: 'TC', supply: 4,
    canvas: { width: 64, height: 64 }
  });

  // Create asset PNGs.
  await makeTransparentPng(path.join(projDir, 'assets', 'bg', 'blue.png'), 64, 64);
  await makeTransparentPng(path.join(projDir, 'assets', 'bg', 'gold.png'), 64, 64);
  await makeTransparentPng(path.join(projDir, 'assets', 'hat', 'cap.png'), 64, 64);

  handle.config.categories = [
    {
      id: 'bg', name: 'Background', zIndex: 0, optional: false,
      variants: [
        { id: 'blue', name: 'Blue', rarity: { label: 'Common', weight: 1 }, assetPath: 'assets/bg/blue.png', approved: true },
        { id: 'gold', name: 'Gold', rarity: { label: 'Rare', weight: 1 }, assetPath: 'assets/bg/gold.png', approved: true }
      ]
    },
    {
      id: 'hat', name: 'Hat', zIndex: 1, optional: false,
      variants: [
        { id: 'cap', name: 'Cap', rarity: { label: 'Common', weight: 1 }, assetPath: 'assets/hat/cap.png', approved: true }
      ]
    }
  ];
  await saveProject(handle);

  const outDir = path.join(tmp, 'out');
  const res = await exportLaunchMyNft(handle, { outDir });

  // Folder structure asserts.
  const collDir = path.join(outDir, 'Test Coll');
  assert.ok((await fs.stat(collDir)).isDirectory());
  assert.ok((await fs.stat(path.join(collDir, 'Background', 'Common', 'Blue.png'))).isFile());
  assert.ok((await fs.stat(path.join(collDir, 'Background', 'Rare', 'Gold.png'))).isFile());
  assert.ok((await fs.stat(path.join(collDir, 'Hat', 'Common', 'Cap.png'))).isFile());

  const manifest = JSON.parse(await fs.readFile(res.manifestPath, 'utf8'));
  assert.equal(manifest.collectionName, 'Test Coll');
  assert.equal(manifest.layers.length, 2);
  assert.equal(res.fileCount, 3);
});

test('LaunchMyNFT export fails on wrong-size asset', async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'forge-export-bad-'));
  const projDir = path.join(tmp, 'proj');
  const handle = await createProject(projDir, {
    name: 'Bad', symbol: 'BAD', supply: 1,
    canvas: { width: 64, height: 64 }
  });
  await makeTransparentPng(path.join(projDir, 'assets', 'bg', 'wrong.png'), 32, 32);
  handle.config.categories = [{
    id: 'bg', name: 'Background', zIndex: 0, optional: false,
    variants: [{ id: 'w', name: 'W', rarity: { label: 'Common', weight: 1 }, assetPath: 'assets/bg/wrong.png', approved: true }]
  }];
  await saveProject(handle);

  await assert.rejects(
    exportLaunchMyNft(handle, { outDir: path.join(tmp, 'out') }),
    /failed validation/
  );
});
