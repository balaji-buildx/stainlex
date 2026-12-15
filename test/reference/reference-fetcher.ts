// The one implementation behind `pnpm reference:fetch` and `pnpm parity:fetch`: download with an injected
// `fetch`, decode gzip, check the pinned SHA-256 and keep the file in a git-ignored cache. The scripts
// (fetch-reference.ts, parity/fetch-spec.ts) only wire it to the real `fetch`, their cache and their logs.
//
// Run under plain Node by those scripts, with its built-in type stripping, so it uses only erasable
// TypeScript and imports nothing but Node built-ins, the pin helpers and types.

import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { gunzipSync } from 'node:zlib';

import type { IPinnedFile } from '../parity/interfaces/i-pinned-file.js';
import type { IPinnedSource } from '../parity/interfaces/i-pinned-source.js';
import {
  downloadPinnedEntries,
  emptyBytes,
  isGitTree,
  rawFileUrl,
  toSha256,
  treeUrl,
} from '../parity/pinned-source.ts';
import { readArchiveEntries } from './reference-archive.ts';
import { ReferenceHashMismatchException } from './exceptions/reference-hash-mismatch.exception.ts';
import type { IArchiveEntry } from './interfaces/i-archive-entry.js';
import type { IPinnedSourceListing } from './interfaces/i-pinned-source-listing.js';
import type { IReferenceConfigPin } from './interfaces/i-reference-config-pin.js';
import type { IReferenceFixture } from './interfaces/i-reference-fixture.js';

/** The first two bytes of every gzip stream. */
const gzipMagicBytes: readonly number[] = [0x1f, 0x8b];

/** GitHub's REST API refuses a request with no `User-Agent`. */
const listingHeaders: Readonly<Record<string, string>> = {
  accept: 'application/vnd.github+json',
  'user-agent': 'stainlex-reference-fetch',
};

/**
 * The statuses a download retries: a rate limit (archive.org answers 429 when CI jobs fetch the same pinned spec at
 * once on a cold cache) and the gateway errors a busy host gives. Any other status fails at once.
 */
const retryableStatuses: readonly number[] = [429, 502, 503, 504];

/** How many times a download is tried in all before a retryable status fails it. */
const downloadAttempts = 5;

/** The wait before the first retry; each later retry waits twice as long (10 s, 20 s, 40 s, 80 s). */
const firstRetryDelayMs = 10_000;

/** The longest wait a `Retry-After` header can ask for. */
const longestRetryDelayMs = 120_000;

/**
 * Copies of pinned files whose own source cannot be relied on, keyed by the pinned SHA-256. The Anthropic spec's
 * Stainless bucket no longer serves it and web.archive.org times out from GitHub's runners, so it is re-hosted
 * unchanged as an asset of the `fixture-anthropic-04225437` release. A mirror is tried first; the pin still checks
 * every byte, and the pinned URL is the fallback.
 */
export const pinnedFileMirrors: ReadonlyMap<string, string> = new Map([
  [
    '04225437444990f383d0581df2f07022baab6ad510de0f3a8bd6b07c38d83cc9',
    'https://github.com/stainlexhq/stainlex/releases/download/fixture-anthropic-04225437/anthropic-04225437444990f383d0581df2f07022baab6ad510de0f3a8bd6b07c38d83cc9.yml',
  ],
]);

/**
 * Where each pinned source is re-hosted, unchanged, as one `<cacheDirectory>.tar.gz` (`pnpm reference:pack`): the
 * assets of the `fixture-reference-sources` release. A cold cache reads a source in one request instead of one per
 * file; every entry is still checked against its pin, and the pinned URLs fill in whatever the tarball lacks.
 */
export const pinnedSourceArchiveBaseUrl =
  'https://github.com/stainlexhq/stainlex/releases/download/fixture-reference-sources';

/** Reads one URL, as the global `fetch` does. */
export type FetchFunction = (url: string, init?: RequestInit) => Promise<Response>;

/** Waits the given milliseconds; a real timer in the scripts, an instant stub in tests. */
export type WaitFunction = (delayMs: number) => Promise<void>;

