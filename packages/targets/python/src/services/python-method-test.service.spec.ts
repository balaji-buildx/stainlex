import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  type IPrimitiveTypeReference,
  type ISdkModel,
  noValueConstraints,
  PrimitiveKind,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';
import { beforeAll, describe, expect, it } from 'vitest';

import { buildConformanceFixtureModel, buildFixtureModel } from '../../test/fixture-model.js';
import {
  createTestPythonModule,
  graftUploads,
  skeletonFixtureDirectory,
  withPythonPackage,
} from './python-fixture.spec-support.js';

/** The generated-test fixture: two path params, a bounded query, a JSON body and a delete. */
const generatedTestsFixture = fileURLToPath(
  new URL('../../../../../test/fixtures/target-python/generated-tests/', import.meta.url),
);

/** The recursion-cut fixture: `items.create` sends a recursive schema no model names (D1-a). */
const recursionCutFixture = fileURLToPath(
  new URL('../../../../../test/fixtures/target-python/recursion-cut/', import.meta.url),
);

const conformanceFixtures = fileURLToPath(
  new URL('../../../../conformance/fixtures/', import.meta.url),
);

/** Writes the SDK of a model. */
function writeSdk(model: ISdkModel): Promise<readonly IOutputFile[]> {
  return createTestPythonModule().pythonWriter.write(model, { generatorVersion: '0.0.0-spec' });
}

/** One file's content. */
function contentOf(files: readonly IOutputFile[], path: string): string {
  const file = files.find((candidate) => candidate.path === path);
  if (file === undefined) {
    throw new Error(`no ${path} in the output`);
  }
  return file.content;
}

