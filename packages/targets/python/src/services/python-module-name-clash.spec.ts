import type { ISdkModel } from '@stainlex/sdk-model';
import { beforeAll, describe, expect, it } from 'vitest';

import { buildFixtureModel } from '../../test/fixture-model.js';
import { createTestPythonModule, skeletonFixtureDirectory } from './python-fixture.spec-support.js';

describe('two model names a run of initialisms splits into one module (task 481)', () => {
  const { pythonWriter } = createTestPythonModule();
  let model: ISdkModel;

  beforeAll(async () => {
    model = await buildFixtureModel(skeletonFixtureDirectory, ['python']);
  });

  /**
   * The skeleton's model `Card` declared twice more, under two names one module takes.
   *
   * @param names - the two names.
   * @returns the model.
   */
  function withModels(names: readonly [string, string]): ISdkModel {
    const [card] = model.models;
    if (card === undefined) {
      throw new Error('the skeleton declares Card');
    }
    return { ...model, models: [card, ...names.map((name) => ({ ...card, name }))] };
  }

  it('refuses the second of IDNumber and IdNumber, both id_number, rather than dropping one', () => {
    const shapes = pythonWriter.inspect(withModels(['IDNumber', 'IdNumber'])).shapes;

    expect(shapes.map(({ description }) => description)).toEqual([
      'model IdNumber: a module name another model has (Python/DuplicateDeclaration)',
    ]);
  });

  it('raises Python/DuplicateDeclaration (Warning) beside the refusal, at the second model (task 432-C)', () => {
    const { warnings } = pythonWriter.inspect(withModels(['IDNumber', 'IdNumber']));
    const [card] = model.models;

    expect(warnings).toEqual([
      {
        code: 'Python/DuplicateDeclaration',
        specPointer: card?.specPointer,
        description: 'model IdNumber: a module name another model has, so the model is not written',
      },
    ]);
  });

  it('writes two names whose modules differ', () => {
    const { shapes, warnings } = pythonWriter.inspect(withModels(['IDNumber', 'IDCard']));

    expect(shapes).toEqual([]);
    expect(warnings).toEqual([]);
  });
});
