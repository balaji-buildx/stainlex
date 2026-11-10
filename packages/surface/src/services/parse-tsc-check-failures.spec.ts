import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { parseTscCheckFailures } from './parse-tsc-check-failures.js';

/** Real `tsc --noEmit --pretty false` output: a missing export, a renamed method, a renamed field. */
const capturedOutput = readFileSync(
  join(
    import.meta.dirname,
    '..',
    '..',
    '..',
    '..',
    'test',
    'fixtures',
    'baseline-check-output',
    'tsc.txt',
  ),
  'utf8',
);

describe('parseTscCheckFailures', () => {
  it('names the file and the symbol of each error in captured output', () => {
    expect(parseTscCheckFailures(capturedOutput)).toEqual([
      {
        testFile: 'tests/api-resources/messages.test.ts',
        symbol: 'Missing',
        message: `TS2305: Module '"../../src/index.js"' has no exported member 'Missing'.`,
      },
      {
        testFile: 'tests/api-resources/messages.test.ts',
        symbol: 'create',
        message: `TS2339: Property 'create' does not exist on type 'Messages'.`,
      },
      {
        testFile: 'tests/api-resources/messages.test.ts',
        symbol: 'body',
        message: `TS2353: Object literal may only specify known properties, and 'body' does not exist in type 'MessageParams'.`,
      },
      {
        testFile: 'tests/api-resources/messages.test.ts',
        symbol: null,
        message: `TS2322: Type 'string' is not assignable to type 'number'.`,
      },
    ]);
  });

  it('leaves out an error that names no file and a clean run', () => {
    const configError = `error TS18003: No inputs were found in config file 'tsconfig.json'.`;

    expect(parseTscCheckFailures(configError)).toEqual([]);
    expect(parseTscCheckFailures('')).toEqual([]);
  });

  it('reads Windows paths and line endings', () => {
    const output = `tests\\a.test.ts(1,1): error TS2304: Cannot find name 'Gone'.\r\n`;

    expect(parseTscCheckFailures(output)).toEqual([
      { testFile: 'tests/a.test.ts', symbol: 'Gone', message: `TS2304: Cannot find name 'Gone'.` },
    ]);
  });
});
