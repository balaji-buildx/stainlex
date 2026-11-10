/**
 * A target the config configures, whose package name the config may leave out.
 *
 * @remarks
 * A sibling of `ITargetPackageModel`, whose `packageName` is required: the Python and Go models
 * are built from every present, non-skipped target, so their options are kept (P1) even when
 * `package_name` is not set. A writer applies the package name's default.
 */
export interface IConfiguredTargetModel {
  /** The target, for example `python`. */
  target: string;
  /** Its package name from `targets.<target>.package_name`, or absent when the config omits it. */
  packageName?: string;
}
