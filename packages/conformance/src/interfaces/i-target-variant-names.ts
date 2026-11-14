/**
 * The variant names one target's conformance driver builds and runs, which a `targetExceptions`
 * entry's `buildVariant` and `runVariant` must name.
 */
export interface ITargetVariantNames {
  /** The driver's build variant names, such as Go's `v1` and `v2`. */
  buildVariants: readonly string[];
  /** The driver's run variant names, such as Python's `sync` and `async`. */
  runVariants: readonly string[];
}
