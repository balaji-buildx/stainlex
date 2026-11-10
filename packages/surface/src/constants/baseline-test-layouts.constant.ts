import { type IToolCommand, ToolchainKind } from '@stainlex/writer-kit';

import type { IBaselineTestLayout } from '../interfaces/i-baseline-test-layout.js';

/** TypeScript: every `.ts` file under `tests`, checked with `tsc --noEmit` (M6 design §3.1.4). */
export const typescriptBaselineTests: IBaselineTestLayout = {
  directories: ['tests'],
  filePattern: /\.ts$/,
};

/**
 * Python: the resource tests and the client tests, checked with pyright's JSON output (M6 design
 * §3.1.4). The two paths are the design's wording; the file names are UNCONFIRMED against a
 * Stainless-generated Python repository.
 */
export const pythonBaselineTests: IBaselineTestLayout = {
  directories: ['tests/api_resources', 'tests/test_client.py'],
  filePattern: /\.py$/,
};

/** Go: every `*_test.go` file in the repository, beside the code it tests (M6 design §3.1.4). */
export const goBaselineTests: IBaselineTestLayout = {
  directories: ['.'],
  filePattern: /_test\.go$/,
};

/**
 * Python's check: pyright over the project, printing JSON that `parsePyrightCheckFailures` reads.
 * `command` is not read for a non-node toolchain; the arguments run on the `python` toolchain.
 */
export const pythonBaselineCheckCommands: readonly IToolCommand[] = [
  { command: 'pyright', toolchain: ToolchainKind.python, args: ['-m', 'pyright', '--outputjson'] },
];

/**
 * Go's check: `go vet`, then a test run that matches no test, so every `_test.go` file is compiled
 * and nothing runs. Both print what `parseGoCheckFailures` reads.
 */
export const goBaselineCheckCommands: readonly IToolCommand[] = [
  { command: 'go', toolchain: ToolchainKind.go, args: ['vet', './...'] },
  { command: 'go', toolchain: ToolchainKind.go, args: ['test', '-run', '^$', './...'] },
];
