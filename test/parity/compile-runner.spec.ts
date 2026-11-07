import { describe, expect, it } from 'vitest';

import { compileCase } from './anthropic-0.85.0/cases.js';
import reference from './anthropic-0.85.0/reference.json' with { type: 'json' };
import {
  assertCompilePassed,
  selectCompileFiles,
  summariseCompileOutput,
} from './compile-runner.js';

/** Two `tsc --pretty false` errors in one test file, one in the shared mock and one with no file. */
const tscOutput = [
  "tests/api-resources/models.test.ts(25,67): error TS2353: Object literal may only specify known properties, and 'path' does not exist in type 'RequestOptions'.",
  "tests/api-resources/models.test.ts(57,11): error TS2353: Object literal may only specify known properties, and 'path' does not exist in type 'RequestOptions'.",
  "tests/lib/mock-fetch.ts(7,8): error TS2307: Cannot find module '@anthropic-ai/sdk/internal/builtin-types' or its corresponding type declarations.",
  "error TS2318: Cannot find global type 'Array'.",
].join('\n');

describe('CompileRunner: the compile case (TS-1)', () => {
  it('the compile case reads 12 test files, compiles 9 and excludes 3 by name', () => {
    const selection = selectCompileFiles(reference.tests.files, compileCase.excludedFiles);

    expect({
      read: selection.readFiles.length,
      compiled: selection.compiledFiles.length,
      excluded: selection.excludedFiles,
      support: selection.supportFiles,
    }).toEqual({
      read: 12,
      compiled: 9,
      excluded: [
        'tests/api-resources/BetaMessageStream.test.ts',
        'tests/api-resources/MessageStream.test.ts',
        'tests/api-resources/completions.test.ts',
      ],
      support: ['tests/lib/mock-fetch.ts'],
    });
  });

  it('an outcome with 0 errors passes', () => {
    const outcome = summariseCompileOutput('', ['tests/api-resources/models.test.ts'], []);

    expect(() => assertCompilePassed(outcome)).not.toThrow();
  });

  it('an outcome with errors reports them by TypeScript code and file', () => {
    const outcome = summariseCompileOutput(
      tscOutput,
      ['tests/api-resources/models.test.ts'],
      compileCase.excludedFiles,
    );

    expect(outcome).toMatchObject({
      errorCount: 4,
      errorsByCode: { TS2353: 2, TS2307: 1, TS2318: 1 },
      errorsByFile: {
        'tests/api-resources/models.test.ts': 2,
        'tests/lib/mock-fetch.ts': 1,
        '<global>': 1,
      },
    });
    expect(() => assertCompilePassed(outcome)).toThrow(
      /4 errors[\s\S]*TS2353: 2[\s\S]*tests\/lib\/mock-fetch\.ts: 1[\s\S]*Excluded: MessageStream\.test\.ts, BetaMessageStream\.test\.ts, completions\.test\.ts/,
    );
  });
});
