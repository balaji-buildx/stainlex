import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { repositoryRoot, resolveSuiteScratchRoot, testTimeoutMs } from './e2e-support.js';
import type { IPythonSuiteFixture } from './interfaces/i-python-suite-fixture.js';
import {
  installSeededPython,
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
 * seeded CPython 3.14 against stainlex's own Prism through `TEST_API_BASE_URL`, offline, under
 * Pydantic v2. Steady is never run: Prism is started on the fixture's own spec.
 *
 * @remarks
 * - The Python writer refuses both conformance fixtures whole (F22: server variables in
 *   `client-core`; the `cursor_url`, `offset`, `page_number` without a current page field,
 *   top-level-array and `continue_on_empty_items` schemes in `pagination`). So `client-core` is the
 *   Python reduction the M4 e2e runs under that name (`test/fixtures/target-python/client-core`), and
 *   `pagination` is the conformance fixture's model kept to the schemes Python writes and the
 *   resources that page by them. Nothing is added to either model, so Prism serves the very spec the
 *   SDK was built from.
 * - Every collected test runs, the `aiohttp` client's among them. Each fixture must pass exactly its
 *   `expectedPassed` tests, with none skipped, failed or errored: neither sets `skip_test_reason` or
 *   `disable_mock_tests`, so F35 documents no skip for either.
 * - A control run of the resource tests against an address nothing listens on must fail, so the
 *   suite proves it reaches Prism through `TEST_API_BASE_URL` and not a mock on the default port.
 */

/** The two fixtures: where each SDK model comes from and which of its pieces Python writes. */
const suiteFixtures: readonly IPythonSuiteFixture[] = [
  {
    name: 'client-core',
    directory: join(repositoryRoot, 'test/fixtures/target-python/client-core'),
    writtenSchemeNames: null,
    writtenResourceNames: null,
    resourceTestFileNames: ['test_cards.py'],
    expectedPassed: 68,
  },
  {
    name: 'pagination',
    directory: join(repositoryRoot, 'packages/conformance/fixtures/pagination'),
    writtenSchemeNames: ['cursor_id_page', 'cursor_page', 'search_page'],
    writtenResourceNames: ['cards', 'accounts', 'charges'],
    resourceTestFileNames: ['test_cards.py', 'test_accounts.py', 'test_charges.py'],
    expectedPassed: 108,
  },
];

/** An address nothing listens on (the discard port), for the control run. */
const unservedBaseUrl = 'http://127.0.0.1:9';

const scratchRoot = resolveSuiteScratchRoot('m5-python-generated-tests');

describe('M5a task 431: the generated Python tests against Prism on CPython 3.14', () => {
  let python: string;
  const sdkDirectories = new Map<string, string>();

  beforeAll(async () => {
    rmSync(scratchRoot, { recursive: true, force: true });
    mkdirSync(scratchRoot, { recursive: true });
    python = await installSeededPython(scratchRoot);
    for (const fixture of suiteFixtures) {
      sdkDirectories.set(fixture.name, await writePythonSuiteSdk(fixture, scratchRoot));
    }
  }, testTimeoutMs);

  afterAll(() => {
    rmSync(scratchRoot, { recursive: true, force: true });
  });

  /** The SDK written for a fixture in `beforeAll`. */
  const requireSdkDirectory = (name: string): string => {
    const directory = sdkDirectories.get(name);
    if (directory === undefined) {
      throw new Error(`no SDK was written for ${name}`);
    }
    return directory;
  };

  it.each(suiteFixtures)(
    '$name passes exactly $expectedPassed tests, none skipped, failed or errored',
    async ({ name, directory, resourceTestFileNames, expectedPassed }) => {
      const prism: IMockServerHandle = await startPrism(join(directory, 'openapi.yml'));
      try {
        const { code, report } = await runGeneratedPytest(
          python,
          requireSdkDirectory(name),
          prism.baseUrl,
        );
        const summary = readPytestSummary(report);

        expect(summary, report).toEqual({
          passed: expectedPassed,
          failed: 0,
          errors: 0,
          skipped: 0,
          skipReasons: [],
        });
        expect(code, report).toBe(0);
        const passedTests = report.split('\n').filter((line) => line.includes(' PASSED'));
        for (const fileName of resourceTestFileNames) {
          expect(passedTests.some((line) => line.includes(`api_resources/${fileName}::`))).toBe(
            true,
          );
        }
        expect(report).toMatch(/test_client\.py::\S+ PASSED/);
        expect(report).toMatch(/\[aiohttp\] PASSED/);
        expect(report).toMatch(/Python 3\.14\.\d+,/);
      } finally {
        await prism.stop();
      }
    },
    testTimeoutMs,
  );

  it.each(suiteFixtures)(
    '$name fails its resource tests when TEST_API_BASE_URL names an address nothing serves',
    async ({ name }) => {
      const { code, report } = await runGeneratedPytest(
        python,
        requireSdkDirectory(name),
        unservedBaseUrl,
        ['-x', 'tests/api_resources'],
      );

      expect(code, report).not.toBe(0);
      expect(readPytestSummary(report).failed, report).toBe(1);
    },
    testTimeoutMs,
  );
});
