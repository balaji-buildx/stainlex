import { defineConfig } from 'vitest/config';

/**
 * Two projects, so `pnpm test` and `pnpm test:e2e` select by name and never by path.
 *
 * `unit` covers the repository's own tooling and every package and app, because a unit spec sits
 * beside its subject. `e2e` runs the CLI against fixtures from `test/e2e`, and is kept apart because
 * it is slower and needs a built CLI.
 */
export default defineConfig({
  test: {
    projects: [
      {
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
        test: {
          name: 'e2e',
          include: ['test/e2e/**/*.spec.ts'],
        },
      },
    ],
  },
});
