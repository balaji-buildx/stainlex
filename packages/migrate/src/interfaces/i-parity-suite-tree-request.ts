import type { IBaselineTestLayout, IScratchFile } from '@stainlex/surface';

/**
 * The scratch tree a suite runs the new SDK in: a copy of the new SDK with the baseline's tests and
 * the baseline's own suite files laid over it.
 */
export interface IParitySuiteTreeRequest {
  /** The new SDK's root directory. It is only read. */
  readonly headDirectory: string;
  /** The baseline's root directory, whose suite files are read. It is only read. */
  readonly baselineDirectory: string;
  /** The target's test layout: the new SDK's own files under it are removed first. */
  readonly layout: IBaselineTestLayout;
  /** The baseline's test files under that layout, with paths relative to the SDK's root. */
  readonly testFiles: readonly IScratchFile[];
  /**
   * The suite's other baseline files (`IParitySuite.baselineSuiteFiles`): the new SDK's own files
   * that match are removed, and the baseline's are laid in their place.
   */
  readonly suiteFilePatterns: readonly RegExp[];
}
