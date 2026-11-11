import type { FailOnThreshold } from '@stainlex/diagnostics';

/**
 * What a front end asks the pipeline to build or lint.
 */
export interface IBuildRequest {
  /** Where stainlex was run; the search for the workspace file and the config starts here. */
  startDirectory: string;
  /** The `--config` path, relative to `startDirectory`, or `null` to discover it. */
  configOverride: string | null;
  /** The `--spec` paths, relative to `startDirectory`. Empty to discover the spec. */
  specOverrides: readonly string[];
  /** Whether `--verbose` is on, which turns each discovery step that matched into a Note. */
  isVerbose: boolean;
  /** Whether remote `$ref`s may be fetched. Read by the spec loader. */
  allowRemoteRefs: boolean;
  /** The lowest severity that fails the run (`--fail-on`). */
  failOn: FailOnThreshold;
  /**
   * Whether `build --skip-tests` is on: each target's test step is skipped, so no Jest or mock
   * server starts, while its lint (type-check) step still runs and still fails the build. Read by
   * the write-targets stage only; `lint` and every other command pass `false`.
   */
  isTestStepSkipped: boolean;
  /**
   * A directory every enabled target is written under, as `<scratchOutputRoot>/<target>`, instead of
   * its workspace output path; absent for a run that writes where the workspace says. Set only by
   * `diff`, whose builds must never touch an output path (F41; stainlex-own, UNCONFIRMED).
   */
  scratchOutputRoot?: string;
}
