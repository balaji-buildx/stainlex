// `pnpm parity:fetch`: downloads the third-party files the parity run reads, refuses each unless its
// SHA-256 is the pinned one, and stores it in the git-ignored `.cache/`. The parity run never fetches.
//
// Nothing fetched is committed, and nothing fetched is ever executed: it is read as data.
// - The spec (licence unclear) from its pinned web.archive.org URL.
// - `api.md` (MIT) from Anthropic's anthropic-sdk-typescript at tag sdk-v0.85.0 (commit 43686025cc44).
// - Two pinned sources (M2c task 101, OD-45): that repository's `tests/`, `scripts/` and build configs
//   at the same commit, and the cloudflare-typescript files M2c tasks 111 to 114 read at 6dbe1fc4.
//   Content comes only from raw.githubusercontent.com at the full commit SHA. A source not pinned yet
//   is listed once through api.github.com's tree API, and each download is checked against the git
//   blob hash in that listing before its SHA-256 is written into the source's reference file.
// A file already cached with its pinned SHA-256 is not downloaded again.
//
// Run by Node directly, with its built-in type stripping, so it uses only erasable TypeScript and
// imports nothing but Node built-ins, the reference files and the pure pin helpers.

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

import anthropicReference from './anthropic-0.85.0/reference.json' with { type: 'json' };
import cloudflareReference from './cloudflare-typescript/reference.json' with { type: 'json' };
import type { IPinnedFile } from './interfaces/i-pinned-file.js';
import type { IPinnedSource } from './interfaces/i-pinned-source.js';
import {
  isGitTree,
  rawFileUrl,
  selectPinnedEntries,
  toGitBlobSha1,
  toSha256,
  treeUrl,
} from './pinned-source.ts';

/** The first two bytes of every gzip stream. archive.org can serve the spec still gzip-encoded. */
const gzipMagicBytes: readonly number[] = [0x1f, 0x8b];

/** Where the fetched files are kept: git-ignored, so none is committed. */
const cacheDirectory = fileURLToPath(new URL('.cache/', import.meta.url));

/** The reference files a pin writes its SHA-256s into. */
const anthropicReferencePath = fileURLToPath(
  new URL('anthropic-0.85.0/reference.json', import.meta.url),
);
const cloudflareReferencePath = fileURLToPath(
  new URL('cloudflare-typescript/reference.json', import.meta.url),
);

/** GitHub's REST API refuses a request with no `User-Agent`. */
const listingHeaders: Readonly<Record<string, string>> = {
  accept: 'application/vnd.github+json',
  'user-agent': 'stainlex-parity-fetch',
};

/**
 * Says whether bytes are a gzip stream, by their magic number rather than by a response header,
 * because archive.org does not always label an encoded body.
 *
 * @param bytes - the downloaded bytes.
 * @returns `true` when they start with the gzip magic number.
 */
function isGzip(bytes: Uint8Array): boolean {
  return gzipMagicBytes.every((magicByte, index) => bytes[index] === magicByte);
}

/**
 * Downloads one URL's bytes.
 *
 * @param url - where to download from.
 * @param headers - request headers, if any.
 * @returns the bytes, decompressed when they are a gzip stream.
 * @throws Error when the server answers with a status other than 2xx.
 */
async function download(
  url: string,
  headers: Readonly<Record<string, string>> = {},
): Promise<Uint8Array> {
  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`${url} answered ${String(response.status)}.`);
  }
  const downloaded = new Uint8Array(await response.arrayBuffer());
  return isGzip(downloaded) ? gunzipSync(downloaded) : downloaded;
}

/**
 * Says whether a cache file exists with the pinned SHA-256, so it need not be downloaded again.
 *
 * @param cacheFile - its path below `.cache/`.
 * @param pinnedSha256 - the SHA-256 it must have.
 * @returns `true` when it is cached and matches.
 */
function isCachedWith(cacheFile: string, pinnedSha256: string): boolean {
  const cachePath = join(cacheDirectory, cacheFile);
  return existsSync(cachePath) && toSha256(readFileSync(cachePath)) === pinnedSha256;
}

/**
 * Stores bytes in the cache: written beside the final name and renamed into place, so an
 * interrupted write never leaves a file the parity run would trust.
 *
 * @param cacheFile - its path below `.cache/`.
 * @param bytes - the checked bytes.
 */
function storeCacheFile(cacheFile: string, bytes: Uint8Array): void {
  const cachePath = join(cacheDirectory, cacheFile);
  mkdirSync(dirname(cachePath), { recursive: true });
  writeFileSync(`${cachePath}.partial`, bytes);
  renameSync(`${cachePath}.partial`, cachePath);
}

/**
 * Fetches one pinned file unless it is already cached with its SHA-256.
 *
 * @param url - where to download it from.
 * @param pinnedSha256 - the SHA-256 it must have.
 * @param cacheFile - its path below `.cache/`.
 * @throws Error when the download fails or the SHA-256 does not match.
 */
