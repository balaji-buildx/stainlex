// The network-free core of `pnpm reference:fetch`: download with an injected `fetch`, decode gzip, check
// the pinned SHA-256 and keep the file in the git-ignored cache. The script in fetch-reference.ts only
// wires it to the real `fetch` and the fixture files.
//
// Run under plain Node by fetch-reference.ts, with its built-in type stripping, so it uses only erasable
// TypeScript and imports nothing but Node built-ins, the pin helpers and types.

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { gunzipSync } from 'node:zlib';

import type { IPinnedFile } from '../parity/interfaces/i-pinned-file.js';
import {
  downloadPinnedEntries,
  isGitTree,
  rawFileUrl,
  toSha256,
  treeUrl,
} from '../parity/pinned-source.ts';
import { ReferenceHashMismatchException } from './exceptions/reference-hash-mismatch.exception.ts';
import type { IReferenceFixture } from './interfaces/i-reference-fixture.js';

/** The first two bytes of every gzip stream. */
const gzipMagicBytes: readonly number[] = [0x1f, 0x8b];

/** GitHub's REST API refuses a request with no `User-Agent`. */
const listingHeaders: Readonly<Record<string, string>> = {
  accept: 'application/vnd.github+json',
  'user-agent': 'stainlex-reference-fetch',
};

/** Reads one URL, as the global `fetch` does. */
export type FetchFunction = (url: string, init?: RequestInit) => Promise<Response>;

/**
 * Downloads one URL's bytes, decompressing gzip before they are hashed.
 *
 * @remarks
 * The decision is made on the gzip magic number, not on the `Content-Encoding` header: `fetch` already
 * decodes a labelled body, while archive.org serves the archived spec gzip-encoded without always
 * labelling it (R1 §0). Either way the caller hashes the decoded bytes.
 *
 * @param url - where to download from.
 * @param fetchFunction - `fetch` in the script, a stub in tests.
 * @param headers - request headers, if any.
 * @returns the decoded bytes.
 * @throws Error when the server answers with a status other than 2xx.
 */
export async function downloadBytes(
  url: string,
  fetchFunction: FetchFunction,
  headers: Readonly<Record<string, string>> = {},
): Promise<Uint8Array> {
  const response = await fetchFunction(url, { headers });
  if (!response.ok) {
    throw new Error(`${url} answered ${String(response.status)}.`);
  }
  const downloaded = new Uint8Array(await response.arrayBuffer());
  const isGzip = gzipMagicBytes.every((magicByte, index) => downloaded[index] === magicByte);
  return isGzip ? gunzipSync(downloaded) : downloaded;
}

/**
 * Fetches one pinned file into the cache unless it is already cached with its SHA-256.
 *
 * @remarks
 * The bytes are written beside the final name and renamed into place, so an interrupted write never
 * leaves a file a later run would trust. A mismatching download is never written.
 *
 * @param url - where to download it from.
 * @param pinnedSha256 - the SHA-256 the decoded bytes must have.
 * @param cachePath - the file's absolute cache path.
 * @param fetchFunction - `fetch` in the script, a stub in tests.
 * @returns `true` when it was downloaded, `false` when the cached copy was kept.
 * @throws ReferenceHashMismatchException when the SHA-256 differs.
 */
export async function fetchPinnedFile(
  url: string,
  pinnedSha256: string,
  cachePath: string,
  fetchFunction: FetchFunction,
): Promise<boolean> {
  if (existsSync(cachePath) && toSha256(readFileSync(cachePath)) === pinnedSha256) {
    return false;
  }
  const bytes = await downloadBytes(url, fetchFunction);
  const sha256 = toSha256(bytes);
  if (sha256 !== pinnedSha256) {
    throw new ReferenceHashMismatchException(url, pinnedSha256, sha256);
  }
  mkdirSync(dirname(cachePath), { recursive: true });
  writeFileSync(`${cachePath}.partial`, bytes);
  renameSync(`${cachePath}.partial`, cachePath);
  return true;
}

/**
 * Fetches a fixture's spec and every pinned file of its repository into the cache.
 *
 * @param fixture - the parsed `reference.json`.
 * @param cacheRoot - the absolute cache directory (`test/reference/.cache`).
 * @param fetchFunction - `fetch` in the script, a stub in tests.
 * @throws ReferenceHashMismatchException on the first file whose SHA-256 differs.
 */
export async function fetchFixture(
  fixture: IReferenceFixture,
  cacheRoot: string,
  fetchFunction: FetchFunction,
): Promise<void> {
  await fetchPinnedFile(
    fixture.specUrl,
    fixture.specSha256,
    join(cacheRoot, fixture.specCacheFile),
    fetchFunction,
  );
  for (const file of fixture.tests.files) {
    await fetchPinnedFile(
      rawFileUrl(fixture.tests, file.path),
      file.sha256,
      join(cacheRoot, fixture.tests.cacheDirectory, file.path),
      fetchFunction,
    );
  }
}

/**
 * Pins a fixture whose repository has no pinned files yet: lists the commit's tree once, downloads each
 * file the include rules keep, checks it against the listing's git blob hash and returns the SHA-256s.
 *
 * @remarks
 * All or nothing (`downloadPinnedEntries`): a truncated listing or any file that fails to download or
 * match refuses the whole pin, so the caller never writes a partial `files` list.
 *
 * @param fixture - the fixture, with `tests.files` empty.
 * @param fetchFunction - `fetch` in the script, a stub in tests.
 * @returns the pins of every kept file, sorted by path.
 * @throws Error when the listing cannot be read, is truncated, or any file failed.
 */
export async function pinFixtureFiles(
  fixture: IReferenceFixture,
  fetchFunction: FetchFunction,
): Promise<IPinnedFile[]> {
  const listingBytes = await downloadBytes(treeUrl(fixture.tests), fetchFunction, listingHeaders);
  const listing: unknown = JSON.parse(new TextDecoder().decode(listingBytes));
  if (!isGitTree(listing)) {
    throw new Error(`${treeUrl(fixture.tests)} did not answer with a tree listing.`);
  }
  const downloads = await downloadPinnedEntries(fixture.tests, listing, (url) =>
    downloadBytes(url, fetchFunction),
  );
  return downloads.map((file) => ({ path: file.path, sha256: file.sha256 }));
}

/**
 * Says whether a field of parsed JSON is a string.
 *
 * @param value - the parsed object.
 * @param key - the field.
 * @returns `true` when the field holds a string.
 */
function hasString(value: object, key: string): boolean {
  return Object.entries(value).some(([name, field]) => name === key && typeof field === 'string');
}

/**
 * Says whether parsed JSON is a reference fixture, so a malformed `reference.json` fails by name
 * instead of as a missing property deep in a fetch.
 *
 * @param value - the parsed `reference.json`.
 * @returns `true` when it has the spec fields and a `tests` source with a `files` array.
 */
export function isReferenceFixture(value: unknown): value is IReferenceFixture {
  if (typeof value !== 'object' || value === null || !('tests' in value)) {
    return false;
  }
  const { tests } = value;
  return (
    ['specUrl', 'specSha256', 'specCacheFile'].every((key) => hasString(value, key)) &&
    typeof tests === 'object' &&
    tests !== null &&
    'files' in tests &&
    Array.isArray(tests.files)
  );
}
