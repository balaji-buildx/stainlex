import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { buildTreeManifest, hashTree, listFiles } from './tree-manifest.mts';

describe('tree manifest', () => {
  const roots: string[] = [];

  function makeTree(): string {
    const root = mkdtempSync(join(tmpdir(), 'stainlex-tree-manifest-'));
    roots.push(root);
    mkdirSync(join(root, 'src'));
    writeFileSync(join(root, 'src/b.ts'), 'b\n');
    writeFileSync(join(root, 'a.txt'), 'a\n');
    return root;
  }

  afterEach(() => {
    for (const root of roots.splice(0)) {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('lists POSIX paths sorted by code unit', () => {
    expect(listFiles(makeTree())).toEqual(['a.txt', 'src/b.ts']);
  });

  it('hashes the sorted (path, bytes) pairs and each file on its own', () => {
    const expectedTree = createHash('sha256').update('a.txt\0a\n\0src/b.ts\0b\n\0').digest('hex');
    const manifest = buildTreeManifest(makeTree());
    expect(manifest.treeHash).toBe(expectedTree);
    expect(manifest.files).toEqual({
      'a.txt': createHash('sha256').update('a\n').digest('hex'),
      'src/b.ts': createHash('sha256').update('b\n').digest('hex'),
    });
  });

  it('gives the same hash for the same bytes in another directory', () => {
    expect(hashTree(makeTree())).toBe(hashTree(makeTree()));
  });
});
