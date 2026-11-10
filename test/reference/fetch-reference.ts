// `pnpm reference:fetch [fixture]`: downloads the pinned files of one reference fixture (or of every
// fixture below `test/reference/`), refuses each unless its SHA-256 is the pinned one, and stores it in
// the git-ignored `test/reference/.cache/`. A fixture whose repository is not pinned yet is pinned once
// and its `reference.json` rewritten with the SHA-256s.
//
// Nothing fetched is committed, and nothing fetched is ever executed: it is read as data.
//
// Run by Node directly, with its built-in type stripping, so it uses only erasable TypeScript and
// imports nothing but Node built-ins and the fetcher.

import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { fetchReferenceFixture } from './reference-fetcher.ts';

/** `test/reference/`: one directory per fixture, each holding a `reference.json`. */
const referenceRoot = fileURLToPath(new URL('.', import.meta.url));

/** Where the fetched files are kept: git-ignored, so none is committed. */
const cacheRoot = join(referenceRoot, '.cache');

/**
 * Lists the fixtures to fetch.
 *
 * @param requested - the fixture named on the command line, if any.
 * @returns that fixture, or every directory below `test/reference/` that holds a `reference.json`.
 */
function listFixtureNames(requested: string | undefined): string[] {
  if (requested !== undefined) {
    return [requested];
  }
  return readdirSync(referenceRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== '.cache')
    .map((entry) => entry.name)
    .filter((name) => readdirSync(join(referenceRoot, name)).includes('reference.json'))
    .sort();
}

for (const name of listFixtureNames(process.argv[2])) {
  try {
    const pinsWritten = await fetchReferenceFixture(
      join(referenceRoot, name, 'reference.json'),
      cacheRoot,
      fetch,
    );
    if (pinsWritten > 0) {
      console.log(`Wrote ${String(pinsWritten)} pins for ${name}.`);
    }
    console.log(`Fetched ${name}.`);
  } catch (error) {
    process.exitCode = 1;
    console.error(
      `Did not fetch ${name}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