/** Waits on a real timer. */
const waitOnTimer: WaitFunction = (delayMs) =>
  new Promise((resolve) => {
    setTimeout(resolve, delayMs);
  });

/**
 * Chooses the wait before retry number `retry` (1 for the first): the `Retry-After` seconds when the response gives
 * a number, capped at `longestRetryDelayMs`, else the doubling backoff.
 *
 * @param retryAfter - the response's `Retry-After` header, or `null` when there is none or no response came back.
 * @param retry - which retry this wait comes before, from 1.
 * @returns the wait in milliseconds.
 */
function resolveRetryDelayMs(retryAfter: string | null, retry: number): number {
  const retryAfterSeconds = Number(retryAfter);
  const hasRetryAfter = Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0;
  if (hasRetryAfter) {
    return Math.min(retryAfterSeconds * 1000, longestRetryDelayMs);
  }
  return firstRetryDelayMs * 2 ** (retry - 1);
}

/**
 * Fetches a URL, retrying a failed connection or a retryable status (`retryableStatuses`) with backoff, up to
 * `downloadAttempts` tries in all. The last try's outcome stands: its response, or its connection error.
 *
 * @param url - where to download from.
 * @param fetchFunction - `fetch` in the script, a stub in tests.
 * @param headers - request headers.
 * @param wait - waits between retries.
 * @returns the first response that is not retryable, or the last try's response.
 */
async function fetchWithRetries(
  url: string,
  fetchFunction: FetchFunction,
  headers: Readonly<Record<string, string>>,
  wait: WaitFunction,
): Promise<Response> {
  for (let retry = 1; retry < downloadAttempts; retry += 1) {
    const response = await fetchFunction(url, { headers }).catch(() => undefined);
    if (response !== undefined && !retryableStatuses.includes(response.status)) {
      return response;
    }
    await wait(resolveRetryDelayMs(response?.headers.get('retry-after') ?? null, retry));
  }
  return fetchFunction(url, { headers });
}

/**
 * Downloads one URL's bytes, decompressing gzip before they are hashed.
 *
 * @remarks
 * The decision is made on the gzip magic number, not on the `Content-Encoding` header: `fetch` already
 * decodes a labelled body, while archive.org serves the archived spec gzip-encoded without always
 * labelling it (R1 §0). Either way the caller hashes the decoded bytes.
 *
 * A failed connection, a rate limit or a gateway error is retried with backoff (`fetchWithRetries`); any other
 * non-2xx status fails at once.
 *
 * @param url - where to download from.
 * @param fetchFunction - `fetch` in the script, a stub in tests.
 * @param headers - request headers, if any.
 * @param wait - waits between retries; a real timer unless a test passes a stub.
 * @returns the decoded bytes.
 * @throws Error when the server answers with a status other than 2xx, or the connection fails, after the retries.
 */
export async function downloadBytes(
  url: string,
  fetchFunction: FetchFunction,
  headers: Readonly<Record<string, string>> = {},
  wait: WaitFunction = waitOnTimer,
): Promise<Uint8Array> {
  const response = await fetchWithRetries(url, fetchFunction, headers, wait);
  if (!response.ok) {
    throw new Error(`${url} answered ${String(response.status)}.`);
  }
  const downloaded = new Uint8Array(await response.arrayBuffer());
  const isGzip = gzipMagicBytes.every((magicByte, index) => downloaded[index] === magicByte);
  return isGzip ? gunzipSync(downloaded) : downloaded;
}

/**
 * Writes bytes into a cache: beside the final name and renamed into place, so an interrupted write
 * never leaves a file a later run would trust.
 *
 * @param cachePath - the file's absolute cache path.
 * @param bytes - the checked bytes.
 */
export function storeCacheFile(cachePath: string, bytes: Uint8Array): void {
  mkdirSync(dirname(cachePath), { recursive: true });
  writeFileSync(`${cachePath}.partial`, bytes);
  renameSync(`${cachePath}.partial`, cachePath);
}

/**
 * Downloads a pinned file's bytes from its mirror (`pinnedFileMirrors`) when it has one, else from its pinned URL;
 * when the mirror fails or serves other bytes, the pinned URL is tried. The caller checks the SHA-256 again.
 *
 * @param url - the pinned URL.
 * @param pinnedSha256 - the SHA-256 the decoded bytes must have.
 * @param fetchFunction - `fetch` in the script, a stub in tests.
 * @returns the decoded bytes.
 */
