// No runtime import: `tools/check-toolchain.mjs` and `tools/bundle-action.mjs` load this file with
// Node's type stripping before anything is built, so only an erasable `import type` may appear here.

/**
 * The file, beside `dist/main.mjs`, that lists the check toolchain's packages at the lockfile's exact
 * versions (`<name>@<version>`), written by the bundle step (M6 task 596). The action installs them
 * when no toolchain directory is named; a run from source has no such file and uses stainlex's own
 * installation.
 */
export const checkToolchainFileName = 'check-toolchain.json';

/**
 * The directory, under the runner's temporary directory, the check toolchain is installed into: by
 * the generated workflows' install step, or by the action itself when that step is absent.
 */
export const checkToolchainDirectoryName = 'stainlex-toolchain';

/** The runner's temporary directory, where the action installs the check toolchain (UNCONFIRMED). */
export const runnerTempVariable = 'RUNNER_TEMP';

/** How long the action's own toolchain install may run before it is stopped. */
export const checkToolchainInstallTimeoutMs = 600_000;
