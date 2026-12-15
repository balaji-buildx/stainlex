import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { rawFileUrl, toGitBlobSha1, toSha256, treeUrl } from '../parity/pinned-source.ts';
import type { IGitTree } from '../parity/interfaces/i-git-tree.js';
import type { IPinnedFile } from '../parity/interfaces/i-pinned-file.js';
import type { IPinnedSource } from '../parity/interfaces/i-pinned-source.js';
import type { IReferenceConfigPin } from './interfaces/i-reference-config-pin.js';
import type { IReferenceFixture } from './interfaces/i-reference-fixture.js';
import {
  downloadBytes,
  fetchFixture,
  fetchPinnedConfig,
  fetchPinnedFile,
  fetchPinnedSource,
  fetchReferenceFixture,
  isReferenceFixture,
  pinSourceFiles,
  pinnedFileMirrors,
  pinnedSourceArchiveBaseUrl,
  type FetchFunction,
  type WaitFunction,
} from './reference-fetcher.ts';
import { writeArchive } from './reference-archive.ts';

/** The decoded content every stub serves. */
const content = new TextEncoder().encode('openapi: 3.1.0\n');
const contentSha256 = toSha256(content);
const specUrl = 'https://example.test/spec.yml';

/**
 * A `fetch` stub that answers every URL with the given bytes and counts its calls, so no spec reads
 * the network.
 *
 * @param body - the bytes served.
 * @param headers - response headers.
 * @returns the stub and its call counter.
 */
function stubFetch(
  body: Uint8Array,
  headers: Record<string, string> = {},
): { fetchFunction: FetchFunction; calls: () => number } {
  let calls = 0;
  const fetchFunction: FetchFunction = () => {
    calls += 1;
    return Promise.resolve(new Response(body, { headers }));
  };
  return { fetchFunction, calls: () => calls };
}

