import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeSegment, safeJoin, UnsafePathError } from '../src/paths.js';

test('sanitizeSegment keeps safe chars', () => {
  assert.equal(sanitizeSegment('Background'), 'Background');
  assert.equal(sanitizeSegment('Cool Hat 1'), 'Cool Hat 1');
  assert.equal(sanitizeSegment('rare-thing.v2'), 'rare-thing.v2');
});

test('sanitizeSegment replaces dangerous chars', () => {
  assert.equal(sanitizeSegment('foo/bar'), 'foo_bar');
  assert.equal(sanitizeSegment('a\\b:c*d?'), 'a_b_c_d_');
  assert.equal(sanitizeSegment('  spaced  '), 'spaced');
});

test('sanitizeSegment rejects empty / dotfile / reserved', () => {
  assert.throws(() => sanitizeSegment(''), UnsafePathError);
  assert.throws(() => sanitizeSegment('   '), UnsafePathError);
  assert.throws(() => sanitizeSegment('CON'), UnsafePathError);
  assert.throws(() => sanitizeSegment('LPT1.png'), UnsafePathError);
});

test('safeJoin allows simple subpaths', () => {
  const root = '/tmp/forge-root';
  const j = safeJoin(root, 'assets/file.png');
  assert.match(j, /forge-root\/assets\/file\.png$/);
});

test('safeJoin rejects traversal and absolute paths', () => {
  const root = '/tmp/forge-root';
  assert.throws(() => safeJoin(root, '../escape'), UnsafePathError);
  assert.throws(() => safeJoin(root, '/etc/passwd'), UnsafePathError);
  assert.throws(() => safeJoin(root, 'a/../../b'), UnsafePathError);
  assert.throws(() => safeJoin(root, 'C:\\Windows'), UnsafePathError);
  assert.throws(() => safeJoin(root, 'file\u0000name'), UnsafePathError);
});
