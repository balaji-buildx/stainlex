/**
 * What one placement says about the targets it is written for: a resource's, method's or model's
 * config, or a schema's extensions (F6, F7). `TargetAttributeService.resolveExcludedTargets` turns it
 * into the targets the placement is excluded from.
 */
export interface ITargetInclusion {
  /** `true` skips the placement in every target; a list skips it in those languages only. */
  readonly skip?: boolean | readonly string[];
  /** Writes the placement only in these languages. */
  readonly only?: readonly string[];
}
