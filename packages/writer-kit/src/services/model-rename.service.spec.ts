import { fileURLToPath } from 'node:url';

import {
  type IMethodModel,
  type INestedTypeNameModel,
  type IResourceModel,
  type ISdkModel,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { beforeAll, describe, expect, it } from 'vitest';

import { buildFixtureModel } from '../../test/fixture-model.js';
import { ModelRenameService } from './model-rename.service.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/readme/', import.meta.url),
);
const modelRenameService = new ModelRenameService();
let model: ISdkModel;

beforeAll(async () => {
  model = await buildFixtureModel(fixtureDirectory, ['typescript']);
});

/** Every method of the SDK, at every depth, then the client's own. */
function listMethods(sdk: ISdkModel): IMethodModel[] {
  const fromResource = (resource: IResourceModel): IMethodModel[] => [
    ...resource.methods,
    ...resource.subresources.flatMap(fromResource),
  ];
  return [...sdk.resources.flatMap(fromResource), ...sdk.client.methods];
}

/** The nested names a type holds, at every depth. */
function listNestedNames(type: TypeReference | null): INestedTypeNameModel[] {
  if (type === null) {
    return [];
  }
  switch (type.kind) {
    case TypeReferenceKind.object:
      return [
        ...(type.nestedName === null ? [] : [type.nestedName]),
        ...type.properties.flatMap((property) => listNestedNames(property.type)),
      ];
    case TypeReferenceKind.array:
      return listNestedNames(type.items);
    case TypeReferenceKind.union:
      return type.variants.flatMap((variant) => listNestedNames(variant.type));
    case TypeReferenceKind.model:
    case TypeReferenceKind.enum:
    case TypeReferenceKind.primitive:
    case TypeReferenceKind.constant:
      return [];
  }
}

/** The inferred names of the SDK's methods: params, response, and each nested name's parts. */
function listInferredNames(sdk: ISdkModel): string[] {
  return listMethods(sdk).flatMap((method) => [
    method.paramsTypeName ?? '',
    method.responseTypeName ?? '',
    ...[method.responseType, ...method.parameters.map(({ type }) => type)]
      .flatMap(listNestedNames)
      .flatMap(({ parentNames, name, pathNames }) => [...parentNames, name, ...pathNames]),
  ]);
}

describe('ModelRenameService', () => {
  it('the fixture has inferred names to rename (guard)', () => {
    expect(listInferredNames(model).filter((name) => name !== '').length).toBeGreaterThan(0);
  });

  it('renameModels renames declared models and leaves every inferred name as it is', () => {
    const renames = new Map(model.models.map(({ name }): [string, string] => [name, `${name}2`]));
    const renamed = modelRenameService.renameModels(model, renames);

    expect(renamed.models.map(({ name }) => name)).toEqual(
      model.models.map(({ name }) => `${name}2`),
    );
    expect(listMethods(renamed).map(({ paramsTypeName }) => paramsTypeName)).toEqual(
      listMethods(model).map(({ paramsTypeName }) => paramsTypeName),
    );
    expect(listMethods(renamed).map(({ responseTypeName }) => responseTypeName)).toEqual(
      listMethods(model).map(({ responseTypeName }) => responseTypeName),
    );
  });

  it('respellTypeNames respells the declared models and every inferred name: params, response and each nested name part (481-T)', () => {
    const respelled = modelRenameService.respellTypeNames(model, (name) => `${name}Z`);
    const toRespelled = (name: string): string => (name === '' ? '' : `${name}Z`);

    expect(respelled.models.map(({ name }) => name)).toEqual(
      model.models.map(({ name }) => `${name}Z`),
    );
    expect(listInferredNames(respelled)).toEqual(listInferredNames(model).map(toRespelled));
  });

  it('respellTypeNames with a respelling that keeps every name writes an equal model', () => {
    expect(modelRenameService.respellTypeNames(model, (name) => name)).toEqual(model);
  });
});