describe('reference fetcher: pinned downloads of a reference fixture', () => {
  let cacheRoot = '';

  beforeEach(() => {
    cacheRoot = mkdtempSync(join(tmpdir(), 'stainlex-reference-'));
  });

  afterEach(() => {
    rmSync(cacheRoot, { recursive: true, force: true });
  });

  it('decompresses a gzip Content-Encoding response before hashing it', async () => {
    const { fetchFunction } = stubFetch(gzipSync(content), { 'content-encoding': 'gzip' });
    const cachePath = join(cacheRoot, 'spec.yml');

    await expect(fetchPinnedFile(specUrl, contentSha256, cachePath, fetchFunction)).resolves.toBe(
      true,
    );
    expect(readFileSync(cachePath, 'utf8')).toBe('openapi: 3.1.0\n');
  });

  it('stores a plain response whose SHA-256 is the pinned one, and keeps it on the next run', async () => {
    const { fetchFunction, calls } = stubFetch(content);
    const cachePath = join(cacheRoot, 'nested', 'spec.yml');

    await fetchPinnedFile(specUrl, contentSha256, cachePath, fetchFunction);
    await expect(fetchPinnedFile(specUrl, contentSha256, cachePath, fetchFunction)).resolves.toBe(
      false,
    );
    expect(calls()).toBe(1);
    expect(existsSync(`${cachePath}.partial`)).toBe(false);
  });

  it('stores an empty file without downloading it, because the host answers 501 for one', async () => {
    const { fetchFunction, calls } = stubFetch(content);
    const cachePath = join(cacheRoot, 'py.typed');

    await fetchPinnedFile(specUrl, toSha256(new Uint8Array()), cachePath, fetchFunction);

    expect(calls()).toBe(0);
    expect(readFileSync(cachePath).byteLength).toBe(0);
  });

  it('refuses a SHA mismatch naming the expected and actual hashes, and caches nothing', async () => {
    const { fetchFunction } = stubFetch(content);
    const cachePath = join(cacheRoot, 'spec.yml');
    const expected = 'f'.repeat(64);

    await expect(fetchPinnedFile(specUrl, expected, cachePath, fetchFunction)).rejects.toThrow(
      `Refused ${specUrl}: its SHA-256 is ${contentSha256}, not the pinned ${expected}.`,
    );
    expect(existsSync(cachePath)).toBe(false);
  });

  it('reports a non-2xx status naming the URL', async () => {
    const fetchFunction: FetchFunction = () => Promise.resolve(new Response(null, { status: 404 }));

    await expect(downloadBytes(specUrl, fetchFunction)).rejects.toThrow(`${specUrl} answered 404.`);
  });

  it('tries a mirrored pin at its mirror first, then at its pinned URL', async () => {
    const [mirroredSha256, mirrorUrl] = [...pinnedFileMirrors][0] ?? ['', ''];
    const requestedUrls: string[] = [];
    const fetchFunction: FetchFunction = (url) => {
      requestedUrls.push(url);
      return Promise.resolve(new Response(null, { status: 404 }));
    };

    await expect(
      fetchPinnedFile(specUrl, mirroredSha256, join(cacheRoot, 'spec.yml'), fetchFunction),
    ).rejects.toThrow(`${specUrl} answered 404.`);
    expect(requestedUrls).toEqual([mirrorUrl, specUrl]);
  });

  it('never asks a mirror for a pin that has none', async () => {
    const requestedUrls: string[] = [];
    const fetchFunction: FetchFunction = (url) => {
      requestedUrls.push(url);
      return Promise.resolve(new Response(content));
    };

    await fetchPinnedFile(specUrl, contentSha256, join(cacheRoot, 'spec.yml'), fetchFunction);

    expect(requestedUrls).toEqual([specUrl]);
  });

  it('retries a rate limit with doubling backoff, then downloads', async () => {
    const statuses = [429, 503];
    const fetchFunction: FetchFunction = () => {
      const status = statuses.shift();
      return Promise.resolve(
        status === undefined ? new Response('spec') : new Response(null, { status }),
      );
    };
    const waits: number[] = [];
    const recordWait: WaitFunction = (delayMs) => {
      waits.push(delayMs);
      return Promise.resolve();
    };

    const bytes = await downloadBytes(specUrl, fetchFunction, {}, recordWait);

    expect(new TextDecoder().decode(bytes)).toBe('spec');
    expect(waits).toEqual([10_000, 20_000]);
  });

  it('waits what Retry-After asks, capped at two minutes', async () => {
    const retryAfters = ['30', '600'];
    const fetchFunction: FetchFunction = () => {
      const retryAfter = retryAfters.shift();
      return Promise.resolve(
        retryAfter === undefined
          ? new Response('spec')
          : new Response(null, { status: 429, headers: { 'retry-after': retryAfter } }),
      );
    };
    const waits: number[] = [];
    const recordWait: WaitFunction = (delayMs) => {
      waits.push(delayMs);
      return Promise.resolve();
    };

    await downloadBytes(specUrl, fetchFunction, {}, recordWait);

    expect(waits).toEqual([30_000, 120_000]);
  });

  it('retries a failed connection, then downloads', async () => {
    let calls = 0;
    const fetchFunction: FetchFunction = () => {
      calls += 1;
      return calls === 1
        ? Promise.reject(new TypeError('fetch failed'))
        : Promise.resolve(new Response('spec'));
    };
    const instantWait: WaitFunction = () => Promise.resolve();

    const bytes = await downloadBytes(specUrl, fetchFunction, {}, instantWait);

    expect(new TextDecoder().decode(bytes)).toBe('spec');
    expect(calls).toBe(2);
  });

  it('rethrows the connection error of the last of five tries', async () => {
    let calls = 0;
    const fetchFunction: FetchFunction = () => {
      calls += 1;
      return Promise.reject(new TypeError('fetch failed'));
    };
    const instantWait: WaitFunction = () => Promise.resolve();

    await expect(downloadBytes(specUrl, fetchFunction, {}, instantWait)).rejects.toThrow(
      'fetch failed',
    );
    expect(calls).toBe(5);
  });

  it('fails a rate limit that lasts five tries', async () => {
    let calls = 0;
    const fetchFunction: FetchFunction = () => {
      calls += 1;
      return Promise.resolve(new Response(null, { status: 429 }));
    };
    const instantWait: WaitFunction = () => Promise.resolve();

    await expect(downloadBytes(specUrl, fetchFunction, {}, instantWait)).rejects.toThrow(
      `${specUrl} answered 429.`,
    );
    expect(calls).toBe(5);
  });

  it('never retries a status that is not a rate limit or gateway error', async () => {
    let calls = 0;
    const fetchFunction: FetchFunction = () => {
      calls += 1;
      return Promise.resolve(new Response(null, { status: 404 }));
    };
    const instantWait: WaitFunction = () => Promise.resolve();

    await expect(downloadBytes(specUrl, fetchFunction, {}, instantWait)).rejects.toThrow(
      'answered 404.',
    );
    expect(calls).toBe(1);
  });

  it('fetches a fixture spec and each pinned file below its cache directory', async () => {
    const fixture: IReferenceFixture = {
      specUrl,
      specSha256: contentSha256,
      specCacheFile: 'example-spec.yml',
      tests: {
        repository: 'example/sdk',
        commit: 'a'.repeat(40),
        cacheDirectory: 'example-tests',
        include: ['^tests/'],
        files: [{ path: 'tests/a b.py', sha256: contentSha256 }],
      },
    };
    const { fetchFunction, calls } = stubFetch(content);

    await fetchFixture(fixture, cacheRoot, fetchFunction);

    // The spec, the source's tarball (the stub's bytes are no tarball, so it stores nothing) and the one file.
    expect(calls()).toBe(3);
    expect(existsSync(join(cacheRoot, 'example-spec.yml'))).toBe(true);
    expect(existsSync(join(cacheRoot, 'example-tests', 'tests', 'a b.py'))).toBe(true);
  });

  it('fetches only the pinned files of a fixture that has no spec', async () => {
    const fixture: IReferenceFixture = {
      tests: {
        repository: 'example/sdk',
        commit: 'a'.repeat(40),
        cacheDirectory: 'example-tests',
        include: ['^tests/'],
        files: [{ path: 'tests/a.py', sha256: contentSha256 }],
      },
    };
    const { fetchFunction, calls } = stubFetch(content);

    await fetchFixture(fixture, cacheRoot, fetchFunction);

    // The source's tarball (no tarball, so it stores nothing), then the one file.
    expect(calls()).toBe(2);
    expect(existsSync(join(cacheRoot, 'example-tests', 'tests', 'a.py'))).toBe(true);
  });

  describe('pinning a source that has no pinned files', () => {
    const unpinnedSource: IPinnedSource = {
      repository: 'example/sdk',
      commit: 'a'.repeat(40),
      cacheDirectory: 'example-tests',
      include: ['^tests/'],
      files: [],
    };
    const tree: IGitTree = {
      sha: 'b'.repeat(40),
      truncated: false,
      tree: [
        { path: 'tests/b.py', type: 'blob', sha: toGitBlobSha1(content) },
        { path: 'README.md', type: 'blob', sha: '1' },
        { path: 'tests/a.py', type: 'blob', sha: toGitBlobSha1(content) },
      ],
    };

    /**
     * Routes the tree listing and the file downloads of the unpinned source to a stub, so no spec
     * reads the network.
     *
     * @param listing - what the tree URL answers with.
     * @returns the stub.
     */
    function routeFetch(listing: IGitTree): FetchFunction {
      return (url) =>
        Promise.resolve(
          new Response(url === treeUrl(unpinnedSource) ? JSON.stringify(listing) : content),
        );
    }

    it('returns the listing bytes and the kept files, sorted, with their SHA-256s', async () => {
      const { listingBytes, downloads } = await pinSourceFiles(unpinnedSource, routeFetch(tree));

      expect(JSON.parse(new TextDecoder().decode(listingBytes))).toEqual(tree);
      expect(downloads.map(({ path, sha256 }) => [path, sha256])).toEqual([
        ['tests/a.py', contentSha256],
        ['tests/b.py', contentSha256],
      ]);
    });

    it('pins an empty blob without downloading it', async () => {
      const emptyListing: IGitTree = {
        ...tree,
        tree: [{ path: 'tests/__init__.py', type: 'blob', sha: toGitBlobSha1(new Uint8Array()) }],
      };
      const failingFetch: FetchFunction = (url) =>
        url === treeUrl(unpinnedSource)
          ? Promise.resolve(new Response(JSON.stringify(emptyListing)))
          : Promise.resolve(new Response(null, { status: 501 }));

      const { downloads } = await pinSourceFiles(unpinnedSource, failingFetch);

      expect(downloads.map(({ path, sha256 }) => [path, sha256])).toEqual([
        ['tests/__init__.py', toSha256(new Uint8Array())],
      ]);
    });

    it('pins an empty file the host would answer 501 for, then fetches it with no request', async () => {
      const emptySha256 = toSha256(new Uint8Array());
      const emptyListing: IGitTree = {
        ...tree,
        tree: [{ path: 'tests/__init__.py', type: 'blob', sha: toGitBlobSha1(new Uint8Array()) }],
      };
      const hostFetch: FetchFunction = (url) =>
        Promise.resolve(
          url === treeUrl(unpinnedSource)
            ? new Response(JSON.stringify(emptyListing))
            : new Response(null, { status: 501 }),
        );
      const referencePath = join(cacheRoot, 'reference.json');
      writeFileSync(referencePath, JSON.stringify({ tests: unpinnedSource }));

      await expect(fetchReferenceFixture(referencePath, cacheRoot, hostFetch)).resolves.toBe(1);

      const emptyFile = join(cacheRoot, 'example-tests', 'tests', '__init__.py');
      expect(readFileSync(emptyFile).byteLength).toBe(0);
      expect(readFileSync(referencePath, 'utf8')).toContain(emptySha256);
    });

    it('refuses a response that is not a tree listing', async () => {
      const fetchFunction: FetchFunction = () => Promise.resolve(new Response('{"message":"x"}'));

      await expect(pinSourceFiles(unpinnedSource, fetchFunction)).rejects.toThrow(
        `${treeUrl(unpinnedSource)} did not answer with a tree listing.`,
      );
    });

    it('refuses a truncated listing and a file that fails its git blob hash, pinning nothing', async () => {
      await expect(
        pinSourceFiles(unpinnedSource, routeFetch({ ...tree, truncated: true })),
      ).rejects.toThrow('No pins written for example/sdk: its tree listing is truncated.');
      const wrongBlob: IGitTree = {
        ...tree,
        tree: [{ path: 'tests/a.py', type: 'blob', sha: '0'.repeat(40) }],
      };

      await expect(pinSourceFiles(unpinnedSource, routeFetch(wrongBlob))).rejects.toThrow(
        /tests\/a\.py: its git blob hash is not the listed 0{40}/,
      );
    });

    it('pins an unpinned reference.json, keeps its other keys, and fetches the pinned files', async () => {
      const referencePath = join(cacheRoot, 'reference.json');
      const original = {
        specUrl,
        specSha256: contentSha256,
        specCacheFile: 'spec.yml',
        apiMdUrl: 'https://example.test/api.md',
        apiMdSha256: 'c'.repeat(64),
        tests: unpinnedSource,
      };
      writeFileSync(referencePath, JSON.stringify(original));
      const fetchFunction = routeFetch(tree);

      await expect(fetchReferenceFixture(referencePath, cacheRoot, fetchFunction)).resolves.toBe(2);

      const rewritten: unknown = JSON.parse(readFileSync(referencePath, 'utf8'));
      expect(rewritten).toEqual({
        ...original,
        tests: {
          ...unpinnedSource,
          files: [
            { path: 'tests/a.py', sha256: contentSha256 },
            { path: 'tests/b.py', sha256: contentSha256 },
          ],
        },
      });
      expect(readFileSync(referencePath, 'utf8').endsWith('}\n')).toBe(true);
      expect(existsSync(join(cacheRoot, 'example-tests', 'tests', 'a.py'))).toBe(true);
      await expect(fetchReferenceFixture(referencePath, cacheRoot, fetchFunction)).resolves.toBe(0);
    });

    it('refuses a reference.json that is not a fixture, naming the file', async () => {
      const referencePath = join(cacheRoot, 'reference.json');
      writeFileSync(referencePath, '{"specUrl":"x"}');

      await expect(
        fetchReferenceFixture(referencePath, cacheRoot, routeFetch(tree)),
      ).rejects.toThrow(`${referencePath} is not a reference fixture.`);
    });
  });

  it('tells the caller, per pinned file, whether it was downloaded or kept', async () => {
    const source: IPinnedSource = {
      repository: 'example/sdk',
      commit: 'a'.repeat(40),
      cacheDirectory: 'example-tests',
      include: [],
      files: [{ path: 'a.py', sha256: contentSha256 }],
    };
    const { fetchFunction } = stubFetch(content);
    const told: string[] = [];
    const onFile = (file: IPinnedFile, downloaded: boolean): void => {
      told.push(`${file.path}:${String(downloaded)}`);
    };

    await fetchPinnedSource(source, cacheRoot, fetchFunction, onFile);
    await fetchPinnedSource(source, cacheRoot, fetchFunction, onFile);

    expect(told).toEqual(['a.py:true', 'a.py:false']);
    expect(rawFileUrl(source, 'a.py')).toContain(source.commit);
  });
});

