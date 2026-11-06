// `pnpm parity:fetch`: downloads the reference spec and the SDK's `api.md` once, refuses each unless
// its SHA-256 is the one pinned in reference.json, and stores it in the git-ignored `.cache/`. The
// parity run never fetches.
//
// Neither file is committed. The spec's licence is unclear. `api.md` is MIT, from Anthropic's
// anthropic-sdk-typescript repository at tag sdk-v0.85.0 (commit 43686025cc44); it is third-party
// material, so it is fetched like the spec rather than copied into this tree.
//
// Run by Node directly, with its built-in type stripping, so it uses only erasable TypeScript and
// imports nothing but Node built-ins and the reference file.

import { createHash } from 'node:crypto';
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

import reference from './anthropic-0.85.0/reference.json' with { type: 'json' };

/** The first two bytes of every gzip stream. archive.org can serve the spec still gzip-encoded. */
const gzipMagicBytes: readonly number[] = [0x1f, 0x8b];

/** Where the fetched files are kept: git-ignored, so neither is committed. */
const cacheDirectory = fileURLToPath(new URL('.cache/', import.meta.url));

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
 * Downloads, decompresses if needed, checks and stores one pinned file.
 *
 * @remarks
 * The file is written beside its final name and renamed into place only after the hash matched, so
 * a refused or interrupted download never leaves a cache file the parity run would trust.
 *
 * @param url - where to download it from.
 * @param pinnedSha256 - the SHA-256 it must have.
 * @param cacheFile - its file name in `.cache/`.
 * @throws Error when the download fails or the SHA-256 does not match.
 */
async function fetchPinnedFile(
  url: string,
  pinnedSha256: string,
  cacheFile: string,
): Promise<void> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url} answered ${String(response.status)}.`);
  }
  const downloaded = new Uint8Array(await response.arrayBuffer());
  const bytes = isGzip(downloaded) ? gunzipSync(downloaded) : downloaded;
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  if (sha256 !== pinnedSha256) {
    throw new Error(`Refused ${url}: its SHA-256 is ${sha256}, not the pinned ${pinnedSha256}.`);
  }
  mkdirSync(cacheDirectory, { recursive: true });
  const cachePath = join(cacheDirectory, cacheFile);
  writeFileSync(`${cachePath}.partial`, bytes);
  renameSync(`${cachePath}.partial`, cachePath);
  console.log(`Stored ${cacheFile} (SHA-256 ${sha256}) at ${cachePath}.`);
}

await fetchPinnedFile(reference.specUrl, reference.specSha256, reference.specCacheFile);
await fetchPinnedFile(reference.apiMdUrl, reference.apiMdSha256, reference.apiMdCacheFile);
