/**
 * The devDependencies of every generated TypeScript SDK, by package name, in the order they are
 * written to its `package.json`.
 *
 * @remarks
 * Declared once here, and `typescript-package-files.service.spec.ts` asserts that each value equals
 * the one in stainlex's own root `package.json`. Stainlex runs a generated SDK's lint and tests with
 * its own root toolchain (code conventions §6), so the versions the SDK declares must be the versions
 * that actually run, and the end-to-end suite then needs no network after `pnpm install`.
 *
 * `ts-node` is here because Jest reads `jest.config.ts` through it. `@stoplight/prism-cli` is the
 * mock server `scripts/mock` starts (F35), pinned so `npm exec` resolves the installed copy. The SDK
 * has no `dependencies`: it runs on native `fetch` alone (P4).
 */
export const sdkDevDependencies = {
  '@stoplight/prism-cli': '5.16.0',
  '@types/jest': '29.5.14',
  '@types/node': '^24.0.0',
  jest: '29.7.0',
  prettier: '^3.4.2',
  'ts-jest': '29.4.15',
  'ts-node': '10.9.2',
  typescript: '^5.7.3',
};
