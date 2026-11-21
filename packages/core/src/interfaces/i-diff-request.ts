import type { IBuildRequest } from './i-build-request.js';

/**
 * What `stainlex diff` asks the pipeline to compare (F41, F42).
 *
 * @remarks
 * It carries the run's inputs and threshold as a build request does, but not the build-only
 * switches: `diff` always builds into scratch directories, always skips each target's test step, and
 * never integrates or pushes (`--integrate`, `--push`).
 */
export interface IDiffRequest extends Omit<
  IBuildRequest,
  | 'isTestStepSkipped'
  | 'scratchOutputRoot'
  | 'isIntegrating'
  | 'isPushing'
  | 'isResuming'
  | 'reviewHost'
  | 'commitMessageSource'
> {
  /** The revision of the repository holding the spec and the config that is built as the baseline side. */
  base: string;
  /** The revision built as the new side, or `null` for the working tree. */
  head: string | null;
  /** Whether to raise `Breaking/*` diagnostics and run the baseline compile check (`--breaking`). */
  isBreaking: boolean;
  /**
   * The SDK repository whose baseline tests the compile check uses (`--sdk-repo`), or `null` to use
   * the base build's own generated tests.
   */
  sdkRepository: string | null;
  /**
   * Each target's own SDK repository, for a caller that knows them (the action's `preview` mode,
   * M6 task 587). When given it replaces `sdkRepository`: a target it names is checked against its
   * own repository, and a target it does not name against its own base build's tests, never
   * another target's repository. Absent, `sdkRepository` serves every target, as `--sdk-repo` does.
   */
  sdkRepositoryByTarget?: ReadonlyMap<string, string>;
  /**
   * Where the head side's targets are written and kept after the diff, one subdirectory per
   * target, so a caller can package them (the action's `preview` mode, M6 task 587). Absent, the
   * head is written into the diff's scratch directory and removed with it, as `stainlex diff` does.
   */
  headOutputRoot?: string;
}
