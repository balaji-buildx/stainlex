import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import type { IBuildRun } from './interfaces/i-build-run.js';
import type { ICliDiagnostic } from './interfaces/i-cli-diagnostic.js';
import type { ICompileCase } from './interfaces/i-compile-case.js';
import type { ICompileFileSelection } from './interfaces/i-compile-file-selection.js';
import type { ICompileOutcome } from './interfaces/i-compile-outcome.js';
import type { IPinnedFile } from './interfaces/i-pinned-file.js';
import type { IReferenceTestFile } from './interfaces/i-reference-test-file.js';
import type { ParityWorkspace } from './parity-workspace.js';

/** The pinned directory whose test files the case compiles (TS-1). */
const apiResourcesPrefix = 'tests/api-resources/';

/** The support files the compiled tests import, copied beside them at their repository paths. */
const supportFilePaths: readonly string[] = ['tests/lib/mock-fetch.ts'];

/** The package name the tests import, mapped by `paths` to the generated SDK's `src`. */
const sdkPackageName = '@anthropic-ai/sdk';

/** The `@types` packages the tests need, taken from stainlex's own installation. */
const typePackageNames: readonly string[] = ['jest', 'node'];

/**
 * One `tsc --pretty false` error line: the file and position when it has one, then the TypeScript
 * code. A global or config error (`error TS2318: …`) has no file.
 */
const tscErrorPattern = /^(?:(.+?)\(\d+,\d+\): )?error (TS\d+):/;

/** The file key an error with no file is counted under. */
const globalErrorFile = '<global>';

/**
 * A file `tsc` listed from an installed copy of the package: the real SDK, which the compile must never
 * read in place of the generated one.
 */
const installedPackagePattern = /node_modules[\\/]@anthropic-ai[\\/]sdk[\\/]/;

/** The severities that refuse a build. */
const refusingSeverities: readonly string[] = ['error', 'fatal'];

const nodeRequire = createRequire(import.meta.url);

/**
 * Splits the pinned test files into those the compile case reads, compiles and leaves out.
 *
 * @param pinnedFiles - every file `reference.json` pins from the SDK repository.
 * @param excludedFileNames - the file names the case leaves out.
 * @returns the selection, each list sorted by path as the pins are.
 */
export function selectCompileFiles(
  pinnedFiles: readonly IPinnedFile[],
  excludedFileNames: readonly string[],
): ICompileFileSelection {
  const readFiles = pinnedFiles
    .map((file) => file.path)
    .filter((path) => path.startsWith(apiResourcesPrefix) && path.endsWith('.ts'));
  const isExcluded = (path: string): boolean =>
    excludedFileNames.some((name) => path.endsWith(`/${name}`));
  return {
    readFiles,
    compiledFiles: readFiles.filter((path) => !isExcluded(path)),
    excludedFiles: readFiles.filter(isExcluded),
    supportFiles: pinnedFiles
      .map((file) => file.path)
      .filter((path) => supportFilePaths.includes(path)),
  };
}

/**
 * Counts a key in a tally.
 *
 * @param tally - the counts so far.
 * @param key - the key seen once more.
 */
function countOnce(tally: Record<string, number>, key: string): void {
  tally[key] = (tally[key] ?? 0) + 1;
}

/**
 * Reads `tsc --pretty false` output into an outcome.
 *
 * @param output - what `tsc` printed.
 * @param compiledFiles - the test files that were compiled.
 * @param excludedFiles - the file names left out.
 * @returns the errors, by TypeScript code and by file; an error with no file counts under `<global>`.
 */
export function summariseCompileOutput(
  output: string,
  compiledFiles: readonly string[],
  excludedFiles: readonly string[],
): ICompileOutcome {
  const errorsByCode: Record<string, number> = {};
  const errorsByFile: Record<string, number> = {};
  let errorCount = 0;
  for (const line of output.split(/\r?\n/)) {
    const match = tscErrorPattern.exec(line);
    if (match?.[2] !== undefined) {
      errorCount += 1;
      countOnce(errorsByFile, match[1] ?? globalErrorFile);
      countOnce(errorsByCode, match[2]);
    }
  }
  return { refusals: [], compiledFiles, errorCount, errorsByCode, errorsByFile, excludedFiles };
}

