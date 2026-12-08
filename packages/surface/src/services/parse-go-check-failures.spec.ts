import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { parseGoCheckFailures } from './parse-go-check-failures.js';

const fixtures = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  '..',
  'test',
  'fixtures',
  'baseline-check-output',
);

/** Real `go vet ./...` output (Go 1.27, Windows), which prefixes its lines with `vet.exe:`. */
const vetOutput = readFileSync(join(fixtures, 'go-vet.txt'), 'utf8');

/** Real output of `go test -run` with a pattern that matches no test, which stops at the compile errors. */
const testOutput = readFileSync(join(fixtures, 'go-test.txt'), 'utf8');

describe('parseGoCheckFailures', () => {
  it('reads the vet line with its prefix, its Windows path and its selector symbol', () => {
    expect(parseGoCheckFailures(vetOutput)).toEqual([
      {
        testFile: 'client_test.go',
        symbol: 'Create',
        message: 'client.Messages.Create undefined (type *Messages has no field or method Create)',
      },
    ]);
  });

  it('reads each compile error of the test run and skips its headers', () => {
    expect(parseGoCheckFailures(testOutput)).toEqual([
      {
        testFile: 'client_test.go',
        symbol: 'Create',
        message: 'client.Messages.Create undefined (type *Messages has no field or method Create)',
      },
      {
        testFile: 'client_test.go',
        symbol: 'Body',
        message: 'unknown field Body in struct literal of type MessageParams',
      },
      { testFile: 'client_test.go', symbol: 'Missing', message: 'undefined: Missing' },
    ]);
  });

  it('reads a Unix-style line, a call with the wrong arity and an error with no symbol', () => {
    const output = [
      'vet: ./messages/m_test.go:4:9: not enough arguments in call to client.Messages.Make',
      './messages/m_test.go:5:2: cannot use 1 (untyped int constant) as string value in argument',
    ].join('\n');

    expect(parseGoCheckFailures(output)).toEqual([
      {
        testFile: 'messages/m_test.go',
        symbol: 'Make',
        message: 'not enough arguments in call to client.Messages.Make',
      },
      {
        testFile: 'messages/m_test.go',
        symbol: null,
        message: 'cannot use 1 (untyped int constant) as string value in argument',
      },
    ]);
  });

  it('reads no failure from a clean run', () => {
    expect(parseGoCheckFailures('ok  \texample.com/sdk\t0.002s [no tests to run]\n')).toEqual([]);
  });
});
