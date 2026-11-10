// `pnpm reference:fetch [fixture]`: downloads the pinned files of one reference fixture (or of every
// fixture below `test/reference/`), refuses each unless its SHA-256 is the pinned one, and stores it in
// the git-ignored `test/reference/.cache/`. A fixture whose repository is not pinned yet is pinned once
// and its `reference.json` rewritten with the SHA-256s.
//
// Nothing fetched is committed, and nothing fetched is ever executed: it is read as data.
//
// Run by Node directly, with its built-in type stripping, so it uses only erasable TypeScript and
// imports nothing but Node built-ins, the fetcher and types.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { fetchFixture, isReferenceFixture, pinFixtureFiles } from './reference-fetcher.ts';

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

/**
 * Fetches one fixture, pinning its repository first when it has no pinned files.
 *
 * @param name - the fixture's directory name.
 */
async function fetchNamedFixture(name: string): Promise<void> {
  const referencePath = join(referenceRoot, name, 'reference.json');
  const fixture: unknown = JSON.parse(readFileSync(referencePath, 'utf8'));
  if (!isReferenceFixture(fixture)) {
    throw new Error(`${referencePath} is not a reference fixture.`);
  }
  if (fixture.tests.files.length === 0) {
    const files = await pinFixtureFiles(fixture, fetch);
    fixture.tests = { ...fixture.tests, files };
    writeFileSync(referencePath, `${JSON.stringify(fixture, null, 2)}\n`);
    console.log(`Wrote ${String(files.length)} pins for ${fixture.tests.repository}.`);
  }
  await fetchFixture(fixture, cacheRoot, fetch);
  console.log(`Fetched ${name}.`);
}

for (const name of listFixtureNames(process.argv[2])) {
  try {
    await fetchNamedFixture(name);
  } catch (error) {
    process.exitCode = 1;
    console.error(
      `Did not fetch ${name}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
