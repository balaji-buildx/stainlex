/**
 * The baseline's own test toolchain, installed once per SDK tree, which a target whose suite runs on
 * installed packages (TypeScript's jest) needs before check 1's run on the mock and check 3 can run.
 *
 * @remarks
 * The caller decides where the packages come from and must never reach the network: the M7 parity
 * harness installs them offline from the store `pnpm seed:baseline-tests` seeded, at the versions the
 * baseline's pinned lockfile resolves (D106), so a devDependency only the baseline's tests import is
 * environment, never a generator difference.
 */
export interface IParityTestToolchain {
  /**
   * Installs the baseline's test toolchain into a new scratch directory and lays a tree's SDK in it.
   *
   * @param treeDirectory - the tree: the baseline SDK, or the new SDK with the baseline's tests laid
   *   over it. It is only read.
   * @returns the directory the suite runs in, which the caller removes.
   */
  installTree(treeDirectory: string): Promise<string>;
}