async function downloadPinnedBytes(
  url: string,
  pinnedSha256: string,
  fetchFunction: FetchFunction,
): Promise<Uint8Array> {
  const mirrorUrl = pinnedFileMirrors.get(pinnedSha256);
  if (mirrorUrl !== undefined) {
    const mirrored = await downloadBytes(mirrorUrl, fetchFunction).catch(() => undefined);
    if (mirrored !== undefined && toSha256(mirrored) === pinnedSha256) {
      return mirrored;
    }
  }
  return downloadBytes(url, fetchFunction);
}

/**
 * Says whether a file is already cached with its pinned SHA-256.
 *
 * @param cachePath - the file's absolute cache path.
 * @param pinnedSha256 - the SHA-256 it must have.
 * @returns `true` when the cached copy can be kept.
 */
function isCachedWithSha256(cachePath: string, pinnedSha256: string): boolean {
  return existsSync(cachePath) && toSha256(readFileSync(cachePath)) === pinnedSha256;
}

/**
 * Fetches one pinned file into the cache unless it is already cached with its SHA-256.
 *
 * @remarks
 * A mismatching download is never written. An empty file is never downloaded (the host refuses to serve
 * one): it is stored when its pinned SHA-256 is the empty file's.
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
  if (isCachedWithSha256(cachePath, pinnedSha256)) {
    return false;
  }
  const bytes =
    pinnedSha256 === toSha256(emptyBytes)
      ? emptyBytes
      : await downloadPinnedBytes(url, pinnedSha256, fetchFunction);
  const sha256 = toSha256(bytes);
  if (sha256 !== pinnedSha256) {
    throw new ReferenceHashMismatchException(url, pinnedSha256, sha256);
  }
  storeCacheFile(cachePath, bytes);
  return true;
}

/**
 * Stores the files a source's tarball (`pinnedSourceArchiveBaseUrl`) holds for the pins that are not cached yet.
 *
 * @remarks
 * An entry is kept only when its path is one of those pins and its SHA-256 is the pin; anything else in the
 * tarball is ignored. A tarball that is missing, fails to download after the retries, or is truncated, malformed or
 * names an unsafe path stores nothing, and the caller fetches every file from its pinned URL as before.
 *
 * @param source - the pinned source.
 * @param uncachedFiles - its pins whose cached copy is missing or has another SHA-256.
 * @param cacheRoot - the absolute cache directory.
 * @param fetchFunction - `fetch` in the script, a stub in tests.
 * @returns the paths stored from the tarball.
 */
async function storeSourceArchive(
  source: IPinnedSource,
  uncachedFiles: readonly IPinnedFile[],
  cacheRoot: string,
  fetchFunction: FetchFunction,
): Promise<Set<string>> {
  const archiveUrl = `${pinnedSourceArchiveBaseUrl}/${source.cacheDirectory}.tar.gz`;
  const entries: IArchiveEntry[] = await downloadBytes(archiveUrl, fetchFunction)
    .then(readArchiveEntries)
    .catch(() => []);
  const pins = new Map(uncachedFiles.map((file) => [file.path, file.sha256]));
  const stored = new Set<string>();
  for (const entry of entries) {
    if (pins.get(entry.path) === toSha256(entry.bytes)) {
      storeCacheFile(join(cacheRoot, source.cacheDirectory, entry.path), entry.bytes);
      stored.add(entry.path);
    }
  }
  return stored;
}

/**
 * Fetches every pinned file of a pinned source into `<cacheRoot>/<source.cacheDirectory>/`.
 *
 * @remarks
 * When any pin is not cached, the source's tarball is read first (`storeSourceArchive`); the pins it did not fill
 * are then fetched one by one from their pinned URLs. A complete cache sends no request.
 *
 * @param source - the pinned source.
 * @param cacheRoot - the absolute cache directory.
 * @param fetchFunction - `fetch` in the script, a stub in tests.
 * @param onFile - told, per file and in order, the pinned file and whether it was downloaded
 *   (`false`: the cached copy was kept); the scripts do their logging here.
 * @throws ReferenceHashMismatchException on the first file whose SHA-256 differs.
 */
