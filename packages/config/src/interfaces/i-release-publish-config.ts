/**
 * `targets.<target>.publish.release`: how the target's release PR and GitHub release are made (F38;
 * the config reference, retrieved 2026-10-28). The action's release mode reads it (M6 task 591).
 */
export interface IReleasePublishConfig {
  /** The branch the release PR merges into; else the `#branch` of `production_repo`, else `main`. */
  readonly branch?: string;
  /** Whether the GitHub release is marked a pre-release; `false` when absent (UNCONFIRMED default). */
  readonly prerelease?: boolean;
}
