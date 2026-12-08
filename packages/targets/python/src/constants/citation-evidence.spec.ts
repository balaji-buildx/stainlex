import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { pythonRuntimeProvenance } from './python-runtime-provenance.constant.js';

/** The Python target's `src/` folder, the home of every citation comment and the provenance manifest. */
const sourceDirectory = fileURLToPath(new URL('../', import.meta.url));

/**
 * The 7-character prefix of openai-python 2.54.0's commit. That release carries a Castiron banner, so it is a
 * lead and never evidence (ON-66); built from two halves so this spec does not trip its own scan.
 */
const castironCommit = ['03b3', 'ec4'].join('');

/**
 * Lists the non-spec TypeScript sources below a folder, in a stable order.
 *
 * @param directory - the folder to walk.
 * @returns the absolute path of each `.ts` file that is not a spec.
 */
function listSourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true })
    .sort((left, right) => left.name.localeCompare(right.name))
    .flatMap((entry) => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        return listSourceFiles(path);
      }
      return entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts') ? [path] : [];
    });
}

describe('the openai-python citations (M5a task 439, ON-66)', () => {
  it('cites no source file at the Castiron commit', () => {
    const citingFiles = listSourceFiles(sourceDirectory).filter((path) =>
      readFileSync(path, 'utf8').includes(castironCommit),
    );

    expect(citingFiles).toEqual([]);
  });

  it('cites no runtime file at the Castiron commit in the provenance manifest', () => {
    const citations = JSON.stringify(pythonRuntimeProvenance);

    expect(citations).not.toContain(castironCommit);
  });
});
