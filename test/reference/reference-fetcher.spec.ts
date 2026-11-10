import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { toSha256 } from '../parity/pinned-source.ts';
import type { IReferenceFixture } from './interfaces/i-reference-fixture.js';
import {
  downloadBytes,
  fetchFixture,
  fetchPinnedFile,
  type FetchFunction,
} from './reference-fetcher.ts';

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

    expect(calls()).toBe(2);
    expect(existsSync(join(cacheRoot, 'example-spec.yml'))).toBe(true);
    expect(existsSync(join(cacheRoot, 'example-tests', 'tests', 'a b.py'))).toBe(true);
  });
});
