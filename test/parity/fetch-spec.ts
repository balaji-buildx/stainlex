// `pnpm parity:fetch`: downloads the reference spec once, refuses it unless its SHA-256 is the one
// pinned in reference.json, and stores it in the git-ignored `.cache/`. The parity run never fetches.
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

/** Where the spec is kept: git-ignored, because the spec's licence is unclear. */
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
 * Downloads, decompresses if needed, checks and stores the spec.
 *
 * @remarks
 * The file is written beside its final name and renamed into place only after the hash matched, so
 * a refused or interrupted download never leaves a cache file the parity run would trust.
 *
 * @throws Error when the download fails or the SHA-256 does not match.
 */
async function fetchSpec(): Promise<void> {
  const response = await fetch(reference.specUrl);
  if (!response.ok) {
    throw new Error(`${reference.specUrl} answered ${String(response.status)}.`);
  }
  const downloaded = new Uint8Array(await response.arrayBuffer());
  const spec = isGzip(downloaded) ? gunzipSync(downloaded) : downloaded;
  const sha256 = createHash('sha256').update(spec).digest('hex');
  if (sha256 !== reference.specSha256) {
    throw new Error(
      `Refused the downloaded spec: its SHA-256 is ${sha256}, not the pinned ${reference.specSha256}.`,
    );
  }
  mkdirSync(cacheDirectory, { recursive: true });
  const cachePath = join(cacheDirectory, reference.specCacheFile);
  writeFileSync(`${cachePath}.partial`, spec);
  renameSync(`${cachePath}.partial`, cachePath);
  console.log(`Stored the reference spec (SHA-256 ${sha256}) at ${cachePath}.`);
}

await fetchSpec();
