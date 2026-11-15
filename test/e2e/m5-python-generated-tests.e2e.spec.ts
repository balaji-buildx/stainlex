import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { repositoryRoot, resolveSuiteScratchRoot, testTimeoutMs } from './e2e-support.js';
import type { IPythonSuiteFixture } from './interfaces/i-python-suite-fixture.js';
import {
  installSeededPythons,
  readPytestSummary,
  writePythonSuiteSdk,
} from './m5-python-suite-support.js';
import {
  type IMockServerHandle,
  startPrism,
} from '../../packages/targets/python/test/prism-mock.js';
import { runGeneratedPytest } from '../../packages/targets/python/test/python-process.js';

/**
 * M5a task 431, end to end: the generated pytest suite of `client-core` and `pagination`, run on the
 * seeded CPython 3.14 against stainlex's own Prism through `TEST_API_BASE_URL`, offline, under both
 * Pydantic majors. Steady is never run: Prism is started on the fixture's own spec.
 *
 * @remarks
 * - The Python writer refuses both conformance fixtures whole (F22: server variables in
 *   `client-core`; the `cursor_url`, `offset`, `page_number` without a current page field,
 *   top-level-array and `continue_on_empty_items` schemes in `pagination`). So `client-core` is the
 *   Python reduction the M4 e2e runs under that name (`test/fixtures/target-python/client-core`), and
 *   `pagination` is the conformance fixture's model kept to the schemes Python writes and the
 *   resources that page by them. Nothing is added to either model, so Prism serves the very spec the
 *   SDK was built from.
 * - Every collected test runs, the `aiohttp` client's among them. A skip passes only with a reason F35
 *   documents (`documentedSkipReasons`); any other reason, a failure or an error fails the suite.
 */

/** The two fixtures: where each SDK model comes from and which of its pieces Python writes. */
const suiteFixtures: readonly IPythonSuiteFixture[] = [
  {
    name: 'client-core',
    directory: join(repositoryRoot, 'test/fixtures/target-python/client-core'),
    writtenSchemeNames: null,
    writtenResourceNames: null,
    resourceTestFileNames: ['test_cards.py'],
  },
  {
    name: 'pagination',
    directory: join(repositoryRoot, 'packages/conformance/fixtures/pagination'),
    writtenSchemeNames: ['cursor_id_page', 'cursor_page', 'search_page'],
    writtenResourceNames: ['cards', 'accounts', 'charges'],
    resourceTestFileNames: ['test_cards.py', 'test_accounts.py', 'test_charges.py'],
  },
];

/**
 * The skip reasons F35 documents for a Python test: a method's `skip_test_reason`, which neither
 * fixture sets, and `disable_mock_tests`'s one reason. Python writes no D4a skip: a blocked method
 * gets no test at all (`PythonMethodTestService`).
 */
const documentedSkipReasons: readonly string[] = ['mock server tests are disabled'];

const scratchRoot = resolveSuiteScratchRoot('m5-python-generated-tests');

describe('M5a task 431: the generated Python tests against Prism on CPython 3.14', () => {
  let pythons: ReadonlyMap<1 | 2, string>;
  const sdkDirectories = new Map<string, string>();

  beforeAll(async () => {
    rmSync(scratchRoot, { recursive: true, force: true });
    mkdirSync(scratchRoot, { recursive: true });
    pythons = await installSeededPythons(scratchRoot);
    for (const fixture of suiteFixtures) {
      sdkDirectories.set(fixture.name, await writePythonSuiteSdk(fixture, scratchRoot));
    }
  }, testTimeoutMs);

  afterAll(() => {
    rmSync(scratchRoot, { recursive: true, force: true });
  });

  it.each(
    suiteFixtures.flatMap((fixture) =>
      ([2, 1] as const).map((pydanticMajor) => ({ ...fixture, pydanticMajor })),
    ),
  )(
    '$name passes under Pydantic v$pydanticMajor, with 0 failures and only documented skips',
    async ({ name, directory, resourceTestFileNames, pydanticMajor }) => {
      const prism: IMockServerHandle = await startPrism(join(directory, 'openapi.yml'));
      try {
        const { code, report } = await runGeneratedPytest(
          pythons.get(pydanticMajor) ?? '',
          sdkDirectories.get(name) ?? '',
          prism.baseUrl,
        );
        const summary = readPytestSummary(report);

        expect(summary.failed, report).toBe(0);
        expect(summary.errors, report).toBe(0);
        expect(code, report).toBe(0);
        expect(summary.passed).toBeGreaterThan(0);
        const passedTests = report.split('\n').filter((line) => line.includes(' PASSED'));
        for (const fileName of resourceTestFileNames) {
          expect(passedTests.some((line) => line.includes(`api_resources/${fileName}::`))).toBe(
            true,
          );
        }
        expect(report).toMatch(/test_client\.py::\S+ PASSED/);
        expect(report).toMatch(/\[aiohttp\] PASSED/);
        expect(report).toMatch(/Python 3\.14\.\d+,/);
        for (const reason of summary.skipReasons) {
          expect(documentedSkipReasons, report).toContain(reason);
        }
        expect(summary.skipReasons).toHaveLength(summary.skipped);
      } finally {
        await prism.stop();
      }
    },
    testTimeoutMs,
  );
});
