import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { requirePythonWheelhouse } from '../../../../../tools/seed-python-wheelhouse.mjs';
import { buildFixtureModel } from '../../test/fixture-model.js';
import { createTestPythonModule, skeletonFixtureDirectory } from './python-fixture.spec-support.js';
import {
  installPython,
  installTimeoutMs,
  repositoryRoot,
  runPytest,
  writeFiles,
} from '../../test/python-process.js';

const paginationTestsDirectory = fileURLToPath(new URL('../../test/pytest/', import.meta.url));
const paginationFixtureDirectory = fileURLToPath(
  new URL('../../../../conformance/fixtures/pagination/', import.meta.url),
);

/** The tests' stand-in for the package name. */
const packageNamePlaceholder = /_stainlex_pkg/g;

/** The skeleton fixture's `targets.python.package_name`. */
const skeletonPackageName = 'acme';

describe('the generated pagination.py, tested offline with pytest (M5 task 412)', () => {
  let root: string;
  let sdkDirectory: string;
  let pythons: Map<1 | 2, string>;

  beforeAll(async () => {
    requirePythonWheelhouse(repositoryRoot);
    const skeleton = await buildFixtureModel(skeletonFixtureDirectory, ['python']);
    const schemes = await buildFixtureModel(paginationFixtureDirectory, ['python']);
    const model = {
      ...skeleton,
      paginationSchemes: schemes.paginationSchemes.filter(({ name }) =>
        ['cursor_page', 'cursor_id_page'].includes(name),
      ),
    };
    const files = await createTestPythonModule().pythonWriter.write(model, {
      generatorVersion: '0.0.0-test',
    });
    root = mkdtempSync(join(tmpdir(), 'stainlex-python-pagination-'));
    sdkDirectory = join(root, 'sdk');
    writeFiles(sdkDirectory, files);
    writeFiles(
      sdkDirectory,
      readdirSync(paginationTestsDirectory)
        .filter((name) => name.endsWith('.py'))
        .map((name) => ({
          path: `tests/${name}`,
          content: readFileSync(join(paginationTestsDirectory, name), 'utf8').replace(
            packageNamePlaceholder,
            skeletonPackageName,
          ),
        })),
    );
    pythons = new Map([
      [2, installPython(root, 2)],
      [1, installPython(root, 1)],
    ]);
  }, installTimeoutMs);

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it.each([2, 1] as const)(
    'imports and walks two pages of a cursor and a cursor_id list under Pydantic v%i, through _get_api_list, with the items built as the model',
    (pydanticMajor) => {
      const report = runPytest(pythons.get(pydanticMajor) ?? '', sdkDirectory);

      for (const name of [
        'test_a_cursor_list_walks_two_pages_through_get_api_list',
        'test_has_more_false_stops_a_page_that_still_names_a_cursor',
        'test_a_cursor_id_list_pages_on_the_last_items_id',
        'test_a_cursor_id_list_that_sent_the_previous_parameter_pages_backwards_from_the_first_item',
        'test_the_async_pages_walk_the_same_way',
      ]) {
        expect(report).toContain(`test_pagination.py::${name} PASSED`);
      }
      expect(report).not.toMatch(/FAILED|ERROR/);
    },
  );
});
