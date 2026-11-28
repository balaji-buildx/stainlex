import { fileURLToPath } from 'node:url';

import type { ISdkModel } from '@stainlex/sdk-model';
import { beforeAll, describe, expect, it } from 'vitest';

import { buildFixtureModel } from '../../test/fixture-model.js';
import { createTestTypesServices } from './python-fixture.spec-support.js';

/**
 * The writer's sub-resource fixture: A's non-standalone shape, nested one level further as A's
 * `beta.messages.batches`, I's standalone shape and I's models-only `ilgs.v1`.
 */
const subresourcesFixtureDirectory = fileURLToPath(
  new URL('../../../../../test/fixtures/target-python/subresources/', import.meta.url),
);

describe('PythonLayoutService: sub-resources (M5a task 475)', () => {
  const { pythonLayoutService } = createTestTypesServices();
  let model: ISdkModel;

  beforeAll(async () => {
    model = await buildFixtureModel(subresourcesFixtureDirectory, ['python']);
  });

  it('lists every written resource depth first, a parent with sub-resources as a package (I resources/classifications/@12b6674)', () => {
    const locations = pythonLayoutService
      .listWrittenResources(model)
      .map(({ names, className, propertyPath, filePath, modulePath, subresources }) => ({
        names,
        className,
        propertyPath,
        filePath,
        modulePath,
        subresources: subresources.map(({ names: childNames }) => childNames.join('.')),
      }));

    expect(locations).toEqual([
      {
        names: ['accounts'],
        className: 'AccountsResource',
        propertyPath: ['accounts'],
        filePath: 'src/acme/resources/accounts/accounts.py',
        modulePath: ['resources', 'accounts', 'accounts'],
        subresources: ['accounts.cards'],
      },
      {
        names: ['accounts', 'cards'],
        className: 'CardsResource',
        propertyPath: ['accounts', 'cards'],
        filePath: 'src/acme/resources/accounts/cards/cards.py',
        modulePath: ['resources', 'accounts', 'cards', 'cards'],
        subresources: ['accounts.cards.limits'],
      },
      {
        names: ['accounts', 'cards', 'limits'],
        className: 'LimitsResource',
        propertyPath: ['accounts', 'cards', 'limits'],
        filePath: 'src/acme/resources/accounts/cards/limits.py',
        modulePath: ['resources', 'accounts', 'cards', 'limits'],
        subresources: [],
      },
      {
        names: ['classifications'],
        className: 'ClassificationsResource',
        propertyPath: ['classifications'],
        filePath: 'src/acme/resources/classifications/classifications.py',
        modulePath: ['resources', 'classifications', 'classifications'],
        subresources: ['classifications.universal'],
      },
      {
        names: ['classifications', 'universal'],
        className: 'UniversalResource',
        propertyPath: ['classifications', 'universal'],
        filePath: 'src/acme/resources/classifications/universal.py',
        modulePath: ['resources', 'classifications', 'universal'],
        subresources: [],
      },
    ]);
  });

  it('leaves out a resource whose tree only declares models, as I leaves out ilgs (I _client.py:34@12b6674)', () => {
    const names = pythonLayoutService.listWrittenResources(model).map((location) => location.names);

    expect(names.some(([top]) => top === 'catalog')).toBe(false);
  });

  it("puts a standalone sub-resource's types in a package of its whole path and another's in its parent's (I types/classifications/universal/, A types/messages/)", () => {
    const typesDirectories = pythonLayoutService
      .listWrittenResources(model)
      .map(({ names, typesDirectory }) => [names.join('.'), typesDirectory.join('/')]);
    const modulePaths = model.models.map((definition) => [
      definition.name,
      pythonLayoutService.toModelModulePath(definition, model.casing).join('/'),
    ]);

    expect(typesDirectories).toEqual([
      ['accounts', 'types'],
      ['accounts.cards', 'types/accounts'],
      ['accounts.cards.limits', 'types/accounts/cards'],
      ['classifications', 'types'],
      ['classifications.universal', 'types/classifications/universal'],
    ]);
    expect(modulePaths).toEqual([
      ['Account', 'types/account'],
      ['Card', 'types/accounts/card'],
      ['Limit', 'types/accounts/cards/limit'],
      ['Classification', 'types/classifications/universal/classification'],
      ['Entry', 'types/catalog/v1/entry'],
    ]);
  });
});
