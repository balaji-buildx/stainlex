/**
 * The key every `targets.<name>` block accepts: `skip`, which lists a target without generating it
 * (F20, D21).
 */
export interface ISkippableTargetConfig {
  /** `true` when the target is listed but not generated. */
  readonly skip?: boolean;
}
