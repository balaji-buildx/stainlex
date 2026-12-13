// The npm packages a stainlex distribution resolves from its own installation at run time (M6 task 596,
// carry 1; release 0.1, D-3): the TypeScript target's check toolchain (tsc, Jest, ts-jest, the `@types`
// packages), the runtime packages a WebSocket or webhook SDK imports, and Prism, the mock server.
//
// Declared once here, in a plain module, so every reader loads it before anything is built: the action's
// check toolchain (`apps/action/tools/check-toolchain.mjs`, its install command and its npm lockfile) and
// the CLI's release dependencies (`apps/cli/src/constants/release-package.constant.ts`, the bundle's
// externals and the publish manifest).

/** Prism, the mock server: installed beside the action's check toolchain, bundled into the CLI (task 1106). */
export const prismPackageName = '@stoplight/prism-cli';

/** The packages, as named in the root `package.json`; their order is the install command's. */
export const checkToolchainPackages = [
  'typescript',
  'jest',
  'ts-jest',
  '@types/jest',
  '@types/node',
  '@types/ws',
  'ws',
  'standardwebhooks',
  prismPackageName,
];
