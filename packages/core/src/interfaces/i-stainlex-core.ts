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

  /**
   * Kills every child process the pipeline is running, with its whole process tree, and refuses to
   * start more. A run in progress then finishes promptly, its interrupted steps reported as failed.
   *
   * @returns once every child has exited. It never rejects.
   * @remarks
   * A front end calls it when it is interrupted (SIGINT, SIGTERM), and again on its way out as a
   * safety net, so no process stainlex started outlives it.
   */
  stop(): Promise<void>;

  /**
   * Kills, at once and synchronously, every process the pipeline started: each check command's
   * whole process tree and every mock server, including one still starting.
   *
   * @remarks
   * The emergency path for a repeated interrupt, when the front end is about to exit and cannot
   * wait for {@link stop}'s grace period. Nothing stainlex started may outlive it.
   */
  kill(): void;
}