describe('reference fetcher: a pinned source read from its tarball first', () => {
  let cacheRoot = '';
  const otherContent = new TextEncoder().encode('other\n');
  const source: IPinnedSource = {
    repository: 'example/sdk',
    commit: 'a'.repeat(40),
    cacheDirectory: 'example-source',
    include: [],
    files: [
      { path: 'a.py', sha256: contentSha256 },
      { path: 'b.py', sha256: contentSha256 },
    ],
  };
  const archiveUrl = `${pinnedSourceArchiveBaseUrl}/example-source.tar.gz`;

  beforeEach(() => {
    cacheRoot = mkdtempSync(join(tmpdir(), 'stainlex-reference-'));
  });

  afterEach(() => {
    rmSync(cacheRoot, { recursive: true, force: true });
  });

  /**
   * Serves a tarball at the source's archive URL and the pinned content at every other URL, recording each URL.
   *
   * @param archive - the tarball's bytes, or `undefined` for a 404.
   * @returns the stub and the URLs it was asked for, in order.
   */
  function routeArchive(archive: Uint8Array | undefined): {
    fetchFunction: FetchFunction;
    requestedUrls: string[];
  } {
    const requestedUrls: string[] = [];
    const fetchFunction: FetchFunction = (url) => {
      requestedUrls.push(url);
      if (url !== archiveUrl) {
        return Promise.resolve(new Response(content));
      }
      const response =
        archive === undefined ? new Response(null, { status: 404 }) : new Response(archive);
      return Promise.resolve(response);
    };
    return { fetchFunction, requestedUrls };
  }

  it('stores only the tarball entries that are pinned and match, then fetches the rest per file', async () => {
    const archive = writeArchive([
      { path: 'a.py', bytes: content },
      { path: 'b.py', bytes: otherContent },
      { path: 'unpinned.py', bytes: content },
    ]);
    const { fetchFunction, requestedUrls } = routeArchive(archive);
    const told: string[] = [];

    await fetchPinnedSource(source, cacheRoot, fetchFunction, (file, downloaded) => {
      told.push(`${file.path}:${String(downloaded)}`);
    });

    expect(requestedUrls).toEqual([archiveUrl, rawFileUrl(source, 'b.py')]);
    expect(told).toEqual(['a.py:true', 'b.py:true']);
    expect(readFileSync(join(cacheRoot, 'example-source', 'b.py'))).toEqual(Buffer.from(content));
    expect(readdirSync(join(cacheRoot, 'example-source')).sort()).toEqual(['a.py', 'b.py']);
  });

  it('refuses a whole tarball that names a path outside the source, and fetches per file', async () => {
    const archive = writeArchive([
      { path: '../escape.py', bytes: content },
      { path: 'a.py', bytes: content },
    ]);
    const { fetchFunction, requestedUrls } = routeArchive(archive);

    await fetchPinnedSource(source, cacheRoot, fetchFunction);

    expect(existsSync(join(cacheRoot, 'escape.py'))).toBe(false);
    expect(requestedUrls).toEqual([
      archiveUrl,
      rawFileUrl(source, 'a.py'),
      rawFileUrl(source, 'b.py'),
    ]);
  });

  it('falls back to every pinned URL when the tarball answers 404', async () => {
    const { fetchFunction, requestedUrls } = routeArchive(undefined);

    await fetchPinnedSource(source, cacheRoot, fetchFunction);

    expect(requestedUrls).toEqual([
      archiveUrl,
      rawFileUrl(source, 'a.py'),
      rawFileUrl(source, 'b.py'),
    ]);
    expect(existsSync(join(cacheRoot, 'example-source', 'b.py'))).toBe(true);
  });

  it('sends no request when every pinned file is already cached', async () => {
    mkdirSync(join(cacheRoot, 'example-source'), { recursive: true });
    writeFileSync(join(cacheRoot, 'example-source', 'a.py'), content);
    writeFileSync(join(cacheRoot, 'example-source', 'b.py'), content);
    const { fetchFunction, requestedUrls } = routeArchive(undefined);

    await fetchPinnedSource(source, cacheRoot, fetchFunction);

    expect(requestedUrls).toEqual([]);
  });
});

