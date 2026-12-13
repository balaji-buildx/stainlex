// `tools/bundle-cli.mjs` loads this file with Node's type stripping before anything is built, so only
// erasable syntax may appear here, and the one import is a plain module with no build step.
import { checkToolchainPackages } from '../../../../tools/lib/toolchain-packages.mjs';

/** The name the CLI is published to npm under (release 0.1, R1.6). */
export const releasePackageName = '@stainlex/cli';

/** The command the published package installs, the key of its `bin` (release 0.1, R1.6). */
export const releaseBinName = 'stainlex';

/**
 * The packages the published CLI installs beside its bundle instead of inlining them (release 0.1,
 * D-3): the packages it resolves from its own installation, `checkToolchainPackages`, at their
 * `pnpm-lock.yaml` versions. TypeScript is also a library the bundle imports.
 *
 * @remarks
 * - The one list both the bundle's externals (`tools/bundle-cli.mjs`) and the publish manifest's
 *   `dependencies` (task 1105) read, so nothing is left out of one and kept in the other.
 * - Derived, never copied: the action's check toolchain reads the same declaration. Prism is in it until
 *   the bundle inlines it (R-8); task 1106 filters it out here, and only here.
 */
export const releaseDependencyNames: readonly string[] = checkToolchainPackages;
/** The one-line description the published package carries on npm (release 0.1, R1.6). */
export const releaseDescription =
  'Open-source, Stainless-compatible SDK generator: reads an unchanged stainless.yml and adopts existing Stainless SDK repositories.';

/** The npm keywords the published package carries (release 0.1, R1.6). */
export const releaseKeywords: readonly string[] = [
  'sdk',
  'sdk-generator',
  'stainless',
  'openapi',
  'codegen',
  'api-monitoring',
  'cli',
];
