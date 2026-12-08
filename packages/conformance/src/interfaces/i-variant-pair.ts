/**
 * One build variant and run variant a scenario is run under; `undefined` names none, for a target
 * with no conformance driver.
 */
export interface IVariantPair {
  /** The build variant, such as `v1`. */
  buildVariant: string | undefined;
  /** The run variant, such as `sync`. */
  runVariant: string | undefined;
}
