import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const relativeImport = /(?:from|import)\s+'(\.[^']*)\.js'/g;
const nodeImport = /from\s+'node:/;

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

describe('createMonitorRunner', () => {
  it('imports nothing from node:*, directly or through what it wires', () => {
    const entry = resolve(dirname(fileURLToPath(import.meta.url)), 'monitor-run.wiring.ts');
    const reachable = [...collectReachable(entry)];
    expect(reachable.length).toBeGreaterThan(20);
    expect(reachable.filter((file) => nodeImport.test(readFileSync(file, 'utf8')))).toEqual([]);
  });
});
