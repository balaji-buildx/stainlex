import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const sourceDirectory = dirname(fileURLToPath(import.meta.url));
const relativeImport = /(?:from|import)\s+'(\.[^']*)\.js'/g;
const nodeImport = /(?:from|import)\s+'node:/;
const blockComment = /\/\*[\s\S]*?\*\//g;
const lineComment = /\/\/.*$/gm;
const nodeGlobal = /\b(?:Buffer|process)\./;

/** Every source file reachable from `entry` through relative imports, entry included. */
function collectReachable(entry: string, seen = new Set<string>()): Set<string> {
  if (seen.has(entry)) {
    return seen;
  }
  seen.add(entry);
  const text = readFileSync(entry, 'utf8');
  for (const [, specifier] of text.matchAll(relativeImport)) {
    collectReachable(resolve(dirname(entry), `${specifier ?? ''}.ts`), seen);
  }
  return seen;
}

/**
 * Scope: the relative-import closure inside `@stainlex/monitor` only, from the two run entries. It flags `node:*`
 * imports (both `from` and bare `import` forms) and `Buffer.` / `process.` uses. Imports of other packages' index
 * files are not followed: that scan belongs to the bundle's sideEffects and Workers check (task 1009).
 */
describe('the run entries', () => {
  it('import nothing from node:* and use no Buffer or process, through what they wire', () => {
    const reachable = [
      ...new Set([
        ...collectReachable(resolve(sourceDirectory, 'monitor-run.wiring.ts')),
        ...collectReachable(resolve(sourceDirectory, 'run-monitor-once.function.ts')),
      ]),
    ];
    expect(reachable.length).toBeGreaterThan(20);
    const texts = reachable.map((file) => ({
      file,
      text: readFileSync(file, 'utf8').replace(blockComment, '').replace(lineComment, ''),
    }));
    expect(
      texts
        .filter(({ text }) => nodeImport.test(text) || nodeGlobal.test(text))
        .map(({ file }) => file),
    ).toEqual([]);
  });
});