async function fetchPinnedFile(
  url: string,
  pinnedSha256: string,
  cacheFile: string,
): Promise<void> {
  if (isCachedWith(cacheFile, pinnedSha256)) {
    console.log(`Kept ${cacheFile}: already cached with the pinned SHA-256.`);
    return;
  }
  const bytes = await download(url);
  const sha256 = toSha256(bytes);
  if (sha256 !== pinnedSha256) {
    throw new Error(`Refused ${url}: its SHA-256 is ${sha256}, not the pinned ${pinnedSha256}.`);
  }
  storeCacheFile(cacheFile, bytes);
  console.log(`Stored ${cacheFile} (SHA-256 ${sha256}).`);
}

/**
 * Pins a source that has no pinned files yet: lists its commit's tree once, downloads each file the
 * include rules keep, checks it against the listing's git blob hash, and stores it.
 *
 * @remarks
 * A file that fails is reported and skipped rather than ending the run, so one bad path costs one
 * file. The listing is kept in the cache beside the files, so later questions about paths need no
 * network.
 *
 * @param source - the unpinned source.
 * @returns the pins of every file that was stored, sorted by path.
 * @throws Error when the listing itself cannot be read.
 */
async function pinSource(source: IPinnedSource): Promise<IPinnedFile[]> {
  console.log(`Listing ${treeUrl(source)} for the rules ${source.include.join(', ')}.`);
  const listingBytes = await download(treeUrl(source), listingHeaders);
  storeCacheFile(`${source.cacheDirectory}.tree.json`, listingBytes);
  const listing: unknown = JSON.parse(new TextDecoder().decode(listingBytes));
  if (!isGitTree(listing)) {
    throw new Error(`${treeUrl(source)} did not answer with a tree listing.`);
  }
  if (listing.truncated) {
    console.error(
      `The listing of ${source.repository} is truncated: some matching files may be missing.`,
    );
  }
  const pins: IPinnedFile[] = [];
  for (const entry of selectPinnedEntries(listing, source.include)) {
    try {
      const bytes = await download(rawFileUrl(source, entry.path));
      if (toGitBlobSha1(bytes) !== entry.sha) {
        throw new Error(`its git blob hash is not the listed ${entry.sha}`);
      }
      storeCacheFile(join(source.cacheDirectory, entry.path), bytes);
      pins.push({ path: entry.path, sha256: toSha256(bytes) });
      console.log(`Pinned ${entry.path} (${String(bytes.byteLength)} bytes).`);
    } catch (error) {
      process.exitCode = 1;
      console.error(
        `Skipped ${entry.path}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  return pins;
}

/**
 * Fetches every pinned file of a pinned source, refusing any whose SHA-256 differs.
 *
 * @param source - the pinned source.
 * @throws Error on the first download that fails or does not match.
 */
async function fetchPinnedSource(source: IPinnedSource): Promise<void> {
  for (const file of source.files) {
    await fetchPinnedFile(
      rawFileUrl(source, file.path),
      file.sha256,
      join(source.cacheDirectory, file.path),
    );
  }
}

/**
 * Fetches a source if it is pinned, or pins it if it is not.
 *
 * @param source - the source.
 * @param recordPins - writes the new pins into the source's reference file.
 */
async function fetchSource(
  source: IPinnedSource,
  recordPins: (pins: IPinnedFile[]) => void,
): Promise<void> {
  if (source.files.length > 0) {
    await fetchPinnedSource(source);
    return;
  }
  try {
    const pins = await pinSource(source);
    recordPins(pins);
    console.log(`Wrote ${String(pins.length)} pins for ${source.repository} at ${source.commit}.`);
  } catch (error) {
    // A listing that cannot be read leaves this source unpinned, but not the next one.
    process.exitCode = 1;
    console.error(
      `Did not pin ${source.repository}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

/**
 * Writes a reference file as two-space JSON with a final newline.
 *
 * @param path - the file.
 * @param content - what it holds.
 */
function writeReference<TContent>(path: string, content: TContent): void {
  writeFileSync(path, `${JSON.stringify(content, null, 2)}\n`);
}

const anthropicTests: IPinnedSource = anthropicReference.tests;
const cloudflareSource: IPinnedSource = cloudflareReference;

await fetchPinnedFile(
  anthropicReference.specUrl,
  anthropicReference.specSha256,
  anthropicReference.specCacheFile,
);
await fetchPinnedFile(
  anthropicReference.apiMdUrl,
  anthropicReference.apiMdSha256,
  anthropicReference.apiMdCacheFile,
);
await fetchSource(anthropicTests, (files) => {
  writeReference(anthropicReferencePath, {
    ...anthropicReference,
    tests: { ...anthropicTests, files },
  });
});
await fetchSource(cloudflareSource, (files) => {
  writeReference(cloudflareReferencePath, { ...cloudflareSource, files });
});
