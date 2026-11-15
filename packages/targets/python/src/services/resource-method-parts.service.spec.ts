import type { IMethodModel, ISdkModel } from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';
import { beforeAll, describe, expect, it } from 'vitest';

import type { IPythonResourceLocation } from '../interfaces/i-python-resource-location.js';
import { buildConformanceFixtureModel } from '../../test/fixture-model.js';
import {
  createTestResourceFileService,
  createTestTypesServices,
  withPythonPackage,
} from './python-fixture.spec-support.js';

const resourceFileService = createTestResourceFileService();
const { modelFileService, pythonLayoutService } = createTestTypesServices();

/**
 * The `items` resource of a model with only its `count_default` method, whose `limit` parameter
 * carries `x-stainless-useDefault`, its parameters changed by `change`.
 *
 * @param model - the `serialisation` fixture's model.
 * @param change - maps the method.
 * @returns the resource to write.
 */
function requireCountDefault(
  model: ISdkModel,
  change: (method: IMethodModel) => IMethodModel,
): IPythonResourceLocation {
  const location = pythonLayoutService
    .listWrittenResources(model)
    .find(({ resource }) => resource.name === 'items');
  if (location === undefined) {
    throw new Error('no resource items');
  }
  return {
    ...location,
    resource: {
      ...location.resource,
      methods: location.resource.methods.filter(({ name }) => name === 'count_default').map(change),
    },
  };
}

/**
 * Says why writing a resource throws, or `written`.
 *
 * @param model - the SDK model.
 * @param location - the resource to write.
 * @returns the refusal's subject and reason, or `written`.
 */
function describeRefusal(model: ISdkModel, location: IPythonResourceLocation): string {
  try {
    resourceFileService.buildResourceFile(model, location, modelFileService.mapModelsByName(model));
  } catch (error) {
    if (error instanceof UnwritableSdkModelException) {
      return `${error.subject}: ${error.reason}`;
    }
    throw error;
  }
  return 'written';
}

describe('ResourceMethodPartsService: a default sent by x-stainless-useDefault (M5a task 425)', () => {
  let serialisation: ISdkModel;

  beforeAll(async () => {
    serialisation = withPythonPackage(await buildConformanceFixtureModel('serialisation'), 'acme');
  });

  it('refuses a parameter whose usable default the SDK would send, which no pinned Python SDK shows', () => {
    expect(
      describeRefusal(
        serialisation,
        requireCountDefault(serialisation, (method) => method),
      ),
    ).toBe(
      'method count_default: parameter limit: a default sent by x-stainless-useDefault, which no pinned Python SDK shows',
    );
  });

  it('writes a parameter with the flag but no usable default as a plain one, as the TypeScript writer does', () => {
    const withoutDefault = requireCountDefault(serialisation, (method) => ({
      ...method,
      parameters: method.parameters.map((parameter) => ({ ...parameter, defaultValue: null })),
    }));

    expect(
      withoutDefault.resource.methods[0]?.parameters.some(({ isDefaultSent }) => isDefaultSent),
    ).toBe(true);
    expect(describeRefusal(serialisation, withoutDefault)).toBe('written');
  });
});
