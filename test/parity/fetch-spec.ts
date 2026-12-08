// `pnpm parity:fetch`: downloads the third-party files the parity run reads, refuses each unless its
// SHA-256 is the pinned one, and stores it in the git-ignored `.cache/`. The parity run never fetches.
//
// Nothing fetched is committed, and nothing fetched is ever executed: it is read as data.
// - The spec (licence unclear) from its pinned web.archive.org URL.
// - `api.md` (MIT) from Anthropic's anthropic-sdk-typescript at the full commit of tag sdk-v0.85.0.
// - Two pinned sources (M2c task 101, OD-45): that repository's `tests/`, `scripts/` and build configs
//   at the same commit, and the cloudflare-typescript files M2c tasks 111 to 114 read at 6dbe1fc4.
//   Content comes only from raw.githubusercontent.com at the full commit SHA. A source not pinned yet
//   is listed once through api.github.com's tree API, and each download is checked against the git
//   blob hash in that listing before its SHA-256 is written into the source's reference file.
// A file already cached with its pinned SHA-256 is not downloaded again.
//
// Run by Node directly, with its built-in type stripping, so it uses only erasable TypeScript and
// imports nothing but Node built-ins, the reference files and the shared fetcher
// (test/reference/reference-fetcher.ts), which holds the download, gzip, SHA-256 and pin logic.

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import anthropicReference from './anthropic-0.85.0/reference.json' with { type: 'json' };
import cloudflareReference from './cloudflare-typescript/reference.json' with { type: 'json' };
import type { IPinnedFile } from './interfaces/i-pinned-file.js';
import type { IPinnedSource } from './interfaces/i-pinned-source.js';
import { treeUrl } from './pinned-source.ts';
import {
  fetchPinnedFile,
  fetchPinnedSource,
  pinSourceFiles,
  storeCacheFile,
} from '../reference/reference-fetcher.ts';

/** Where the fetched files are kept: git-ignored, so none is committed. */
const cacheDirectory = fileURLToPath(new URL('.cache/', import.meta.url));

/** The reference files a pin writes its SHA-256s into. */
const anthropicReferencePath = fileURLToPath(
  new URL('anthropic-0.85.0/reference.json', import.meta.url),
);
const cloudflareReferencePath = fileURLToPath(
  new URL('cloudflare-typescript/reference.json', import.meta.url),
);

/**
 * Fetches one pinned file unless it is already cached with its SHA-256, and says which.
 *
 * @param url - where to download it from.
 * @param pinnedSha256 - the SHA-256 it must have.
 * @param cacheFile - its path below `.cache/`.
 * @throws Error when the download fails or the SHA-256 does not match.
 */
async function fetchLoggedFile(
  url: string,
  pinnedSha256: string,
  cacheFile: string,
): Promise<void> {
  logCacheFile(
    cacheFile,
    pinnedSha256,
    await fetchPinnedFile(url, pinnedSha256, join(cacheDirectory, cacheFile), fetch),
  );
}

/**
 * Says whether a pinned file was downloaded or already cached.
 *
 * @param cacheFile - its path below `.cache/`.
 * @param sha256 - its pinned SHA-256.
 * @param downloaded - `false` when the cached copy was kept.
 */
function logCacheFile(cacheFile: string, sha256: string, downloaded: boolean): void {
  console.log(
    downloaded
      ? `Stored ${cacheFile} (SHA-256 ${sha256}).`
      : `Kept ${cacheFile}: already cached with the pinned SHA-256.`,
  );
}

/**
 * Pins a source that has no pinned files yet: lists its commit's tree once, downloads each file the
 * include rules keep and checks it against the listing's git blob hash, then stores them all.
 *
 * @remarks
 * All or nothing (`downloadPinnedEntries`): a truncated listing, or any file that fails to download
 * or match, refuses the whole pin, so no file is stored and no pin is written. The listing is kept in
 * the cache, so later questions about paths need no network.
 *
 * @param source - the unpinned source.
 * @returns the pins of every file, sorted by path.
 * @throws Error when the listing cannot be read, is truncated, or any file failed.
 */
async function pinSource(source: IPinnedSource): Promise<IPinnedFile[]> {
  console.log(`Listing ${treeUrl(source)} for the rules ${source.include.join(', ')}.`);
  const { listingBytes, downloads } = await pinSourceFiles(source, fetch);
  storeCacheFile(join(cacheDirectory, `${source.cacheDirectory}.tree.json`), listingBytes);
  for (const file of downloads) {
    storeCacheFile(join(cacheDirectory, source.cacheDirectory, file.path), file.bytes);
    console.log(`Pinned ${file.path} (${String(file.bytes.byteLength)} bytes).`);
  }
  return downloads.map((file) => ({ path: file.path, sha256: file.sha256 }));
}

/**
 * Fetches every pinned file of a pinned source, refusing any whose SHA-256 differs.
 *
 * @param source - the pinned source.
 * @throws Error on the first download that fails or does not match.
 */
async function fetchLoggedSource(source: IPinnedSource): Promise<void> {
  await fetchPinnedSource(source, cacheDirectory, fetch, (file, downloaded) => {
    logCacheFile(join(source.cacheDirectory, file.path), file.sha256, downloaded);
  });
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
    await fetchLoggedSource(source);
    return;
  }
  try {
    const pins = await pinSource(source);
    recordPins(pins);
    console.log(`Wrote ${String(pins.length)} pins for ${source.repository} at ${source.commit}.`);
  } catch (error) {
    // A refused pin leaves this source unpinned and writes nothing, but does not stop the next one.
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

await fetchLoggedFile(
  anthropicReference.specUrl,
  anthropicReference.specSha256,
  anthropicReference.specCacheFile,
);
await fetchLoggedFile(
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
