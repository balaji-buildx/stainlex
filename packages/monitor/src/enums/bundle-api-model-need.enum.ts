/**
 * How much a bundle needs the SDK model (F48, M16 task 1011, fix round 1).
 */
export enum BundleApiModelNeed {
  /** No check reads it. */
  none = 'none',
  /**
   * A check reads it only under an environment other than its own, which a deploy-time `STAINLEX_MONITOR_ENVIRONMENT` may name:
   * carried when it builds, never a refusal.
   */
  optional = 'optional',
  /** A check reads it in its own environment, as `monitor run` would: the bundle refuses without it. */
  required = 'required',
}
