/**
 * What carrying one clone's generated commits onto its integrated branch needs (F37 merge chain).
 */
export interface IIntegrationChainRequest {
  /** The clone's working directory. */
  readonly repositoryPath: string;
  /** The target the clone holds, for example `typescript`, named on every diagnostic. */
  readonly target: string;
  /** The integrated branch, by name: `next`, or the release branch before a first release. */
  readonly integratedBranch: string;
  /** What this build committed on `generated`, or `null` when it committed nothing. */
  readonly committedGenerated: string | null;
  /** `--push`: push the branches that moved to `origin` afterwards, fast-forward only. */
  readonly isPushing: boolean;
  /** `--resume`: a conflict review that is still open fails the run instead of pausing it. */
  readonly isResuming: boolean;
}
