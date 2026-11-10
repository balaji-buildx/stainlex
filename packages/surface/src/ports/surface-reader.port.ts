import type { IBaselineTestFailure } from '../interfaces/i-baseline-test-failure.js';
import type { IBaselineTestLayout } from '../interfaces/i-baseline-test-layout.js';
import type { IPublicSurface } from '../interfaces/i-public-surface.js';

/**
 * Reads the public surface of one target's emitted SDK code (design §3.1.2).
 *
 * @remarks
 * It reads emitted code, never an SDK model, because a Stainless-generated baseline has none: one
 * reader serves both breaking-change detection (F41) and the parity proof. There is one adapter per
 * target.
 */
export interface ISurfaceReader {
  /** The target this reader understands, which it also writes into {@link IPublicSurface.target}. */
  readonly target: string;
  /**
   * Reads the public surface of the SDK in one directory.
   *
   * @param sdkDirectory - the absolute path of the SDK's root directory.
   * @returns the SDK's surface, its symbols sorted by ordinal comparison of their paths.
   */
  read(sdkDirectory: string): Promise<IPublicSurface>;
  /** Where this target's public-API tests live, for the baseline compile check (F41). */
  readonly baselineTests: IBaselineTestLayout;
  /**
   * Reads the output of this target's type-check commands into the failures that name a test file.
   *
   * @param output - what one check command printed.
   * @returns the failures, in the order printed; an error that names no file is left out.
   */
  parseCheckFailures(output: string): IBaselineTestFailure[];
}
