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
  'isTestStepSkipped' | 'scratchOutputRoot' | 'isIntegrating' | 'isPushing' | 'isResuming'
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
}
