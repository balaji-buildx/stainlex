import { createStainlexCore, CryptoRandom, ScenarioOutcomeKind, SystemClock } from '@stainlex/core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { planGoSeed, requireGoModuleCache } from '../../tools/seed-go-modules.mjs';
import { repositoryRoot, testTimeoutMs } from './e2e-support.js';
import { readEnvironmentVariable } from './e2e-runtime-matrix.js';

/**
 * M4 task 326, the Go walking skeleton end to end: `client/f10-acceptance-1` runs through the Go
 * conformance driver on both build variants, `v1` and `v2` (M5 task 461), a driver compiled once
 * with the resolved `go` and run as a built binary (ON-11), against the Go SDK the pipeline writes
 * for `client-core`. The run is offline: Go reads its modules from the seeded `GOPROXY` (`pnpm
 * seed:go`, task 324), and fails naming the seed command when the cache is missing. It is
 * `--isolated`, so it can run beside the shared-fixture suite. `pnpm check` runs it on the `go` on
 * `PATH`; a `pnpm check:matrix` cell (`tools/check-matrix.mjs`) names another Go version in
 * `STAINLEX_MATRIX_GO`, which becomes `GOTOOLCHAIN=go<version>`; the driver's prepare command sets
 * `GOTOOLCHAIN=local` over it (task 461), so until a ruling the compile stays on the `go` on `PATH`.
 */
describe('the Go walking skeleton passes client/f10-acceptance-1 offline (M4 task 326)', () => {
  beforeAll(() => {
    requireGoModuleCache(repositoryRoot);
    // The driver compile inherits stainlex's environment, so the offline module proxy is set there.
    for (const [name, value] of Object.entries(planGoSeed(repositoryRoot).offlineEnv)) {
      vi.stubEnv(name, value);
    }
    const matrixGoVersion = readEnvironmentVariable('STAINLEX_MATRIX_GO');
    if (matrixGoVersion !== '') {
      vi.stubEnv('GOTOOLCHAIN', `go${matrixGoVersion}`);
    }
  });

  afterAll(() => {
    vi.unstubAllEnvs();
  });

  it(
    'both halves pass through the Go driver on both surfaces (M5 task 461)',
    async () => {
      const core = createStainlexCore({ clock: new SystemClock(), random: new CryptoRandom() });

      const report = await core.runConformance({
        target: 'go',
        scenarioPatterns: ['client/f10-acceptance-1*'],
        runtime: null,
        isIsolated: true,
      });

      expect(
        report.results.map(({ id, outcome, failures }) => ({ id, outcome, failures })),
      ).toEqual(
        ['v1', 'v2'].flatMap((buildVariant) =>
          ['a', 'b'].map((half) => ({
            id: `f10-acceptance-1-${half}@${buildVariant}/default`,
            outcome: ScenarioOutcomeKind.pass,
            failures: [],
          })),
        ),
      );
      expect(report.isFailing).toBe(false);
    },
    testTimeoutMs,
  );
});