export async function fetchPinnedSource(
  source: IPinnedSource,
  cacheRoot: string,
  fetchFunction: FetchFunction,
  onFile: (file: IPinnedFile, downloaded: boolean) => void = () => undefined,
): Promise<void> {
  const uncachedFiles = source.files.filter(
    (file) => !isCachedWithSha256(join(cacheRoot, source.cacheDirectory, file.path), file.sha256),
  );
  const archived =
    uncachedFiles.length > 0
      ? await storeSourceArchive(source, uncachedFiles, cacheRoot, fetchFunction)
      : new Set<string>();
  for (const file of source.files) {
    const downloaded =
      archived.has(file.path) ||
      (await fetchPinnedFile(
        rawFileUrl(source, file.path),
        file.sha256,
        join(cacheRoot, source.cacheDirectory, file.path),
        fetchFunction,
      ));
    onFile(file, downloaded);
  }
}

/**
 * Fetches a fetch-only pinned config into the cache and checks its MD5, the SDK's `config_hash`.
 *
 * @remarks
 * The SHA-256 is checked before anything is written (`fetchPinnedFile`); the MD5 is checked on the
 * cached bytes, so a config whose MD5 differs is removed rather than left for a later run to trust.
 *
 * @param config - the pinned config.
 * @param cacheRoot - the absolute cache directory.
 * @param fetchFunction - `fetch` in the script, a stub in tests.
 * @throws ReferenceHashMismatchException when the SHA-256 or the MD5 differs.
 */
export async function fetchPinnedConfig(
  config: IReferenceConfigPin,
  cacheRoot: string,
  fetchFunction: FetchFunction,
): Promise<void> {
  const cachePath = join(cacheRoot, config.cacheFile);
  await fetchPinnedFile(config.url, config.sha256, cachePath, fetchFunction);
  const md5 = createHash('md5').update(readFileSync(cachePath)).digest('hex');
  if (md5 !== config.md5) {
    rmSync(cachePath);
    throw new ReferenceHashMismatchException(config.url, config.md5, md5, 'MD5');
  }
}

/**
 * Fetches a fixture's spec, its fetch-only config, if any, and every pinned file of its repository into the cache.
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
  const { specUrl, specSha256, specCacheFile } = fixture;
  if (specUrl !== undefined && specSha256 !== undefined && specCacheFile !== undefined) {
    await fetchPinnedFile(specUrl, specSha256, join(cacheRoot, specCacheFile), fetchFunction);
  }
  if (fixture.config !== undefined) {
    await fetchPinnedConfig(fixture.config, cacheRoot, fetchFunction);
  }
  await fetchPinnedSource(fixture.tests, cacheRoot, fetchFunction);
}

/**
 * Pins a source that has no pinned files yet: lists the commit's tree once, downloads each file the
 * include rules keep and checks it against the listing's git blob hash.
 *
 * @remarks
 * All or nothing (`downloadPinnedEntries`): a truncated listing or any file that fails to download or
 * match refuses the whole pin, so the caller never writes a partial `files` list. Nothing is stored:
 * the caller decides what to keep.
 *
 * @param source - the source, with `files` empty.
 * @param fetchFunction - `fetch` in the script, a stub in tests.
 * @returns the raw listing and every kept file with its bytes and SHA-256, sorted by path.
 * @throws Error when the listing cannot be read, is truncated, or any file failed.
 */
