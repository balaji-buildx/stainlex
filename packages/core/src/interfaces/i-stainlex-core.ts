import type { IBuildOutcome } from './i-build-outcome.js';
import type { IBuildRequest } from './i-build-request.js';

/**
 * The pipeline, as every front end sees it (architecture v2, goal 1).
 */
export interface IStainlexCore {
  /** The generator's version: what `--version` prints and what generated file headers name. */
  readonly version: string;

  /**
   * Runs every stage and writes each enabled, shipped target to its output path.
   *
   * @param request - the run's inputs and threshold.
   * @returns the findings, the targets written and whether the run failed.
   */
  build(request: IBuildRequest): Promise<IBuildOutcome>;

  /**
   * Runs the stages up to and including building the SDK model, and writes nothing.
   *
   * @param request - the run's inputs and threshold.
   * @returns the findings and whether the run failed.
   */
  lint(request: IBuildRequest): Promise<IBuildOutcome>;
}
