#!/usr/bin/env node
// Seeds the offline Deno the monitor's script sandbox runs on (F48, task 911; M8 task 717 reuses it).
//
// THIS SCRIPT USES THE NETWORK. It is the only place Deno is fetched, by pinned version and hash:
//
//   1. downloads the release zip named in `denoPins` (`@stainlex/monitor`) for this platform from GitHub and refuses
//      it unless its SHA-256 is the pinned one (stack decisions v6, S17), then places the binary in
//      `.cache/deno/`;
//   2. writes the pinned `deno.lock` (the full 11-package closure with every tarball integrity, R-18) into a
//      scratch directory and runs `deno cache --frozen` once for a module importing the four `npm:` script
//      libraries (S18) into the repo-local `DENO_DIR` that `STAINLEX_DENO_DIR` names (default
//      `.cache/deno-dir/`), with `DENO_NO_UPDATE_CHECK=1`. Frozen, Deno refuses any package or integrity the
//      lock does not already hold (spike 1110, F48 note of 2026-12-13).
//
// Every run after that is offline: `deno run --no-prompt --cached-only --no-config --no-lock <script>` with
// `DENO_DIR` set loads the libraries from the cache (observed on Windows, F48 note of 2026-12-11, spike 904).
// The key covers the version, this platform's zip hash, the libraries and the lock, so a cache restored on
// another platform, or after a lock change, misses.
//
// Usage: node tools/seed-deno.mjs      (or `pnpm seed:deno`)

import { createHash } from 'node:crypto';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { crc32, inflateRawSync } from 'node:zlib';

import { EnvService } from '@stainlex/core';
import { denoPins } from '@stainlex/monitor';

import {
  computeCacheKey,
  KEY_MARKER,
  markSeeded,
  requireSeeded,
  runStep,
} from './lib/seed-cache.mjs';

/** The pnpm script that seeds this cache, named in the failure on a miss. */
export const seedCommand = 'pnpm seed:deno';

/** The binary's directory, relative to the repository root. */
const binaryCache = '.cache/deno';

/** The most an executable may declare, which bounds the inflate. */
const maxExecutableBytes = 512 * 1024 * 1024;

const centralDirectoryEntry = 0x02014b50;
const localFileHeader = 0x04034b50;

/**
 * The machine this process runs on.
 *
 * @returns {import('./interfaces/seed-plan.interface.ts').ISeedHost} its platform and architecture.
 */
function currentHost() {
  return { platform: process.platform, arch: process.arch };
}

/**
 * Finds the pinned zip for a machine.
 *
 * @param {import('@stainlex/monitor').IDenoPins} pins - the pins.
 * @param {import('./interfaces/seed-plan.interface.ts').ISeedHost} host - the machine.
 * @returns {import('@stainlex/monitor').IDenoPlatform} its zip.
 * @throws {Error} when the pins carry no zip for the platform.
 */
function requirePlatform(pins, host) {
  const found = pins.platforms.find(
    (entry) => entry.platform === host.platform && entry.arch === host.arch,
  );
  if (found === undefined) {
    throw new Error(`Deno ${pins.version} is not pinned for ${host.platform}-${host.arch}.`);
  }
  return found;
}

/**
 * Hashes what decides the seeded content into the cache key.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @param {import('./interfaces/seed-plan.interface.ts').ISeedHost} [host] - the machine; defaults to
 *   this one.
 * @param {import('@stainlex/monitor').IDenoPins} [pins] - the pins; defaults to `denoPins`.
 * @returns {string} the 64-character hex key.
 */
export function computeDenoCacheKey(host = currentHost(), pins = denoPins) {
  const { sha256 } = requirePlatform(pins, host);
  return computeCacheKey(
    pins.libraries.map((library) => `${library.specifier} ${library.integrity}`),
    [`deno ${pins.version}`, `${host.platform}-${host.arch}`, sha256, JSON.stringify(pins.lock)],
  );
}

/**
 * Refuses a cache whose libraries are not the pinned tarballs. The `deno.lock` that `deno cache --frozen` ran
 * against records the SHA-512 of each tarball, and the pinned integrity must equal it.
 *
 * @param {string} lockText - the `deno.lock` the online cache ran against.
 * @param {readonly import('@stainlex/monitor').IDenoLibrary[]} libraries - the pins.
 * @throws {Error} naming the library when its integrity is missing or differs.
 */
export function verifyLibraryIntegrity(lockText, libraries) {
  const { npm } = JSON.parse(lockText);
  for (const library of libraries) {
    const cached = npm[library.specifier.slice('npm:'.length)]?.integrity;
    if (cached !== library.integrity) {
      throw new Error(
        `${library.specifier} was cached with integrity ${String(cached)}, not the pinned ${library.integrity}.`,
      );
    }
  }
}

/**
 * Plans the seed without running it.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @param {import('./interfaces/seed-plan.interface.ts').ISeedHost} [host] - the machine; defaults to
 *   this one.
 * @param {string} [denoDirectory] - the `DENO_DIR`; defaults to what `STAINLEX_DENO_DIR` names.
 * @param {import('@stainlex/monitor').IDenoPins} [pins] - the pins; defaults to `denoPins`.
 * @returns {import('./interfaces/seed-plan.interface.ts').IDenoSeedPlan} the plan.
 * @throws {Error} when the pins carry no zip for the platform.
 */
