/** Prism, the mock server's package: installed beside the action's check toolchain, bundled into the CLI. */
export const prismPackageName: string;

/**
 * The npm packages a stainlex distribution resolves from its own installation at run time, as the root
 * `package.json` names them, in install order.
 */
export const checkToolchainPackages: readonly string[];
