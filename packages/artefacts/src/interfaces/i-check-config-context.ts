/**
 * Where a target's checks run, and how they find their toolchain: the inputs of the check-only
 * configs (ruling G42).
 *
 * @remarks
 * The checks get their toolchain by absolute path from configs held outside the SDK's tree, so a
 * build works wherever the SDK is written, with no `node_modules` above it, and the SDK's tree is
 * the same bytes as the one it ships.
 */
export interface ICheckConfigContext {
  /** The SDK directory being checked: an absolute operating-system path. */
  sdkPath: string;
  /** The directory the check-only configs are written to: absolute, and outside `sdkPath`. */
  configDirectory: string;
  /**
   * Finds an installed package's directory in stainlex's own installation.
   *
   * @param packageName - the package, for example `ts-jest` or `@types/node`.
   * @returns its directory, an absolute operating-system path.
   */
  resolvePackageDirectory(packageName: string): string;
}