export function planDenoSeed(
  repositoryRoot,
  host = currentHost(),
  denoDirectory = new EnvService().resolveDenoDirectory(),
  pins = denoPins,
) {
  const platform = requirePlatform(pins, host);
  const binaryDirectory = join(repositoryRoot, binaryCache);
  return {
    version: pins.version,
    archiveUrl: `${pins.releaseUrl}/${platform.asset}`,
    archiveSha256: platform.sha256,
    binaryDirectory,
    executablePath: join(binaryDirectory, host.platform === 'win32' ? 'deno.exe' : 'deno'),
    denoDirectory: resolve(repositoryRoot, denoDirectory),
    cacheKey: computeDenoCacheKey(host, pins),
    moduleSource: `${pins.libraries.map((library) => `import '${library.specifier}';`).join('\n')}\n`,
  };
}

/**
 * Refuses a zip that is not the pinned release.
 *
 * @param {Buffer} archive - the downloaded zip.
 * @param {string} expectedSha256 - the pinned hash.
 * @throws {Error} naming both hashes when they differ.
 */
export function verifyDenoArchive(archive, expectedSha256) {
  const actual = createHash('sha256').update(archive).digest('hex');
  if (actual !== expectedSha256) {
    throw new Error(
      `The downloaded Deno archive has SHA-256 ${actual}, not the pinned ${expectedSha256}. It was not installed.`,
    );
  }
}

/**
 * Reads and checks the central directory of a release zip, which must hold exactly one entry.
 *
 * @param {Buffer} archive - the zip.
 * @returns {import('./interfaces/seed-plan.interface.ts').IDenoZipEntry} the entry.
 * @throws {Error} when the zip has no end record, not exactly one entry, an entry not named `deno` or
 *   `deno.exe`, an encrypted entry, or a Zip64 size or offset.
 */
function readSingleEntry(archive) {
  const endOffset = archive.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (endOffset < 0 || archive.length < endOffset + 22) {
    throw new Error('The Deno archive is not a zip file.');
  }
  const entryOffset = archive.readUInt32LE(endOffset + 16);
  if (archive.readUInt16LE(endOffset + 10) !== 1 || entryOffset + 46 > archive.length) {
    throw new Error('The Deno archive must hold exactly one entry.');
  }
  if (archive.readUInt32LE(entryOffset) !== centralDirectoryEntry) {
    throw new Error('The Deno archive has no central directory.');
  }
  const nameLength = archive.readUInt16LE(entryOffset + 28);
  const name = archive.toString('latin1', entryOffset + 46, entryOffset + 46 + nameLength);
  const entry = {
    name,
    encrypted: (archive.readUInt16LE(entryOffset + 8) & 1) === 1,
    method: archive.readUInt16LE(entryOffset + 10),
    crc: archive.readUInt32LE(entryOffset + 16),
    compressedSize: archive.readUInt32LE(entryOffset + 20),
    size: archive.readUInt32LE(entryOffset + 24),
    localOffset: archive.readUInt32LE(entryOffset + 42),
  };
  if (!['deno', 'deno.exe'].includes(name)) {
    throw new Error(`The Deno archive's entry is named ${name}, not deno or deno.exe.`);
  }
  if (
    entry.encrypted ||
    [entry.compressedSize, entry.size, entry.localOffset].includes(0xffffffff)
  ) {
    throw new Error('The Deno archive entry is encrypted or Zip64, which the seed cannot read.');
  }
  return entry;
}

/**
 * Cuts an entry's compressed bytes out of the archive.
 *
 * @param {Buffer} archive - the zip.
 * @param {import('./interfaces/seed-plan.interface.ts').IDenoZipEntry} entry - the entry.
 * @returns {Buffer} its compressed bytes.
 * @throws {Error} when the local header is damaged or the data runs past the end of the archive.
 */
function sliceEntryData(archive, entry) {
  const { localOffset } = entry;
  if (localOffset + 30 > archive.length || archive.readUInt32LE(localOffset) !== localFileHeader) {
    throw new Error('The Deno archive has a damaged entry.');
  }
  const dataOffset =
    localOffset +
    30 +
    archive.readUInt16LE(localOffset + 26) +
    archive.readUInt16LE(localOffset + 28);
  if (dataOffset + entry.compressedSize > archive.length) {
    throw new Error('The Deno archive entry is larger than the archive.');
  }
  return archive.subarray(dataOffset, dataOffset + entry.compressedSize);
}

/**
 * Reads the one `deno` or `deno.exe` entry out of a release zip, which holds nothing else. Nothing is
 * written: the entry's declared size bounds the inflate, and the bytes must match the declared size and
 * CRC-32.
 *
 * @param {Buffer} archive - the zip.
 * @returns {Buffer} the executable's bytes.
 * @throws {Error} when the zip is malformed (see `readSingleEntry`), uses a method other than stored or
 *   deflate, declares more than 512 MB, or its content differs from its declared size or CRC-32.
 */
