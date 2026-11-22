import type { IBuildRequest } from './i-build-request.js';

/**
 * What `stainlex preview` asks the pipeline to compare (F40, F42): the working tree against a base
 * revision.
 *
 * @remarks
 * It carries the run's inputs and threshold as a build request does. A preview always builds into
 * scratch directories, never integrates or pushes, and runs the breaking-change check, so the
 * build-only switches of the request are ignored.
 */
export interface IPreviewRequest extends IBuildRequest {
  /**
   * The revision built as the baseline (`--base`), or `null` for the merge base of `HEAD` and the
   * release branch.
   */
  base: string | null;
}
