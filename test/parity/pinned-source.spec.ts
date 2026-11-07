import { describe, expect, it } from 'vitest';

import type { IGitTree } from './interfaces/i-git-tree.js';
import type { IPinnedSource } from './interfaces/i-pinned-source.js';
import {
  downloadPinnedEntries,
  rawFileUrl,
  selectPinnedEntries,
  toGitBlobSha1,
  treeUrl,
} from './pinned-source.ts';

/** A source with two include rules and nothing pinned yet. */
const source: IPinnedSource = {
  repository: 'example/sdk',
  commit: 'a'.repeat(40),
  cacheDirectory: 'example-tests',
  include: ['^tests/', '^tsconfig[^/]*[.]json$'],
  files: [],
};

/** A listing with matching and non-matching blobs, and a matching directory entry. */
const tree: IGitTree = {
  sha: 'b'.repeat(40),
  truncated: false,
  tree: [
    { path: 'tsconfig.json', type: 'blob', sha: '1' },
    { path: 'tests', type: 'tree', sha: '2' },
    { path: 'tests/b.test.ts', type: 'blob', sha: '3' },
    { path: 'src/tsconfig.json', type: 'blob', sha: '4' },
    { path: 'tests/a.test.ts', type: 'blob', sha: '5' },
    { path: 'README.md', type: 'blob', sha: '6' },
  ],
};

describe('pinned sources: the one-time pin of a repository at a commit', () => {
  it('keeps only the blobs an include rule matches, sorted by path', () => {
    expect(selectPinnedEntries(tree, source.include).map((entry) => entry.path)).toEqual([
      'tests/a.test.ts',
      'tests/b.test.ts',
      'tsconfig.json',
    ]);
  });

  it("hashes bytes as git hashes a blob, so a download is checked against the tree's listing", () => {
    expect(toGitBlobSha1(new TextEncoder().encode('hello\n'))).toBe(
      'ce013625030ba8dba906f756967f9e9ca394464a',
    );
  });

  it('lists through api.github.com and reads content from raw.githubusercontent.com at the commit', () => {
    expect([treeUrl(source), rawFileUrl(source, 'tests/lib/mock fetch.ts')]).toEqual([
      `https://api.github.com/repos/example/sdk/git/trees/${source.commit}?recursive=1`,
      `https://raw.githubusercontent.com/example/sdk/${source.commit}/tests/lib/mock%20fetch.ts`,
    ]);
  });

  it('writes no pins when any listed file fails its git blob hash, and names the file', async () => {
    const goodBytes = new TextEncoder().encode('x');
    const listing: IGitTree = {
      sha: 'c'.repeat(40),
      truncated: false,
      tree: [
        { path: 'tests/good.test.ts', type: 'blob', sha: toGitBlobSha1(goodBytes) },
        { path: 'tests/bad.test.ts', type: 'blob', sha: '0'.repeat(40) },
      ],
    };
    const download = (): Promise<Uint8Array> => Promise.resolve(goodBytes);

    await expect(downloadPinnedEntries(source, listing, download)).rejects.toThrow(
      /No pins written[\s\S]*tests\/bad\.test\.ts: its git blob hash is not the listed 0{40}/,
    );
  });

  it('writes no pins from a truncated listing, before downloading anything', async () => {
    const listing: IGitTree = { ...tree, truncated: true };
    let downloads = 0;
    const download = (): Promise<Uint8Array> => {
      downloads += 1;
      return Promise.resolve(new Uint8Array());
    };

    await expect(downloadPinnedEntries(source, listing, download)).rejects.toThrow(
      'No pins written for example/sdk: its tree listing is truncated.',
    );
    expect(downloads).toBe(0);
  });
});
