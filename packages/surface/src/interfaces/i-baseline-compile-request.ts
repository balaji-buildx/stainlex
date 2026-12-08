import type { IBaselineCheckRequest } from './i-baseline-check-request.js';

/**
 * One target's baseline compile check against an SDK repository's baseline: its tests against a new
 * build's output.
 */
export interface IBaselineCompileRequest extends IBaselineCheckRequest {
  /** The SDK repository's working directory, whose baseline holds the tests. */
  readonly repositoryPath: string;
  /** The target's release branch, which stands in for a missing `breaking-change-baseline` tag. */
  readonly releaseBranch: string;
}
