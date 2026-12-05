import { type IToolCommand, ToolchainKind } from '@stainlex/writer-kit';

/**
 * The variable a Stainless-generated SDK's tests read their mock server's origin from. Every pinned
 * baseline reads it: anthropic-sdk-python 0.90.0 (`tests/api_resources/test_completions.py:14`),
 * anthropic-sdk-go 1.31.0 (`betafile_test.go:22`), hypeman-go 0.21.0 (`build_test.go:21`),
 * hypeman-ts 22f83f9d (`tests/api-resources/health.test.ts:7`), anthropic-sdk-typescript 0.85.0
 * (`tests/api-resources/beta/files.test.ts:7`), isaacus-typescript 3c85fd30
 * (`tests/api-resources/classifications/universal.test.ts:7`) and grid-js-sdk f876a478
 * (`tests/api-resources/config.test.ts:8`).
 */
export const wireBaseUrlVariable = 'TEST_API_BASE_URL';

/**
 * Python's wire run: the baseline's pytest suite, as its `scripts/test` runs it, with xdist kept in
 * one process (`-n 0`, which overrides the pinned `addopts = "--tb=short -n auto"`) so requests
 * arrive in one order every run, and no cache written into the tree. `command` is not read for a
 * non-node toolchain; the arguments run on the `python` toolchain.
 */
export const pythonWireCommands: readonly IToolCommand[] = [
  {
    command: 'pytest',
    toolchain: ToolchainKind.python,
    args: ['-m', 'pytest', '-n', '0', '-p', 'no:cacheprovider'],
  },
];

/**
 * Go's wire run: `go test ./...`, as the baseline's `scripts/test` runs it, never served from the
 * test cache (`-count=1`, or the second run sends nothing) and one package and one test at a time
 * (`-p 1 -parallel 1`), so requests arrive in one order every run. Verbose (`-v`), so each test's
 * `--- SKIP:` line is printed: the evidence that a silent suite skipped every test (task 635).
 */
export const goWireCommands: readonly IToolCommand[] = [
  {
    command: 'go',
    toolchain: ToolchainKind.go,
    args: ['test', '-count=1', '-v', '-p', '1', '-parallel', '1', './...'],
  },
];

/**
 * Where TypeScript's wire run writes jest's JSON report, relative to the tree it runs in: a file, not
 * standard output, so a test that prints cannot corrupt it. jest does not create its directory, so it
 * sits at the tree's root (observed on jest 29.7.0).
 */
export const jestReportFile = '.stainlex-jest-report.json';

/**
 * TypeScript's wire run: the baseline's jest suite on the tree's installed jest, as its
 * `scripts/test` runs it (`./node_modules/.bin/jest "$@"`, hypeman-ts 22f83f9d `scripts/test:10`):
 * one test file at a time (`--runInBand`), so requests arrive in one order every run; no snapshot
 * written (`--ci`); the JSON report in {@link jestReportFile}; and a cache inside the tree's own
 * scratch `node_modules`, so no earlier run's timings reorder the files. `nodePackage` resolves to
 * the Node the bin runs on.
 */
export const typescriptWireCommands: readonly IToolCommand[] = [
  {
    command: 'jest',
    toolchain: ToolchainKind.nodePackage,
    args: [
      'node_modules/jest/bin/jest.js',
      '--ci',
      '--runInBand',
      '--json',
      `--outputFile=${jestReportFile}`,
      '--cacheDirectory=node_modules/.cache/stainlex-jest',
    ],
  },
];

/**
 * The headers output parity §5 compares by presence only: the package version and the runtime
 * version, which both baselines send (anthropic-sdk-python 0.90.0 `_base_client.py:2202-2206`,
 * anthropic-sdk-go 1.31.0 `internal/requestconfig/requestconfig.go:72-76`).
 */
export const presenceOnlyWireHeaders: readonly string[] = [
  'x-stainless-package-version',
  'x-stainless-runtime-version',
];

/** What stands in for a presence-only header's value. */
export const presentWireValue = '<present>';

/** A generated UUID, which output parity §5 compares by format: what stands in for each one. */
export const uuidWireValue = '<uuid>';

/** A UUID in its canonical 8-4-4-4-12 hexadecimal form. */
export const uuidPattern = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/**
 * The version at the end of a Python, Go or TypeScript SDK's `user-agent`, compared by presence as
 * the package version is (output parity §5, amended 2026-11-28; TS ruling N4 for `/JS `, as
 * anthropic-sdk-typescript 0.85.0 sends `Anthropic/JS {version}`):
 * anthropic-sdk-python 0.90.0 sends `{ClientClass}/Python {version}` (`src/anthropic/_base_client.py:714@40155da`),
 * anthropic-sdk-go 1.31.0 sends `Anthropic/Go {version}` (`internal/requestconfig/requestconfig.go:29@80df704`).
 */
export const userAgentVersionPattern = /(?<=\/(?:Python|Go|JS) )\S+$/;

/**
 * The `boundary` parameter of a multipart `content-type`, which each SDK picks at random (output
 * parity §5, amended 2026-11-28): the first group is everything up to `boundary=`, the second the
 * optional quote, the third the token.
 */
export const multipartBoundaryPattern = /(;\s*boundary=)("?)([^";]+)\2/i;

/**
 * What stands in for a multipart boundary token, in the `content-type` and in each `--` boundary
 * line of a body recorded as text.
 */
export const boundaryWireValue = '<boundary>';
