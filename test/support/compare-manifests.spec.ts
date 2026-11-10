import { describe, expect, it } from 'vitest';

import { compareManifests } from './compare-manifests.mts';
import type {
  IDeterminismManifest,
  IFileHashes,
  IFixtureManifests,
  ITreeManifest,
} from './interfaces/i-determinism-manifest.ts';

function tree(treeHash: string, files: IFileHashes): ITreeManifest {
  return { treeHash, files };
}

function manifest(fixtures: IFixtureManifests): IDeterminismManifest {
  return { fixtures };
}

describe('compareManifests', () => {
  const alpha = tree('t1', { 'README.md': 'h1', 'src/index.ts': 'h2' });
  const beta = tree('t2', { 'package.json': 'h3' });
  const baseline = manifest({ alpha, beta });

  it('reports nothing for identical manifests, whatever the key order', () => {
    const copy = manifest({
      beta,
      alpha: tree('t1', { 'src/index.ts': 'h2', 'README.md': 'h1' }),
    });
    expect(compareManifests(baseline, copy)).toEqual([]);
  });

  it('names every path whose digest differs, with both hashes', () => {
    const other = manifest({
      alpha: tree('tX', { 'README.md': 'hA', 'src/index.ts': 'hB' }),
      beta,
    });
    expect(compareManifests(baseline, other)).toEqual([
      { fixture: 'alpha', path: 'README.md', kind: 'different', firstHash: 'h1', secondHash: 'hA' },
      {
        fixture: 'alpha',
        path: 'src/index.ts',
        kind: 'different',
        firstHash: 'h2',
        secondHash: 'hB',
      },
    ]);
  });

  it('reports a path present on one side only, from either side', () => {
    const other = manifest({
      alpha: tree('tX', { 'README.md': 'h1', 'extra.txt': 'h9' }),
      beta,
    });
    expect(compareManifests(baseline, other)).toEqual([
      {
        fixture: 'alpha',
        path: 'extra.txt',
        kind: 'missing-in-first',
        firstHash: null,
        secondHash: 'h9',
      },
      {
        fixture: 'alpha',
        path: 'src/index.ts',
        kind: 'missing-in-second',
        firstHash: 'h2',
        secondHash: null,
      },
    ]);
  });

  it('reports a whole missing fixture once, with an empty path', () => {
    const other = manifest({ alpha });
    expect(compareManifests(baseline, other)).toEqual([
      { fixture: 'beta', path: '', kind: 'missing-in-second', firstHash: 't2', secondHash: null },
    ]);
    expect(compareManifests(other, baseline)).toEqual([
      { fixture: 'beta', path: '', kind: 'missing-in-first', firstHash: null, secondHash: 't2' },
    ]);
  });

  it('does not let a tree hash that disagrees with identical file digests pass', () => {
    const other = manifest({ alpha: tree('tX', alpha.files), beta });
    expect(compareManifests(baseline, other)).toEqual([
      { fixture: 'alpha', path: '', kind: 'different', firstHash: 't1', secondHash: 'tX' },
    ]);
  });

  it('is case-sensitive about paths, as a Linux file system is', () => {
    const first = manifest({ alpha: tree('t1', { 'Readme.md': 'h1' }) });
    const second = manifest({ alpha: tree('t1', { 'README.md': 'h1' }) });
    expect(compareManifests(first, second).map((entry) => entry.path)).toEqual([
      'README.md',
      'Readme.md',
    ]);
  });

  it('orders fixtures and paths by code unit so the report is stable', () => {
    const first = manifest({ b: tree('1', { z: 'a', a: 'a' }), a: tree('1', { a: 'a' }) });
    const second = manifest({ b: tree('2', { z: 'b', a: 'b' }), a: tree('2', { a: 'b' }) });
    expect(
      compareManifests(first, second).map((entry) => `${entry.fixture}:${entry.path}`),
    ).toEqual(['a:a', 'b:a', 'b:z']);
  });
});
