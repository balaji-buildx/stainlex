import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { honouredLocalKeys } from './honoured-local-keys.constant.js';
import { migrationRenames } from './migration-renames.constant.js';

const keyMapPages = [
  'key-mapping-config.md',
  'key-mapping-resources.md',
  'key-mapping-targets.md',
].map((page) => fileURLToPath(new URL(`../../../../wiki/04-migration/${page}`, import.meta.url)));
const rowPattern = /^\| `([^`]+)` \| (honoured \(local\)|renamed → `[^`]+`)/;

/** Reads the `[key, status cell]` of every key-map row that is local or renamed. */
function readKeyMapRows(): ReadonlyArray<readonly [string, string]> {
  return keyMapPages
    .flatMap((page) => readFileSync(page, 'utf8').split('\n'))
    .flatMap((line) => {
      const match = rowPattern.exec(line);
      return match?.[1] === undefined || match[2] === undefined ? [] : [[match[1], match[2]]];
    });
}

describe('the key map statuses the migrate package carries', () => {
  const rows = readKeyMapRows();

  it('lists exactly the keys the key map marks honoured (local)', () => {
    const localRows = rows
      .filter(([, status]) => status === 'honoured (local)')
      .map(([key]) => key);

    expect(localRows).toEqual(honouredLocalKeys);
  });

  it('covers every rename the key map records, except targets.node and its twins', () => {
    const renamedRoots = rows
      .filter(([key, status]) => status.startsWith('renamed') && !key.startsWith('targets.node'))
      .map(([key]) => key)
      .filter(
        (key) =>
          !migrationRenames.some(({ keyPath }) => key === keyPath || key.startsWith(keyPath)),
      );

    expect(renamedRoots).toEqual([]);
  });
});