describe('reference fetcher: a fetch-only pinned config', () => {
  const configBytes = new TextEncoder().encode('organization:\n  name: example\n');
  const config: IReferenceConfigPin = {
    url: `https://example.test/config-repo/${'b'.repeat(40)}/openapi.stainless.yml`,
    commit: 'b'.repeat(40),
    sha256: toSha256(configBytes),
    md5: createHash('md5').update(configBytes).digest('hex'),
    cacheFile: 'example-config.stainless.yml',
  };
  let workspace = '';
  let cacheRoot = '';

  beforeEach(() => {
    workspace = mkdtempSync(join(tmpdir(), 'stainlex-reference-config-'));
    cacheRoot = join(workspace, '.cache');
    mkdirSync(join(workspace, 'fixture'));
    writeFileSync(join(workspace, 'fixture', 'reference.json'), '{}\n');
  });

  afterEach(() => {
    rmSync(workspace, { recursive: true, force: true });
  });

  /**
   * Lists every file below the workspace, relative to it, with forward slashes.
   *
   * @returns the sorted file paths.
   */
  function listWorkspaceFiles(): string[] {
    return readdirSync(workspace, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name).slice(workspace.length + 1))
      .map((path) => path.replaceAll('\\', '/'))
      .sort();
  }

  it('fetches the config of a fixture into the cache once its SHA-256 and MD5 verify', async () => {
    const fixture: IReferenceFixture = {
      config,
      tests: {
        repository: 'example/sdk',
        commit: 'a'.repeat(40),
        cacheDirectory: 'src',
        include: [],
        files: [],
      },
    };
    const { fetchFunction, calls } = stubFetch(configBytes);

    await fetchFixture(fixture, cacheRoot, fetchFunction);

    expect(calls()).toBe(1);
    expect(readFileSync(join(cacheRoot, config.cacheFile))).toEqual(Buffer.from(configBytes));
  });

  it('refuses a config whose SHA-256 differs, naming both hashes, and caches nothing', async () => {
    const { fetchFunction } = stubFetch(new TextEncoder().encode('organization: tampered\n'));

    await expect(fetchPinnedConfig(config, cacheRoot, fetchFunction)).rejects.toThrow(
      `Refused ${config.url}: its SHA-256 is `,
    );
    expect(listWorkspaceFiles()).toEqual(['fixture/reference.json']);
  });

  it('refuses a config whose SHA-256 verifies but whose MD5 differs, and removes it', async () => {
    const { fetchFunction } = stubFetch(configBytes);
    const wrongMd5 = '0'.repeat(32);

    await expect(
      fetchPinnedConfig({ ...config, md5: wrongMd5 }, cacheRoot, fetchFunction),
    ).rejects.toThrow(`its MD5 is ${config.md5}, not the pinned ${wrongMd5}.`);
    expect(existsSync(join(cacheRoot, config.cacheFile))).toBe(false);
  });

  it('writes no byte outside the cache', async () => {
    await fetchPinnedConfig(config, cacheRoot, stubFetch(configBytes).fetchFunction);

    expect(listWorkspaceFiles()).toEqual([
      '.cache/example-config.stainless.yml',
      'fixture/reference.json',
    ]);
  });
});

