import type { IAdoptJsonPullRequest } from './i-adopt-json-pull-request.js';

/**
 * What `adopt --push` sent, as the JSON report records it.
 */
export interface IAdoptJsonPush {
  /** Where the branches went: `git remote get-url --push origin` of the adopted repository. */
  remoteUrl: string;
  /** The branches pushed, in push order. */
  pushedBranches: string[];
  /** The adoption PR; `null` when D waits for the conflict review, whose request is a finding. */
  pullRequest: IAdoptJsonPullRequest | null;
}
