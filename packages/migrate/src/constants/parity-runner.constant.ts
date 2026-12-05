import { goBaselineCheckCommands, pythonBaselineCheckCommands } from '@stainlex/surface';

import { ParityTestRunner } from '../enums/parity-test-runner.enum.js';
import type { IParitySuite } from '../interfaces/i-parity-suite.js';
import {
  goWireCommands,
  pythonWireCommands,
  typescriptWireCommands,
} from './wire-recording.constant.js';

/** The code raised for each difference a parity check finds (F4, output parity §7). */
export const publicSurfaceChangedCode = 'Parity/PublicSurfaceChanged';

/** The code raised when a parity baseline cannot be found (F4, output parity §7). */
export const baselineMissingCode = 'Parity/BaselineMissing';

/**
 * The baseline files a TypeScript suite reads beside its `.ts` test files (controller rulings, TS
 * suite route fix round 1): the baseline's jest config, which both trees run on (output parity §7,
 * task 633's note: "that baseline's jest config"; `jest.config.ts` in every pinned TypeScript
 * baseline), and every other file under `tests/`, such as anthropic-sdk-typescript 0.85.0's
 * `tests/lib/fixtures/*.txt` and `tests/lib/tools/nockFixtures/ToolRunner.json`, which cannot change
 * what compiles.
 */
const typescriptBaselineSuiteFiles: readonly RegExp[] = [
  /^jest\.config\.[cm]?[jt]s$/,
  /^tests\/.+(?<!\.ts)$/,
];

/**
 * The targets whose baseline tests checks 1 and 3 can run: M6's compile commands and task 630's
 * suite commands. TypeScript's tests are compiled by the new SDK's writer check (its check-only
 * configs need the SDK model a baseline has none of), and its jest suite runs on the baseline's own
 * test toolchain, installed per tree by the caller (`IParityCheckRequest.testToolchain`).
 */
export const paritySuites: readonly IParitySuite[] = [
  {
    target: 'python',
    testRunner: ParityTestRunner.pytest,
    checkCommands: pythonBaselineCheckCommands,
    wireCommands: pythonWireCommands,
    baselineSuiteFiles: [],
    environment: {},
  },
  {
    target: 'go',
    testRunner: ParityTestRunner.goTest,
    checkCommands: goBaselineCheckCommands,
    wireCommands: goWireCommands,
    baselineSuiteFiles: [],
    environment: {},
  },
  {
    target: 'typescript',
    testRunner: ParityTestRunner.jest,
    checkCommands: null,
    wireCommands: typescriptWireCommands,
    baselineSuiteFiles: typescriptBaselineSuiteFiles,
    environment: {},
  },
];

/** How much of a suite command's output a difference or an exception quotes, from the end. */
export const suiteOutputTailChars = 2_000;

/**
 * pytest's exit codes for a run that never got to its tests, with their meaning: pytest 9.0.2's
 * `ExitCode` (`_pytest/config/__init__.py`): `INTERRUPTED`, `INTERNAL_ERROR`, `USAGE_ERROR` and
 * `NO_TESTS_COLLECTED`. Task 630's report names a usage error the pinned `-n 0` meets when
 * pytest-xdist is not installed. `1` (`TESTS_FAILED`) means the tests ran.
 */
export const pytestStartUpExitCodes: Readonly<Record<number, string>> = {
  2: 'interrupted',
  3: 'internal error',
  4: 'usage error',
  5: 'no tests collected',
};

/**
 * What `go test` prints after a package it could not build or set up, observed on Go 1.27.3 with
 * a scripted module: `FAIL\t<package> [build failed]` for a test file that does not compile and
 * `FAIL\t<package> [setup failed]` for a missing module, each with exit code `1`, the same code as
 * a failing test.
 */
export const goStartUpFailureMarkers: readonly string[] = ['[build failed]', '[setup failed]'];

/**
 * A failing test in pytest's short test summary, which pytest 9.0.2 prints by default (`-r fE`):
 * `FAILED <node id>` or `ERROR <node id>`, optionally followed by ` - <message>`.
 */
export const pytestFailurePattern = /^(?:FAILED|ERROR) (\S+)/gm;

/**
 * A failing top-level test in `go test` output: `--- FAIL: TestName (0.00s)`, observed on Go 1.27.3.
 * A failing subtest is indented below its parent, which fails too, so it is not matched.
 */
export const goFailurePattern = /^--- FAIL: (\S+)/gm;

/**
 * A test's result in `go test -v` output, at any depth: `--- PASS: Name (0.00s)`, `--- FAIL: …` or
 * `--- SKIP: …`, a subtest indented below its parent, observed on Go 1.27.3 (task 635). A parent
 * whose subtests all skip prints `--- PASS`, so only leaves are skip evidence.
 */
export const goTestResultPattern = /^\s*--- (PASS|FAIL|SKIP): (\S+)/gm;

/** The result `go test -v` prints for a skipped test. */
export const goSkipResult = 'SKIP';

/**
 * pytest's final summary line, observed on pytest 9.0.2 (task 635): `===== 2 skipped in 0.01s =====`
 * or `===== 1 passed, 2 skipped in 0.01s =====`. The first group is the counts, before the timing.
 */
export const pytestSummaryPattern = /^=+ (.+?) in \d[^\n]*=+$/gm;

/** One count in pytest's summary line: `2 skipped`, `1 passed`. */
export const pytestCountPattern = /(\d+) (\w+)/g;

/** The pytest summary word for skipped tests. */
export const pytestSkippedWord = 'skipped';

/**
 * The pytest summary words for a test that ran (pytest 9.0.2's terminal summary keys); a
 * `deselected` or `warnings` count is not a test that ran.
 */
export const pytestRanWords: readonly string[] = [
  'passed',
  'failed',
  'error',
  'errors',
  'xfailed',
  'xpassed',
];

/** The variable that puts a Python SDK tree's import root ahead of every installed package. */
export const pythonPathVariable = 'PYTHONPATH';

/**
 * A src layout's import root, which the pinned Python baselines use: anthropic-sdk-python 0.90.0
 * (`packages = ["src/anthropic"]` in `pyproject.toml`), isaacus-python 12b6674c (`src/isaacus`) and
 * onebusaway-python 1.31.0 (`src/onebusaway`). A tree without it is read as a flat layout.
 */
export const pythonSourceDirectory = 'src';

/** Top-level directories of a flat layout that are never the SDK's package: its tests. */
export const pythonNonSdkPackages: readonly string[] = ['tests'];

/**
 * The import guard run before each Python suite run: imports each named package under the run's own
 * variables and prints `<package>=<file>` per package, so a line a package prints on import never
 * shifts the mapping, and a package imported from outside the
 * tree (an installed copy) is caught before it can make two trees look alike.
 */
export const pythonImportGuardScript =
  "import importlib, sys; [print(name + '=' + importlib.import_module(name).__file__) for name in sys.argv[1:]]";
