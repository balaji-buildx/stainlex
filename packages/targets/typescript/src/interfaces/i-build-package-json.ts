/**
 * The `build/package.json` written beside the compiled driver and SDK, which sets their module type.
 */
export interface IBuildPackageJson {
  /** `commonjs`, because the nearest package.json above the fixture (`packages/conformance`) is ESM. */
  type: string;
}
