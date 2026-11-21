/**
 * The `targets.<target>.publish.release` section of `stainless.yml`, as far as `stainlex preview`
 * reads it (F38, F40, M6 task 595).
 */
export interface IReleasePublishConfig {
  /** The branch that release-please targets: the integrated branch a preview compares with. */
  readonly branch?: string;
}
