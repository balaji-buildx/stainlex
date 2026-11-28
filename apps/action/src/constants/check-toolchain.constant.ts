// No runtime import: `tools/check-toolchain.mjs` and `tools/bundle-action.mjs` load this file with
// Node's type stripping before anything is built, so only an erasable `import type` may appear here.

/**
 * The directory, beside `dist/main.mjs`, of the check toolchain's npm project: its `package.json` and
 * the `package-lock.json` derived from stainlex's own lockfile (M6 task 596, fix round 2). The action
 * installs it with `npm ci --ignore-scripts` when no toolchain directory is named; a run from source
 * has no such directory and uses stainlex's own installation.
 */
export const checkToolchainProjectDirectoryName = 'check-toolchain';

/** The toolchain project's npm lockfile, which also tells an installed toolchain is current. */
export const checkToolchainLockfileName = 'package-lock.json';

/** The toolchain project's manifest. */
export const checkToolchainManifestName = 'package.json';

/**
 * The directory, under the runner's temporary directory, the check toolchain is installed into: by
 * the generated workflows' install step, or by the action itself when that step is absent.
 */
export const checkToolchainDirectoryName = 'stainlex-toolchain';

/** The runner's temporary directory, where the action installs the check toolchain (UNCONFIRMED). */
export const runnerTempVariable = 'RUNNER_TEMP';

/** How long the action's own toolchain install may run before it is stopped. */
export const checkToolchainInstallTimeoutMs = 600_000;
