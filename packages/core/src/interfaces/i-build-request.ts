import type { FailOnThreshold } from '@stainlex/diagnostics';
import type { IReviewRequestHost } from '@stainlex/repo';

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
  /**
   * Whether `build --integrate` is on: each target is built in a scratch directory and committed
   * onto its clone's `generated` branch, instead of replacing its output path (F37). Read by the
   * write-targets stage only; `lint` and every other command pass `false`.
   */
  isIntegrating: boolean;
  /**
   * Whether `build --integrate --push` is on: `generated` is pushed to `origin` after each commit,
   * fast-forward only. Meaningful only with `isIntegrating`.
   */
  isPushing: boolean;
  /**
   * Whether `build --integrate --resume` is on: integration resumes from a merged conflict review,
   * and one still open fails the run instead of pausing it (F37). Meaningful only with
   * `isIntegrating`.
   */
  isResuming: boolean; /**
   * The forge that holds the conflict review's pull or merge request, for a caller running inside
   * one (the action's `build` mode, M6b task 586-F). Absent, the review stays on the local host:
   * its two branches and the route to them, as the CLI does. Meaningful only with `isIntegrating`.
   */
  reviewHost?: IReviewRequestHost;
}
