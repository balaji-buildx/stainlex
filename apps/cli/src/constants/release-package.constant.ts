// No runtime import: `tools/bundle-cli.mjs` loads this file with Node's type stripping before anything
// is built, so only erasable syntax may appear here.

/** The name the CLI is published to npm under (release 0.1, R1.6). */
export const releasePackageName = '@stainlex/cli';

/** The command the published package installs, the key of its `bin` (release 0.1, R1.6). */
export const releaseBinName = 'stainlex';

/**
 * The packages the published CLI installs beside its bundle instead of inlining them (release 0.1,
 * D-3): the check toolchain the CLI resolves from its own installation (`check-toolchain.mjs`'s
 * `checkToolchainPackages`) at their `pnpm-lock.yaml` versions. TypeScript is also a library the
 * bundle imports. Prism stays here until it is bundled (R-8, task 1106).
 *
 * @remarks
 * The one list both the bundle's externals (`tools/bundle-cli.mjs`) and the publish manifest's
 * `dependencies` (task 1105) read, so nothing is left out of one and kept in the other.
 */
export const releaseDependencyNames: readonly string[] = [
  'typescript',
  'jest',
  'ts-jest',
  '@types/jest',
  '@types/node',
  '@types/ws',
  'ws',
  'standardwebhooks',
  '@stoplight/prism-cli',
];
