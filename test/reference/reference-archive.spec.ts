import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { gunzipSync } from 'node:zlib';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { toSha256 } from '../parity/pinned-source.ts';
import type { IPinnedSource } from '../parity/interfaces/i-pinned-source.js';
import type { IArchiveEntry } from './interfaces/i-archive-entry.js';
import { packPinnedSource, readArchiveEntries, writeArchive } from './reference-archive.ts';

const encoder = new TextEncoder();

/** Files of every size class: empty, one block exactly, past a block, and a path too long for the name field. */
const entries: IArchiveEntry[] = [
  { path: 'src/z.py', bytes: encoder.encode('print("z")\n') },
  { path: 'src/empty.py', bytes: new Uint8Array() },
  { path: 'src/block.bin', bytes: new Uint8Array(512).fill(7) },
  { path: 'src/long.bin', bytes: new Uint8Array(1300).fill(9) },
  { path: `src/${'d'.repeat(60)}/${'f'.repeat(60)}.py`, bytes: encoder.encode('long = 1\n') },
];

/**
 * Sorts entries by path, as the archive stores them.
 *
 * @param unsorted - the entries.
 * @returns a sorted copy.
 */
function sortByPath(unsorted: readonly IArchiveEntry[]): IArchiveEntry[] {
  return [...unsorted].sort((left, right) => (left.path < right.path ? -1 : 1));
}

describe('reference archive: a pinned source as one ustar tarball', () => {
  it('reads back exactly the files it wrote, sorted by path, including a split long path', () => {
    const tar = gunzipSync(writeArchive(entries));

    expect(tar.byteLength % 512).toBe(0);
    expect(readArchiveEntries(tar)).toEqual(sortByPath(entries));
  });

  it('writes the same bytes for the same files in any order', () => {
    const first = writeArchive(entries);
    const second = writeArchive([...entries].reverse());

    expect(toSha256(second)).toBe(toSha256(first));
    // The gzip OS byte is fixed, so Windows and Linux agree.
    expect(first[9]).toBe(255);
  });

  it('refuses a path that does not fit a ustar header', () => {
    expect(() => writeArchive([{ path: 'x'.repeat(101), bytes: new Uint8Array() }])).toThrow(
      'does not fit a ustar header',
    );
  });

  it.each(['../escape.py', 'src/../../escape.py', '/etc/passwd', 'C:/escape.py', 'src\\escape.py'])(
    'refuses a tarball naming the unsafe path %s',
    (path) => {
      const tar = gunzipSync(writeArchive([{ path, bytes: encoder.encode('x') }]));

      expect(() => readArchiveEntries(tar)).toThrow(`The tarball names the unsafe path ${path}.`);
    },
  );

  it('refuses a truncated tarball and one that is not a tarball', () => {
    const tar = gunzipSync(writeArchive(entries));

    expect(() => readArchiveEntries(tar.subarray(0, 700))).toThrow('The tarball is truncated');
    expect(() => readArchiveEntries(encoder.encode('openapi: 3.1.0\n'))).toThrow(
      'The tarball is truncated',
    );
  });

  describe('packing a pinned source from its cache', () => {
    let cacheRoot = '';
    const source: IPinnedSource = {
      repository: 'example/sdk',
      commit: 'a'.repeat(40),
      cacheDirectory: 'example-source',
      include: [],
      files: sortByPath(entries).map(({ path, bytes }) => ({ path, sha256: toSha256(bytes) })),
    };

    beforeEach(() => {
      cacheRoot = mkdtempSync(join(tmpdir(), 'stainlex-archive-'));
      for (const entry of entries) {
        const cachePath = join(cacheRoot, source.cacheDirectory, entry.path);
        mkdirSync(dirname(cachePath), { recursive: true });
        writeFileSync(cachePath, entry.bytes);
      }
    });

    afterEach(() => {
      rmSync(cacheRoot, { recursive: true, force: true });
    });

    it('packs exactly the pinned files, leaving an unpinned cached file out', () => {
      writeFileSync(join(cacheRoot, source.cacheDirectory, 'unpinned.py'), 'x');

      const tar = gunzipSync(packPinnedSource(source, cacheRoot));

      expect(readArchiveEntries(tar)).toEqual(sortByPath(entries));
    });

    it('refuses a source with a pinned file missing from the cache', () => {
      rmSync(join(cacheRoot, source.cacheDirectory, 'src', 'z.py'));

      expect(() => packPinnedSource(source, cacheRoot)).toThrow(
        'example-source/src/z.py is not cached',
      );
    });

    it('refuses a source with a cached file whose SHA-256 is not its pin', () => {
      writeFileSync(join(cacheRoot, source.cacheDirectory, 'src', 'z.py'), 'changed');

      expect(() => packPinnedSource(source, cacheRoot)).toThrow(
        /its SHA-256 is .*, not the pinned/,
      );
    });
  });
});
