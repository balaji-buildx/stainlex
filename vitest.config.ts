import { configDefaults, defineConfig } from 'vitest/config';

/**
 * Two projects, so `pnpm test` and `pnpm test:e2e` select by name and never by path.
 *
 * `unit` covers the repository's own tooling and every package and app, because a unit spec sits
 * beside its subject. `e2e` runs the CLI against fixtures from `test/e2e`, and is kept apart because
 * it is slower and needs a built CLI.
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
          include: [
            'tools/**/*.spec.ts',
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
    ],
  },
});
