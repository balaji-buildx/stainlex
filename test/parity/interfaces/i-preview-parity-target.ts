import type { ParityRunnerService } from '@stainlex/migrate';

/**
 * What the M7 parity proof varies between the targets whose writer is preview (Python, task 634; Go,
 * task 635): the target, where its results and scratch go, what a baseline tree leaves out, the
 * custom code laid over the new SDK, and the parity runner on the toolchain and environment its
 * checks and suites need.
 */
export interface IPreviewParityTarget {
  /** The target, as `targets` and its writer name it (`python`, `go`). */
  targetKey: string;
  /** Where the target's results go (git-ignored): one directory per fixture. */
  resultsDirectory: string;
  /** The scratch directory the builds and baseline repositories are made in (git-ignored). */
  scratchRoot: string;
  /** Names never copied into a baseline from the pinned tree, at any depth (for example `__pycache__`). */
  excludedBaselineNames: readonly string[];
  /**
   * The baseline directories laid over the new SDK as custom code before the checks, as `adopt`
   * keeps custom code over generated code (P5), relative to the SDK's root; empty for none.
   */
  customCodeDirectories: readonly string[];
  /**
   * Carries into the new SDK's manifest the baseline manifest lines its laid custom code builds
   * with, as `adopt`'s merge keeps a user's own manifest edits (P5), after the custom code is laid.
   *
   * @param baselineDirectory - the baseline repository.
   * @param headDirectory - the new SDK, with the custom code laid.
   * @returns the lines carried, in the baseline's order; empty when it carries none. Absent for a
   *   target that lays no custom code (`customCodeDirectories` empty), which carries nothing.
   */
  carryCustomCodeRequirements?(
    baselineDirectory: string,
    headDirectory: string,
  ): Promise<readonly string[]>;
  /**
   * Creates the parity runner the target's checks and suites run on.
   *
   * @returns the runner.
   */
  createParityRunner(): Promise<ParityRunnerService>;
}