export function extractDenoExecutable(archive) {
  const entry = readSingleEntry(archive);
  const data = sliceEntryData(archive, entry);
  if (![0, 8].includes(entry.method)) {
    throw new Error(
      `The Deno archive uses zip method ${String(entry.method)}, which the seed cannot read.`,
    );
  }
  if (entry.size > maxExecutableBytes) {
    throw new Error(`The Deno archive entry declares ${String(entry.size)} bytes, over 512 MB.`);
  }
  const content =
    entry.method === 0 ? data : inflateRawSync(data, { maxOutputLength: Math.max(entry.size, 1) });
  if (content.length !== entry.size || crc32(content) !== entry.crc) {
    throw new Error('The Deno archive entry does not match its declared size and CRC-32.');
  }
  return content;
}

/**
 * Fails, naming `pnpm seed:deno`, unless the binary and the libraries were seeded for the pins.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @param {import('./interfaces/seed-plan.interface.ts').ISeedHost} [host] - the machine; defaults to
 *   this one.
 * @param {import('@stainlex/monitor').IDenoPins} [pins] - the pins; defaults to `denoPins`.
 * @throws {Error} when either directory is missing or was seeded for other pins.
 */
export function requireDenoSeed(repositoryRoot, host = currentHost(), pins = denoPins) {
  const { binaryDirectory, denoDirectory, cacheKey } = planDenoSeed(
    repositoryRoot,
    host,
    undefined,
    pins,
  );
  requireSeeded(binaryDirectory, cacheKey, seedCommand);
  requireSeeded(denoDirectory, cacheKey, seedCommand);
}

/**
 * Downloads a URL with Node's `fetch`.
 *
 * @param {string} url - what to fetch.
 * @returns {Promise<Buffer>} the body.
 * @throws {Error} on a non-success status.
 */
async function fetchArchive(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`GET ${url} answered ${String(response.status)}.`);
  }
  return Buffer.from(await response.arrayBuffer());
}

/**
 * Clears the `DENO_DIR` marker so a failed re-seed never leaves a trusted marker beside a bad cache, downloads and
 * verifies Deno, caches the libraries into `DENO_DIR` online against the pinned lock with `deno cache --frozen`, and
 * records the key in both.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @param {(url: string) => Promise<Buffer>} [download] - fetches the zip; defaults to `fetch`.
 * @param {import('./interfaces/seed-plan.interface.ts').ISeedHost} [host] - the machine; defaults to
 *   this one.
 * @param {(step: import('./interfaces/seed-plan.interface.ts').ISeedCommand) => void} [runCache] - runs
 *   the `deno cache` step; defaults to `runStep`.
 * @param {import('@stainlex/monitor').IDenoPins} [pins] - the pins; defaults to `denoPins`.
 * @returns {Promise<string>} the cache key.
 * @throws {Error} when the zip's hash differs (nothing is installed) or `deno cache` fails.
 */
export async function seedDeno(
  repositoryRoot,
  download = fetchArchive,
  host = currentHost(),
  runCache = runStep,
  pins = denoPins,
) {
  const plan = planDenoSeed(repositoryRoot, host, undefined, pins);
  rmSync(join(plan.denoDirectory, KEY_MARKER), { force: true });
  const archive = await download(plan.archiveUrl);
  verifyDenoArchive(archive, plan.archiveSha256);
  rmSync(plan.binaryDirectory, { recursive: true, force: true });
  mkdirSync(plan.binaryDirectory, { recursive: true });
  writeFileSync(plan.executablePath, extractDenoExecutable(archive));
  chmodSync(plan.executablePath, 0o755);
  mkdirSync(plan.denoDirectory, { recursive: true });
  const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-seed-deno-'));
  try {
    writeFileSync(join(scratchDirectory, 'libraries.ts'), plan.moduleSource);
    writeFileSync(join(scratchDirectory, 'deno.lock'), JSON.stringify(pins.lock));
    runCache({
      command: plan.executablePath,
      args: ['cache', '--no-config', '--lock=deno.lock', '--frozen', 'libraries.ts'],
      cwd: scratchDirectory,
      env: { DENO_DIR: plan.denoDirectory, DENO_NO_UPDATE_CHECK: '1' },
    });
    verifyLibraryIntegrity(
      readFileSync(join(scratchDirectory, 'deno.lock'), 'utf8'),
      pins.libraries,
    );
  } finally {
    rmSync(scratchDirectory, { recursive: true, force: true });
  }
  markSeeded(plan.binaryDirectory, plan.cacheKey);
  markSeeded(plan.denoDirectory, plan.cacheKey);
  return plan.cacheKey;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const repositoryRoot = fileURLToPath(new URL('..', import.meta.url));
  const cacheKey = await seedDeno(repositoryRoot);
  const { executablePath, denoDirectory } = planDenoSeed(repositoryRoot);
  console.log(`deno seeded: ${executablePath}, DENO_DIR ${denoDirectory} (key ${cacheKey})`);
}
