// `pnpm reference:pack <outputDirectory>`: writes every pinned source (each reference fixture's `tests` source and
// the two `pnpm parity:fetch` sources) as one deterministic `<cacheDirectory>.tar.gz`, for upload to the
// `fixture-reference-sources` release the fetcher reads first (`pinnedSourceArchiveBaseUrl`).
//
// Each tarball holds exactly the source's pinned files, read from the caches `pnpm reference:fetch` and
// `pnpm parity:fetch` fill. A source with any pinned file missing or whose SHA-256 is not its pin is refused and
// not written; the others are still packed, and the run exits 1.
//
// Run by Node directly, with its built-in type stripping, so it uses only erasable TypeScript and imports nothing
// but Node built-ins, the reference files, the fetcher and the archive writer.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import anthropicReference from '../parity/anthropic-0.85.0/reference.json' with { type: 'json' };
import cloudflareReference from '../parity/cloudflare-typescript/reference.json' with { type: 'json' };
import type { IPinnedSource } from '../parity/interfaces/i-pinned-source.js';
import { packPinnedSource } from './reference-archive.ts';
import { isReferenceFixture, listReferenceFixtureNames } from './reference-fetcher.ts';

/** `test/reference/`: one directory per fixture, each holding a `reference.json`. */
const referenceRoot = fileURLToPath(new URL('.', import.meta.url));

/** The cache `pnpm reference:fetch` fills. */
const referenceCacheRoot = join(referenceRoot, '.cache');

/** The cache `pnpm parity:fetch` fills. */
const parityCacheRoot = fileURLToPath(new URL('../parity/.cache', import.meta.url));

/**
 * Packs one source into the output directory, or says why it was refused.
 *
 * @param source - the pinned source.
 * @param cacheRoot - the cache its files are read from.
 * @param outputDirectory - where `<cacheDirectory>.tar.gz` is written.
 */
function packSource(source: IPinnedSource, cacheRoot: string, outputDirectory: string): void {
  if (source.files.length === 0) {
    console.log(`Skipped ${source.cacheDirectory}: not pinned yet.`);
    return;
  }
  try {
    const archive = packPinnedSource(source, cacheRoot);
    writeFileSync(join(outputDirectory, `${source.cacheDirectory}.tar.gz`), archive);
    console.log(
      `Packed ${source.cacheDirectory}: ${String(source.files.length)} files, ${String(archive.byteLength)} bytes.`,
    );
  } catch (error) {
    process.exitCode = 1;
    console.error(
      `Did not pack ${source.cacheDirectory}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

const outputArgument = process.argv[2];
if (outputArgument === undefined) {
  process.exitCode = 1;
  console.error('Usage: pnpm reference:pack <outputDirectory>');
} else {
  const outputDirectory = resolve(outputArgument);
  mkdirSync(outputDirectory, { recursive: true });
  for (const name of listReferenceFixtureNames(referenceRoot)) {
    const fixture: unknown = JSON.parse(
      readFileSync(join(referenceRoot, name, 'reference.json'), 'utf8'),
    );
    if (isReferenceFixture(fixture)) {
      packSource(fixture.tests, referenceCacheRoot, outputDirectory);
    } else {
      process.exitCode = 1;
      console.error(`Did not pack ${name}: its reference.json is not a reference fixture.`);
    }
  }
  const anthropicTests: IPinnedSource = anthropicReference.tests;
  const cloudflareSource: IPinnedSource = cloudflareReference;
  packSource(anthropicTests, parityCacheRoot, outputDirectory);
  packSource(cloudflareSource, parityCacheRoot, outputDirectory);
}
