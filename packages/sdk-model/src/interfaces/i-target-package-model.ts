/**
 * The package one target's SDK is published as, from `targets.<target>.package_name` (F34).
 */
export interface ITargetPackageModel {
  /** The target, for example `typescript`. */
  target: string;
  /** Its package name, for example `acme` or `@acme/sdk`, which the SDK's own tests import. */
  packageName: string;
}