export async function pinSourceFiles(
  source: IPinnedSource,
  fetchFunction: FetchFunction,
): Promise<IPinnedSourceListing> {
  const listingBytes = await downloadBytes(treeUrl(source), fetchFunction, listingHeaders);
  const listing: unknown = JSON.parse(new TextDecoder().decode(listingBytes));
  if (!isGitTree(listing)) {
    throw new Error(`${treeUrl(source)} did not answer with a tree listing.`);
  }
  const downloads = await downloadPinnedEntries(source, listing, (url) =>
    downloadBytes(url, fetchFunction),
  );
  return { listingBytes, downloads };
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
 * Says whether parsed JSON names its spec completely or not at all: a fixture with some of the three
 * spec fields could not be fetched.
 *
 * @param value - the parsed object.
 * @returns `true` when all three spec fields are strings, or none is.
 */
function hasAllOrNoSpecFields(value: object): boolean {
  const specKeys = ['specUrl', 'specSha256', 'specCacheFile'];
  const specFieldCount = specKeys.filter((key) => hasString(value, key)).length;
  return specFieldCount === 0 || specFieldCount === specKeys.length;
}

/**
 * Says whether parsed JSON has no `config` pin or a complete one.
 *
 * @param value - the parsed object.
 * @returns `true` when `config` is absent, or an object whose five fields are all strings.
 */
function hasNoOrCompleteConfigPin(value: object): boolean {
  if (!('config' in value)) {
    return true;
  }
  const { config } = value;
  const configKeys = ['url', 'commit', 'sha256', 'md5', 'cacheFile'];
  return (
    typeof config === 'object' &&
    config !== null &&
    configKeys.every((key) => hasString(config, key))
  );
}

/**
 * Says whether a parsed `tests` field is a pinned source with a `files` array.
 *
 * @param tests - the parsed `tests` field.
 * @returns `true` when it is an object with a `files` array.
 */
function hasFilesArray(tests: unknown): boolean {
  return (
    typeof tests === 'object' && tests !== null && 'files' in tests && Array.isArray(tests.files)
  );
}

/**
 * Says whether parsed JSON is a reference fixture, so a malformed `reference.json` fails by name
 * instead of as a missing property deep in a fetch.
 *
 * @param value - the parsed `reference.json`.
 * @returns `true` when it has the spec fields (all three, or none), a complete `config` pin or none, and
 *   a `tests` source with a `files` array.
 */
export function isReferenceFixture(value: unknown): value is IReferenceFixture {
  if (typeof value !== 'object' || value === null || !('tests' in value)) {
    return false;
  }
  return (
    hasAllOrNoSpecFields(value) && hasNoOrCompleteConfigPin(value) && hasFilesArray(value.tests)
  );
}

/**
 * Fetches one fixture, pinning its repository first when it has no pinned files.
 *
 * @remarks
 * A pin rewrites `reference.json` as two-space JSON with every other key of the parsed file kept as it
 * was (an anthropic fixture's `apiMd*` fields, for one); only `tests.files` is filled in.
 *
 * @param referencePath - the fixture's `reference.json`.
 * @param cacheRoot - the absolute cache directory.
 * @param fetchFunction - `fetch` in the script, a stub in tests.
 * @returns how many pins were written (0 when the fixture was already pinned).
 * @throws Error when `reference.json` is not a fixture, a pin is refused, or a download fails.
 */
export async function fetchReferenceFixture(
  referencePath: string,
  cacheRoot: string,
  fetchFunction: FetchFunction,
): Promise<number> {
  const fixture: unknown = JSON.parse(readFileSync(referencePath, 'utf8'));
  if (!isReferenceFixture(fixture)) {
    throw new Error(`${referencePath} is not a reference fixture.`);
  }
  let pinned: IReferenceFixture = fixture;
  let pinsWritten = 0;
  if (fixture.tests.files.length === 0) {
    const { downloads } = await pinSourceFiles(fixture.tests, fetchFunction);
    const files: IPinnedFile[] = downloads.map(({ path, sha256 }) => ({ path, sha256 }));
    pinned = { ...fixture, tests: { ...fixture.tests, files } };
    writeFileSync(referencePath, `${JSON.stringify(pinned, null, 2)}\n`);
    pinsWritten = files.length;
  }
  await fetchFixture(pinned, cacheRoot, fetchFunction);
  return pinsWritten;
}

/**
 * Lists the reference fixtures: every directory below `test/reference/` that holds a `reference.json`.
 *
 * @param referenceRoot - `test/reference/`.
 * @returns the fixture names, sorted.
 */
export function listReferenceFixtureNames(referenceRoot: string): string[] {
  return readdirSync(referenceRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== '.cache')
    .map((entry) => entry.name)
    .filter((name) => readdirSync(join(referenceRoot, name)).includes('reference.json'))
    .sort();
}
