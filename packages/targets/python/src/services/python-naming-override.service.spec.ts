import { type INamingOverrideModel, type ISdkModel } from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';
import { beforeAll, describe, expect, it } from 'vitest';

import { buildFixtureModel } from '../../test/fixture-model.js';
import { createTestPythonModule, skeletonFixtureDirectory } from './python-fixture.spec-support.js';

const generatorVersion = '0.0.0-spec';

/** The skeleton fixture's one model, `Card`, given overrides. */
function withCardOverrides(model: ISdkModel, overrides: INamingOverrideModel[]): ISdkModel {
  return {
    ...model,
    models: model.models.map((definition) => ({ ...definition, namingOverrides: overrides })),
  };
}

/** Finds one written file by path. */
function requireFile(files: readonly IOutputFile[], path: string): string {
  const file = files.find((candidate) => candidate.path === path);
  if (file === undefined) {
    throw new Error(`no ${path} in the output`);
  }
  return file.content;
}

describe('PythonNamingOverrideService and the model naming overrides (task 479)', () => {
  const { pythonWriter } = createTestPythonModule();
  let model: ISdkModel;

  beforeAll(async () => {
    model = await buildFixtureModel(skeletonFixtureDirectory, ['python']);
  });

  it('writes a model renamed by a python type_name under the new class, module and export, and names it at every use (A types/__init__.py:143, types/raw_content_block_start_event.py:42@40155da)', async () => {
    const renamed = withCardOverrides(model, [
      { target: 'python', category: 'type_name', name: 'raw_card' },
    ]);

    expect(pythonWriter.inspect(renamed).shapes).toEqual([]);
    const files = await pythonWriter.write(renamed, { generatorVersion });

    expect(requireFile(files, 'src/acme/types/raw_card.py')).toContain('class RawCard(BaseModel):');
    expect(files.some(({ path }) => path === 'src/acme/types/card.py')).toBe(false);
    expect(requireFile(files, 'src/acme/types/__init__.py')).toContain(
      'from .raw_card import RawCard as RawCard',
    );
    expect(requireFile(files, 'src/acme/resources/cards.py')).toContain('RawCard');
    expect(requireFile(files, 'src/acme/resources/cards.py')).not.toMatch(/\bCard\b/);
  });

  it('changes nothing for another language, whose entries are only carried (A: the go model_name entries, D31)', async () => {
    const carried = withCardOverrides(model, [
      { target: 'go', category: 'model_name', name: 'GoCard' },
      { target: 'typescript', category: 'type_name', name: 'TsCard' },
    ]);

    expect(pythonWriter.inspect(carried).shapes).toEqual([]);
    expect(await pythonWriter.write(carried, { generatorVersion })).toEqual(
      await pythonWriter.write(model, { generatorVersion }),
    );
  });

  it('refuses a python override of another category, which no pinned SDK shows (UNCONFIRMED)', () => {
    const refused = withCardOverrides(model, [
      { target: 'python', category: 'model_name', name: 'RawCard' },
    ]);

    expect(pythonWriter.inspect(refused).shapes.map(({ description }) => description)).toEqual([
      'model Card: a python naming override of category model_name, which no pinned SDK shows',
    ]);
  });

  it('refuses a type_name that casts to a Python keyword, through the model name check', () => {
    const refused = withCardOverrides(model, [
      { target: 'python', category: 'type_name', name: 'none' },
    ]);

    expect(pythonWriter.inspect(refused).shapes.map(({ description }) => description)).toEqual([
      'model None: a Python keyword, whose renaming rule is UNCONFIRMED',
    ]);
  });

  it('refuses a type_name that is no class identifier, through the model name check', () => {
    const refused = withCardOverrides(model, [
      { target: 'python', category: 'type_name', name: '9lives' },
    ]);

    expect(pythonWriter.inspect(refused).shapes.map(({ description }) => description)).toEqual([
      'model 9lives: the type name 9lives, which is no Python class identifier',
    ]);
  });

  it('refuses a type_name that is a name the generated modules import, through the one identifier-clash path', () => {
    const refused = withCardOverrides(model, [
      { target: 'python', category: 'type_name', name: 'base_model' },
    ]);

    expect(pythonWriter.inspect(refused).shapes.map(({ description }) => description)).toEqual([
      'model BaseModel: the name of the types package member BaseModel',
    ]);
  });

  describe('a rename onto a name another model has', () => {
    /** The skeleton model with a second model, `Widget`, beside `Card`. */
    function withWidget(overrides: INamingOverrideModel[], target: 'Card' | 'Widget'): ISdkModel {
      const [card] = model.models;
      if (card === undefined) {
        throw new Error('no model Card');
      }
      return {
        ...model,
        models: [
          { ...card, namingOverrides: target === 'Card' ? overrides : [] },
          { ...card, name: 'Widget', namingOverrides: target === 'Widget' ? overrides : [] },
        ],
      };
    }

    it('refuses renaming Card onto Widget, and Widget onto Card, rather than dropping one', () => {
      const toWidget = withWidget(
        [{ target: 'python', category: 'type_name', name: 'widget' }],
        'Card',
      );
      const toCard = withWidget(
        [{ target: 'python', category: 'type_name', name: 'card' }],
        'Widget',
      );

      for (const renamed of [toWidget, toCard]) {
        const descriptions = pythonWriter
          .inspect(renamed)
          .shapes.map(({ description }) => description);
        expect(descriptions).toHaveLength(1);
        expect(descriptions[0]).toMatch(/^model (Widget|Card): a module name another model has$/);
      }
    });

    it('refuses two models renamed onto one name', () => {
      const [card] = model.models;
      if (card === undefined) {
        throw new Error('no model Card');
      }
      const override: INamingOverrideModel = {
        target: 'python',
        category: 'type_name',
        name: 'shared_name',
      };
      const renamed = {
        ...model,
        models: [
          { ...card, namingOverrides: [override] },
          { ...card, name: 'Widget', namingOverrides: [override] },
        ],
      };

      expect(pythonWriter.inspect(renamed).shapes.map(({ description }) => description)).toEqual([
        'model SharedName: a module name another model has',
      ]);
    });
  });
});
