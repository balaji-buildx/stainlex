/**
 * A value the SDK's root package exports, from `constants.package` (F7).
 */
export interface IPackageConstantModel {
  /** The exported name, as the config writes it, for example `DEFAULT_REGION`. */
  name: string;
  /** The value. */
  value: string | number | boolean;
}