describe('isReferenceFixture', () => {
  const valid = {
    specUrl: 'u',
    specSha256: 's',
    specCacheFile: 'f',
    tests: { files: [] },
  };

  it('accepts a fixture and tolerates extra keys', () => {
    expect(isReferenceFixture({ ...valid, apiMdUrl: 'x' })).toBe(true);
  });

  it('accepts a fixture with a complete config pin', () => {
    const config = { url: 'u', commit: 'c', sha256: 's', md5: 'm', cacheFile: 'f' };

    expect(isReferenceFixture({ ...valid, config })).toBe(true);
  });

  it('accepts a fixture with no spec at all', () => {
    expect(isReferenceFixture({ tests: { files: [] } })).toBe(true);
  });

  it.each([
    ['null', null],
    ['a string', 'x'],
    ['no tests', { ...valid, tests: undefined }],
    ['null tests', { ...valid, tests: null }],
    ['tests without a files array', { ...valid, tests: { files: 'x' } }],
    ['a non-string specUrl', { ...valid, specUrl: 1 }],
    ['no specCacheFile', { ...valid, specCacheFile: undefined }],
    [
      'a config pin without an md5',
      { ...valid, config: { url: 'u', commit: 'c', sha256: 's', cacheFile: 'f' } },
    ],
    ['a null config pin', { ...valid, config: null }],
  ])('rejects %s', (_label, value) => {
    expect(isReferenceFixture(value)).toBe(false);
  });
});