describe('the generated resource tests, by method shape (M5a task 421 fix round 1)', () => {
  let model: ISdkModel;
  let files: readonly IOutputFile[];

  beforeAll(async () => {
    model = await buildFixtureModel(generatedTestsFixture, ['python']);
    files = await writeSdk(model);
  });

  it('is the generated-tests snapshot of test_cards.py and test_accounts.py', () => {
    expect(contentOf(files, 'tests/api_resources/test_cards.py')).toMatchSnapshot();
    expect(contentOf(files, 'tests/api_resources/test_accounts.py')).toMatchSnapshot();
  });

  it('empties each path param in turn, in path order, written as keywords beside another parameter', () => {
    const accounts = contentOf(files, 'tests/api_resources/test_accounts.py');

    expect(accounts).toContain('account_id="account_id",\n            card_id="card_id",');
    const accountFirst = accounts.indexOf("for `account_id` but received ''");
    const cardSecond = accounts.indexOf("for `card_id` but received ''");
    expect(accountFirst).toBeGreaterThan(0);
    expect(cardSecond).toBeGreaterThan(accountFirst);
  });

  it('writes the bounded, padded and listed values, and an all-params test only where it differs', () => {
    const cards = contentOf(files, 'tests/api_resources/test_cards.py');

    expect(cards).toContain('name="namexxxxxxxx",');
    expect(cards).toContain('tags=["tags", "tags"],');
    expect(cards).toContain('metadata={"region": "eu"},');
    expect(cards).toContain('status="active",');
    expect(cards).toContain('limit=5,');
    expect(cards).toContain('limit=0.5,');
    expect(cards).toContain('kind="physical",');
    expect(cards).toContain('def test_method_search_with_all_params(');
    expect(cards).not.toContain('def test_method_remove_with_all_params(');
  });

  it('reports no omission when every method is tested', () => {
    const omissions = createTestPythonModule()
      .pythonWriter.inspect(model)
      .warnings.filter(({ code }) => code === 'Test/ValueOmitted');

    expect(omissions).toEqual([]);
  });

  it('skips every test of a method with a Python skip_test_reason, and all under disable_mock_tests', async () => {
    const skipped = {
      ...model,
      resources: model.resources.map((resource) => ({
        ...resource,
        methods: resource.methods.map((method) =>
          method.name === 'search' ? { ...method, pythonSkipTestReason: 'needs fixtures' } : method,
        ),
      })),
    };
    const cards = contentOf(await writeSdk(skipped), 'tests/api_resources/test_cards.py');

    expect(cards).toContain(
      '    @pytest.mark.skip(reason="needs fixtures")\n    @parametrize\n    def test_method_search(',
    );
    expect(cards.match(/reason="needs fixtures"/g)).toHaveLength(8);

    const disabled = {
      ...model,
      testSettings: { ...model.testSettings, isMockTestDisabled: true },
    };
    const allSkipped = contentOf(await writeSdk(disabled), 'tests/api_resources/test_cards.py');
    expect(allSkipped.match(/@parametrize/g)?.length).toBe(
      allSkipped.match(/@pytest\.mark\.skip\(reason="mock server tests are disabled"\)/g)?.length,
    );
  });

  it('leaves a method needing an underived rule untested, reporting the rule (ON-67)', async () => {
    const patternedString: IPrimitiveTypeReference = {
      kind: TypeReferenceKind.primitive,
      primitive: PrimitiveKind.string,
      format: null,
      constraints: { ...noValueConstraints, pattern: '^[a-z]+$' },
      isNullable: false,
      isRecursionCut: false,
    };
    const patterned = {
      ...model,
      resources: model.resources.map((resource) => ({
        ...resource,
        methods: resource.methods.map((method) =>
          method.name !== 'search'
            ? method
            : {
                ...method,
                parameters: method.parameters.map((parameter) =>
                  parameter.name === 'status'
                    ? {
                        ...parameter,
                        type: patternedString,
                      }
                    : parameter,
                ),
              },
        ),
      })),
    };
    const omissions = createTestPythonModule()
      .pythonWriter.inspect(patterned)
      .warnings.filter(({ code }) => code === 'Test/ValueOmitted');
    const cards = contentOf(await writeSdk(patterned), 'tests/api_resources/test_cards.py');

    expect(omissions.map(({ description }) => description)).toEqual([
      'method cards.search: its Python tests are left out, because the operation is one whose test values need a rule the Python writer does not derive yet (ON-67): status: a pattern',
    ]);
    expect(cards).not.toContain('def test_method_search');
    expect(cards).toContain('def test_method_create');
  });

  it('checks a paginated result against its page class', async () => {
    const paginated = withPythonPackage(
      await buildConformanceFixtureModel('pagination-single'),
      'acme',
    );
    const pageFiles = await writeSdk(paginated);
    const testFile = pageFiles.find(({ path }) => path.startsWith('tests/api_resources/test_'));

    expect(testFile?.content).toMatch(
      /assert_matches_type\(Sync\w+\[\w+\], \w+, path=\["response"\]\)/,
    );
    expect(testFile?.content).toMatch(
      /assert_matches_type\(Async\w+\[\w+\], \w+, path=\["response"\]\)/,
    );
  });

  it('refuses a value sdk-model cut by recursion, through the real pipeline (D1-a, ON-67)', async () => {
    const recursive = await buildFixtureModel(recursionCutFixture, ['python']);
    const omissions = createTestPythonModule()
      .pythonWriter.inspect(recursive)
      .warnings.filter(({ code }) => code === 'Test/ValueOmitted');
    const items = contentOf(await writeSdk(recursive), 'tests/api_resources/test_items.py');

    expect(omissions.map(({ description }) => description)).toEqual([
      expect.stringMatching(
        /^method items\.create: its Python tests are left out, because .*\(ON-67\): .*a value cut by recursion \(D1-a\)/,
      ),
    ]);
    expect(items).not.toContain('def test_method_create');
    expect(items).toContain('def test_method_retrieve');
  });

  it('checks a no-content result against None (UNCONFIRMED)', () => {
    const cards = contentOf(files, 'tests/api_resources/test_cards.py');

    expect(cards).toContain('assert_matches_type(None, card, path=["response"])');
  });

  it('reports each method left untested as Test/ValueOmitted, naming why', async () => {
    const skeleton = await buildFixtureModel(skeletonFixtureDirectory, ['python']);
    const uploads = await buildFixtureModel(join(conformanceFixtures, 'uploads'), ['python']);
    const omissions = createTestPythonModule()
      .pythonWriter.inspect(graftUploads(skeleton, uploads))
      .warnings.filter(({ code }) => code === 'Test/ValueOmitted');

    expect(omissions.length).toBeGreaterThan(0);
    expect(omissions.map(({ description }) => description).join('\n')).toMatch(
      /its Python tests are left out, because the operation is a (binary or text response|raw body argument)/,
    );
  });
});
