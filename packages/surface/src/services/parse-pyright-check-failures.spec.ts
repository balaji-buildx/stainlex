import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { BaselineCheckOutputUnreadableException } from '../exceptions/baseline-check-output-unreadable.exception.js';
import { parsePyrightCheckFailures } from './parse-pyright-check-failures.js';

/**
 * UNCONFIRMED: a `pyright --outputjson` report written from pyright's documented format, NOT captured from a run:
 * pyright is not installed on the machine that wrote this fixture and the build reads no network.
 * Recapture it with `python -m pyright --outputjson` when pyright is available.
 */
const reportOutput = readFileSync(
  join(
    import.meta.dirname,
    '..',
    '..',
    '..',
    '..',
    'test',
    'fixtures',
    'baseline-check-output',
    'pyright.json',
  ),
  'utf8',
);

describe('parsePyrightCheckFailures', () => {
  it('lists the errors with the symbol the message names, and leaves out warnings', () => {
    expect(parsePyrightCheckFailures(reportOutput)).toEqual([
      {
        testFile: '/scratch/sdk/tests/api_resources/test_messages.py',
        symbol: 'create',
        message: 'Cannot access attribute "create" for class "Messages"',
      },
      {
        testFile: '/scratch/sdk/tests/api_resources/test_messages.py',
        symbol: 'max_tokens',
        message: 'No parameter named "max_tokens"',
      },
      {
        testFile: '/scratch/sdk/tests/api_resources/test_messages.py',
        symbol: null,
        message:
          'Argument of type "str" cannot be assigned to parameter "limit" of type "int" in function "make"',
      },
      {
        testFile: '/scratch/sdk/tests/test_client.py',
        symbol: 'Missing',
        message: '"Missing" is not defined',
      },
    ]);
  });

  it('reads a report that a notice surrounds', () => {
    expect(
      parsePyrightCheckFailures(`No configuration file found.\n${reportOutput}\n`),
    ).toHaveLength(4);
  });

  it('reads a report with no diagnostics', () => {
    expect(parsePyrightCheckFailures('{"generalDiagnostics": []}')).toEqual([]);
  });

  it('refuses output that is not a pyright report', () => {
    expect(() => parsePyrightCheckFailures('Traceback (most recent call last):')).toThrow(
      BaselineCheckOutputUnreadableException,
    );
    expect(() => parsePyrightCheckFailures('{"summary": {}}')).toThrow(
      BaselineCheckOutputUnreadableException,
    );
    expect(() => parsePyrightCheckFailures('[1]')).toThrow(BaselineCheckOutputUnreadableException);
  });
});