/**
 * Writes a tally as one `key: count` line each, highest count first.
 *
 * @param tally - the counts.
 * @returns the lines, indented.
 */
function formatTally(tally: Readonly<Record<string, number>>): string {
  return Object.entries(tally)
    .sort(([, left], [, right]) => right - left)
    .map(([key, count]) => `  ${key}: ${String(count)}`)
    .join('\n');
}

/**
 * Says what an outcome measured, naming the excluded files as the case's output must.
 *
 * @param outcome - the outcome.
 * @returns a readable summary.
 */
export function describeCompileOutcome(outcome: ICompileOutcome): string {
  const excluded = `Excluded: ${outcome.excludedFiles.join(', ')}.`;
  if (outcome.refusals.length > 0) {
    const refusals = outcome.refusals.map((refusal) => `  ${refusal.code}: ${refusal.message}`);
    return `The build refused, so nothing was compiled:\n${refusals.join('\n')}\n${excluded}`;
  }
  return [
    `${String(outcome.compiledFiles.length)} files compiled, ${String(outcome.errorCount)} errors.`,
    `By code:\n${formatTally(outcome.errorsByCode)}`,
    `By file:\n${formatTally(outcome.errorsByFile)}`,
    excluded,
  ].join('\n');
}

/**
 * Fails unless the outcome has no refusal and no error.
 *
 * @param outcome - the outcome.
 * @throws Error describing the outcome otherwise.
 */
export function assertCompilePassed(outcome: ICompileOutcome): void {
  if (outcome.refusals.length > 0 || outcome.errorCount > 0) {
    throw new Error(describeCompileOutcome(outcome));
  }
}

/**
 * Lists a build's refusals: the failure that stopped it and its Error and Fatal diagnostics.
 *
 * @param run - the build.
 * @returns the refusals, empty when it built; a build with no report is one refusal quoting its output.
 */
function listRefusals(run: IBuildRun): ICliDiagnostic[] {
  if (run.report === null) {
    return [{ code: 'NoReport', severity: 'fatal', message: run.output.slice(-2_000) }];
  }
  const failure = run.report.error === null ? [] : [{ ...run.report.error, severity: 'fatal' }];
  const errors = run.report.diagnostics.filter((diagnostic) =>
    refusingSeverities.includes(diagnostic.severity),
  );
  const unexplained =
    run.exitCode !== 0 && failure.length === 0 && errors.length === 0
      ? [{ code: 'ExitCode', severity: 'fatal', message: `exited ${String(run.exitCode)}` }]
      : [];
  return [...failure, ...errors, ...unexplained];
}

/**
 * Runs the compile case (parity gate plan §5, M2; TS-1; D76).
 *
 * @remarks
 * - The SDK is built from the case's config through the real CLI, with `--skip-tests`: its own
 *   generated tests are the build case's business, and a failing one would leave no SDK to compile.
 *   Its type-check still runs.
 * - The pinned tests are copied into a directory of their own, never over the SDK's generated
 *   `tests/`, and compiled with `tsc --noEmit` under the SDK's own compiler options. `paths` map
 *   `@anthropic-ai/sdk` and `@anthropic-ai/sdk/*` to the SDK's `src`, as the real repository's root
 *   tsconfig does (AN-M2c 4). `@types/jest` and `@types/node` come from stainlex's installation.
 * - That directory is a fresh one in the system temporary directory, not beside the SDK in the
 *   repository: when a `paths` target is missing, `tsc` falls back to `node_modules`, and inside the
 *   repository that reaches the installed real SDK. A file listed from an installed copy fails the run.
 * - The outcome is written to `compile-outcome.json` in the scratch directory, because an expected
 *   failure's message is not printed.
 */
