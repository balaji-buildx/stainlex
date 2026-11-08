import type { ICliDiagnostic } from './i-cli-diagnostic.js';

/**
 * What one run of the compile case measured: the build's refusals, or the compile's errors.
 *
 * @remarks
 * A build that refuses is part of the measurement. Its refusals are listed and no compile runs, so
 * the error counts are then zero.
 */
export interface ICompileOutcome {
  /** The refusals of the build: its failure and its Error and Fatal diagnostics. Empty when it built. */
  refusals: readonly ICliDiagnostic[];
  /** The repository paths of the test files that were compiled. */
  compiledFiles: readonly string[];
  /** How many errors `tsc` reported. */
  errorCount: number;
  /** The errors by TypeScript code, for example `TS2353`. */
  errorsByCode: Readonly<Record<string, number>>;
  /** The errors by file, as `tsc` names it relative to the compile directory. */
  errorsByFile: Readonly<Record<string, number>>;
  /** The test files left out, by file name. */
  excludedFiles: readonly string[];
}
