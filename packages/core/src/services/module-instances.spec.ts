import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const packagesDirectory = fileURLToPath(new URL('../../../', import.meta.url));
const specFileSuffixes = ['.spec.ts', '.spec-support.ts'];
const sharedServiceConstructions = [
  'new ModelNamingService(',
  'new TypeScriptNamingService(',
  'new SpecPointerService(',
  'new TransformTargetService(',
];

/**
 * Lists the non-spec source files of every package, so the check reads only production wiring.
 *
 * @param directory - the directory to walk.
 * @returns the paths of the `.ts` files under a `src` directory that are not specs or spec support.
 */
function listProductionSourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      // A dot directory (`.fixtures`, `.tmp`) holds generated SDKs that other specs write and delete
      // while this one runs, never package source, so walking it races them.
      const isSkipped =
        entry.name === 'node_modules' || entry.name === 'dist' || entry.name.startsWith('.');
      return isSkipped ? [] : listProductionSourceFiles(path);
    }
    const isSource = path.includes(`${sep}src${sep}`) && entry.name.endsWith('.ts');
    const isSpec = specFileSuffixes.some((suffix) => entry.name.endsWith(suffix));
    return isSource && !isSpec ? [path] : [];
  });
}

describe('shared service instances (M17)', () => {
  it('each shared service is built once', () => {
    const sources = listProductionSourceFiles(packagesDirectory).map((path) =>
      readFileSync(path, 'utf8'),
    );

    const constructionCounts = sharedServiceConstructions.map((construction) =>
      sources.reduce((count, source) => count + source.split(construction).length - 1, 0),
    );

    expect(constructionCounts).toEqual([1, 1, 1, 1]);
  });
});
