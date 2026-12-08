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
const rowPattern = /^\| `([^`]+)` \| (honoured \(local\)|renamed → `([^`]+)`) \|(.*)$/;
const raisedCodePattern = /[Rr]aises (?:Stainless's )?`([A-Za-z]+\/[A-Za-z]+)`/;

/** One key-map row that is local or renamed, with the code its note says it raises. */
type KeyMapRow = readonly [key: string, status: string, replacement: string, code: string];

/** Reads every key-map row that is "honoured (local)" or renamed. */
function readKeyMapRows(): readonly KeyMapRow[] {
  return keyMapPages
    .flatMap((page) => readFileSync(page, 'utf8').split('\n'))
    .flatMap((line): KeyMapRow[] => {
      const match = rowPattern.exec(line);
      if (match?.[1] === undefined || match[2] === undefined) {
        return [];
      }
      const code = raisedCodePattern.exec(match[4] ?? '')?.[1] ?? '';
      return [
        [match[1], match[2].startsWith('renamed') ? 'renamed' : match[2], match[3] ?? '', code],
      ];
    });
}

describe('the key map statuses the migrate package carries', () => {
  const rows = readKeyMapRows();

  it('lists exactly the keys the key map marks honoured (local), with the codes its rows name', () => {
    const localRows = rows
      .filter(([, status]) => status === 'honoured (local)')
      .map(([keyPath, , , diagnosticCode]) => ({ keyPath, diagnosticCode }));

    expect(localRows).toEqual(honouredLocalKeys);
  });

  it('covers every rename the key map records, except targets.node and its twins', () => {
    const uncoveredRenames = rows
      .filter(([key, status]) => status === 'renamed' && !key.startsWith('targets.node'))
      .map(([key]) => key)
      .filter(
        (key) =>
          !migrationRenames.some(({ keyPath }) => key === keyPath || key.startsWith(keyPath)),
      );

    expect(uncoveredRenames).toEqual([]);
  });

  it('carries only renames the key map records, with the code and replacement of the row', () => {
    for (const { keyPath, replacement, diagnosticCode } of migrationRenames) {
      const row = rows.find(([key, status]) => key === keyPath && status === 'renamed');

      expect(row, keyPath).toBeDefined();
      expect(row?.[2], keyPath).toBe(replacement);
      expect(row?.[3], keyPath).toBe(diagnosticCode);
    }
  });
});