export class CompileRunner {
  /**
   * @param workspace - builds the SDK, reads the pinned tests and runs `tsc`.
   */
  constructor(private readonly workspace: ParityWorkspace) {}

  /**
   * Builds, compiles and measures.
   *
   * @param compileCase - the case.
   * @returns the measurement, for the case's test to record.
   * @throws Error describing the outcome when it is not zero errors and no refusal.
   */
  async run(compileCase: ICompileCase): Promise<string> {
    const selection = selectCompileFiles(this.workspace.pinnedTestFiles, compileCase.excludedFiles);
    const testFiles = [...selection.compiledFiles, ...selection.supportFiles].map(
      (path): IReferenceTestFile => ({
        path,
        bytes: this.workspace.readPinnedTestFile(path),
      }),
    );
    const build = await this.workspace.buildCompileSdk(compileCase.config);
    const refusals = listRefusals(build);
    const outcome =
      refusals.length > 0
        ? { ...summariseCompileOutput('', [], compileCase.excludedFiles), refusals }
        : await this.compile(testFiles, selection, compileCase.excludedFiles);
    this.workspace.writeScratchFile(
      'compile-outcome.json',
      `${JSON.stringify(outcome, null, 2)}\n`,
    );
    assertCompilePassed(outcome);
    return describeCompileOutcome(outcome);
  }

  /**
   * Copies the tests into a fresh temporary directory, writes their tsconfig, runs `tsc` and removes
   * the directory. `tsc`'s output is kept in the scratch directory.
   *
   * @param testFiles - the compiled tests and their support files, already checked against their pins.
   * @param selection - which pinned files are compiled.
   * @param excludedFiles - the file names left out, for the outcome.
   * @returns the compile's outcome.
   * @throws Error when `tsc` read any file from an installed copy of the real SDK.
   */
  private async compile(
    testFiles: readonly IReferenceTestFile[],
    selection: ICompileFileSelection,
    excludedFiles: readonly string[],
  ): Promise<ICompileOutcome> {
    const testsDirectory = mkdtempSync(join(tmpdir(), 'stainlex-compile-'));
    try {
      for (const file of testFiles) {
        mkdirSync(dirname(join(testsDirectory, file.path)), { recursive: true });
        writeFileSync(join(testsDirectory, file.path), file.bytes);
      }
      writeFileSync(join(testsDirectory, 'tsconfig.json'), this.buildTsconfig(selection));
      const output = await this.workspace.runTypeScriptCheck(testsDirectory);
      this.workspace.writeScratchFile('compile-tsc-output.txt', output);
      if (installedPackagePattern.test(output)) {
        throw new Error('The compile read the installed real SDK; see compile-tsc-output.txt.');
      }
      return summariseCompileOutput(output, selection.compiledFiles, excludedFiles);
    } finally {
      rmSync(testsDirectory, { recursive: true, force: true });
    }
  }

  /**
   * Writes the compile's tsconfig: the SDK's own, with only the test files, `paths` and types added.
   * `include` is emptied, because an inheriting config that sets only `files` keeps the base's
   * `include` (the SDK's `src`, `tests` and `examples`).
   *
   * @param selection - which pinned files are compiled.
   * @returns the tsconfig's text.
   */
  private buildTsconfig(selection: ICompileFileSelection): string {
    const sdkPath = this.workspace.compileSdkPath;
    const typesDirectories = typePackageNames.map((name) =>
      dirname(dirname(nodeRequire.resolve(`@types/${name}/package.json`))),
    );
    const tsconfig = {
      extends: join(sdkPath, 'tsconfig.json'),
      files: [...selection.compiledFiles],
      include: [],
      compilerOptions: {
        noEmit: true,
        paths: {
          [`${sdkPackageName}/*`]: [join(sdkPath, 'src', '*')],
          [sdkPackageName]: [join(sdkPath, 'src', 'index.ts')],
        },
        typeRoots: [...new Set(typesDirectories)],
        types: [...typePackageNames],
      },
    };
    return `${JSON.stringify(tsconfig, null, 2)}\n`;
  }
}
