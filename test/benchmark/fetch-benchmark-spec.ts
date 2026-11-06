// `pnpm benchmark:fetch`: downloads Cloudflare's published OpenAPI spec once, at the commit pinned
// in benchmark-reference.json, refuses it unless its SHA-256 is the pinned one, and stores it in
// the git-ignored `.cache/` with the licence text that must stay beside any copy. The benchmark run
// never fetches.
//
// Run by Node directly, with its built-in type stripping, so it uses only erasable TypeScript and
// imports nothing but Node built-ins and the reference file.

import { createHash } from 'node:crypto';
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import referenceJson from './benchmark-reference.json' with { type: 'json' };
import type { IBenchmarkReference } from './interfaces/i-benchmark-reference.js';

const reference: IBenchmarkReference = referenceJson;

/** Where the spec is kept: git-ignored, because the spec is a third party's and is never committed. */
const cacheDirectory = fileURLToPath(new URL('.cache/', import.meta.url));

/**
 * Downloads one file, checks its SHA-256 and stores it.
 *
 * @remarks
 * The file is written beside its final name and renamed into place only after the hash matched, so
 * a refused or interrupted download never leaves a cache file the benchmark would trust.
 *
 * @param url - where to download it from.
 * @param expectedSha256 - the SHA-256 it must have.
 * @param cacheFile - its name in the cache directory.
 * @throws Error when the download fails or the SHA-256 does not match.
 */
async function fetchPinnedFile(
  url: string,
  expectedSha256: string,
  cacheFile: string,
): Promise<void> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url} answered ${String(response.status)}.`);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  if (sha256 !== expectedSha256) {
    throw new Error(`Refused ${url}: its SHA-256 is ${sha256}, not the pinned ${expectedSha256}.`);
  }
  mkdirSync(cacheDirectory, { recursive: true });
  const cachePath = join(cacheDirectory, cacheFile);
  writeFileSync(`${cachePath}.partial`, bytes);
  renameSync(`${cachePath}.partial`, cachePath);
  console.log(`Stored ${url} (SHA-256 ${sha256}) at ${cachePath}.`);
}

await fetchPinnedFile(reference.licenceUrl, reference.licenceSha256, reference.licenceCacheFile);
await fetchPinnedFile(reference.specUrl, reference.specSha256, reference.specCacheFile);
