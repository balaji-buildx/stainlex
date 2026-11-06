import { configDefaults, defineConfig } from 'vitest/config';

/**
 * Three projects, so `pnpm test`, `pnpm test:e2e` and `pnpm test:parity` select by name and never by
 * path.
 *
 * `unit` covers the repository's own tooling and every package and app, because a unit spec sits
 * beside its subject. `e2e` runs the CLI against fixtures from `test/e2e`, and is kept apart because
 * it is slower and needs a built CLI. `parity` compares a real Stainless-generated SDK with the one
 * stainlex generates (D26). It needs a spec fetched once by `pnpm parity:fetch`, so it is not part of
 * `pnpm check`.
 */
export default defineConfig({
  // Packages export `./src/index.ts` under the `source` condition, so tests run against source with no
  // prior build (`ssr` is what Node-environment tests use). The same condition is `customConditions` in tsconfig.base.json.
  resolve: { conditions: ['source'] },
  ssr: { resolve: { conditions: ['source'] } },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          // An acceptance spec compiles its generated SDK twice with tsc (SDK flags, then plain strict, R35), which outlasts the 5 s default.
          testTimeout: 30_000,
          include: [
            'tools/**/*.spec.ts',
            'test/support/**/*.spec.ts',
            'test/benchmark/**/*.spec.ts',
            'packages/**/src/**/*.spec.ts',
            'apps/**/src/**/*.spec.ts',
          ],
        },
      },
      {
        extends: true,
        test: {
          name: 'e2e',
          include: ['test/e2e/**/*.spec.ts'],
          // The suite's scratch copies (fixtures and the SDKs built from them) are never specs.
          exclude: [...configDefaults.exclude, 'test/e2e/.tmp/**'],
        },
      },
      {
        extends: true,
        test: {
          name: 'parity',
          include: ['test/parity/**/*.spec.ts'],
          // The fetched spec and the scratch builds (with the SDKs written into them) are never specs.
          exclude: [...configDefaults.exclude, 'test/parity/.tmp/**', 'test/parity/.cache/**'],
        },
      },
    ],
  },
});
