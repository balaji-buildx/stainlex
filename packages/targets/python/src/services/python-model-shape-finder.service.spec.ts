import { fileURLToPath } from 'node:url';

import type { ISdkModel } from '@stainlex/sdk-model';
import { describe, expect, it } from 'vitest';

import { buildConformanceFixtureModel, buildFixtureModel } from '../../test/fixture-model.js';
import { createTestPythonModule, withPythonPackage } from './python-fixture.spec-support.js';

/** The writer's sub-resource fixture (task 475). */
const subresourcesFixtureDirectory = fileURLToPath(
  new URL('../../../../../test/fixtures/target-python/subresources/', import.meta.url),
);

describe('PythonModelShapeFinder', () => {
  it('refuses a model whose module a response alias is written in, and nothing else of auth (task 436)', async () => {
    const auth = withPythonPackage(await buildConformanceFixtureModel('auth'), 'acme');
    const [record] = auth.models;
    if (record === undefined) {
      throw new Error('auth declares Record');
    }
    const colliding = {
      ...auth,
      models: [...auth.models, { ...record, name: 'RecordListResponse' }],
    };

    expect(createTestPythonModule().pythonWriter.inspect(auth).shapes).toEqual([]);
    expect(
      createTestPythonModule()
        .pythonWriter.inspect(colliding)
        .shapes.map(({ description }) => description),
    ).toEqual([
      'model RecordListResponse: a module name a method response has (Python/DuplicateDeclaration)',
    ]);
    expect(createTestPythonModule().pythonWriter.inspect(colliding).warnings).toEqual([
      {
        code: 'Python/DuplicateDeclaration',
        specPointer: record.specPointer,
        description:
          'model RecordListResponse: a module name a method response has, so the model is not written',
      },
    ]);
  });
});

describe('PythonModelShapeFinder: a module beside a types package of its name (tasks 475 and 476 fix round 3, N-3)', () => {
  /** The refusal no pinned Python SDK shows a way around: none has `types/<x>.py` beside `types/<x>/`. */
  const reason =
    'a module named like the types package beside it, which no pinned Python SDK shows';

  it('refuses a model module beside a types package, at the top and one level down', async () => {
    const model = await buildFixtureModel(subresourcesFixtureDirectory, ['python']);
    const account = model.models.find(({ name }) => name === 'Account');
    const card = model.models.find(({ name }) => name === 'Card');
    if (account === undefined || card === undefined) {
      throw new Error('the sub-resource fixture declares Account and Card');
    }
    const colliding = {
      ...model,
      models: [
        ...model.models,
        // types/accounts.py beside types/accounts/, which Card is written in
        { ...account, name: 'Accounts' },
        // types/accounts/cards.py beside types/accounts/cards/, which Limit is written in
        { ...card, name: 'Cards' },
      ],
    };

    expect(describeShapes(model)).toEqual([]);
    expect(describeShapes(colliding)).toEqual([
      `model Accounts: ${reason}`,
      `model Cards: ${reason}`,
    ]);
  });

  it("refuses a method's params module beside a types package", async () => {
    const model = await buildFixtureModel(subresourcesFixtureDirectory, ['python']);
    const classifications = model.resources.find(({ name }) => name === 'classifications');
    const [universal] = classifications?.subresources ?? [];
    if (classifications === undefined || universal === undefined) {
      throw new Error('the sub-resource fixture has classifications.universal');
    }
    // A standalone universal.universal_create_params writes its own create's params module in
    // types/classifications/universal/universal_create_params/, beside universal's params module
    // types/classifications/universal/universal_create_params.py.
    const nested = { ...universal, name: 'universal_create_params' };
    const colliding = {
      ...model,
      resources: model.resources.map((resource) =>
        resource === classifications
          ? { ...classifications, subresources: [{ ...universal, subresources: [nested] }] }
          : resource,
      ),
    };

    expect(describeShapes(colliding)).toEqual([
      `method classifications.universal.create: ${reason}`,
    ]);
  });
});

/** The descriptions of what the writer refuses of a model. */
function describeShapes(model: ISdkModel): string[] {
  return createTestPythonModule()
    .pythonWriter.inspect(model)
    .shapes.map(({ description }) => description);
}
