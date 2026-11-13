import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  HttpMethod,
  type IMethodModel,
  type IModelDefinition,
  type ISdkModel,
  ParameterLocation,
  PrimitiveKind,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { UnwritableShapeKind } from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildFixtureModel } from '../../test/fixture-model.js';
import { createTestPythonModule, skeletonFixtureDirectory } from './python-fixture.spec-support.js';

/** The full conformance `client-core` fixture, which the skeleton cannot write. */
const clientCoreDirectory = fileURLToPath(
  new URL('../../../../conformance/fixtures/client-core/', import.meta.url),
);

/** Lists the descriptions of the shapes the writer finds. */
function describeShapes(model: ISdkModel): string[] {
  return createTestPythonModule()
    .pythonWriter.inspect(model)
    .shapes.map(({ description }) => description);
}

/** The skeleton model with the cards resource's one method changed. */
function withMethod(model: ISdkModel, change: Partial<IMethodModel>): ISdkModel {
  const [cards] = model.resources;
  if (cards === undefined) {
    throw new Error('the skeleton fixture has a cards resource');
  }
  const methods = cards.methods.map((method) => ({ ...method, ...change }));
  return { ...model, resources: [{ ...cards, methods }] };
}

/** The skeleton model with its one model changed. */
function withModel(model: ISdkModel, change: Partial<IModelDefinition>): ISdkModel {
  return { ...model, models: model.models.map((definition) => ({ ...definition, ...change })) };
}

describe('PythonSkeletonScopeService', () => {
  let skeletonModel: ISdkModel;
  let clientCoreModel: ISdkModel;
  let scratchDirectory: string;

  beforeAll(async () => {
    skeletonModel = await buildFixtureModel(skeletonFixtureDirectory, ['python']);
    scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-python-scope-'));
    cpSync(clientCoreDirectory, scratchDirectory, { recursive: true });
    const configPath = join(scratchDirectory, 'stainless.yml');
    writeFileSync(
      configPath,
      readFileSync(configPath, 'utf8').replace(
        /targets:\n/,
        'targets:\n  python: { package_name: acme }\n',
      ),
    );
    clientCoreModel = await buildFixtureModel(scratchDirectory, ['python']);
  });

  afterAll(() => {
    rmSync(scratchDirectory, { recursive: true, force: true });
  });

  it('refuses everything of the full client-core fixture the skeleton does not write', () => {
    const shapes = createTestPythonModule().pythonWriter.inspect(clientCoreModel).shapes;

    expect(shapes.every(({ kind }) => kind === UnwritableShapeKind.outsideSkeleton)).toBe(true);
    expect(shapes.every(({ owner }) => owner === 'F22 (M5)')).toBe(true);
    expect(shapes.map(({ description }) => description)).toEqual(
      expect.arrayContaining([
        'the client: more or fewer than one environment',
        'the client: server variables',
        'the client: other than one credential option for one security scheme',
        'the client: an idempotency header',
        'client option acme_version: not a credential',
        'client option acme_version: a default value',
        'client option region: a server variable',
        'resource cards: default headers',
        'method cards.list: a response that is not a declared model',
        'method cards.export: request defaults',
      ]),
    );
  });

  it('locates a client setting at its config key and a method at its spec node', () => {
    const shapes = createTestPythonModule().pythonWriter.inspect(clientCoreModel).shapes;
    const idempotency = shapes.find(({ description }) =>
      description.endsWith('idempotency header'),
    );
    const list = shapes.find(({ description }) => description.startsWith('method cards.list'));

    expect(idempotency).toMatchObject({
      configKeyPath: 'client_settings.idempotency',
      specPointer: null,
    });
    expect(list?.specPointer).toBe('/paths/~1cards/get');
    expect(list?.configKeyPath).toBeNull();
  });

  it('refuses a model without a package name, alone, at targets.python', () => {
    const shapes = createTestPythonModule().pythonWriter.inspect({
      ...skeletonModel,
      pythonTarget: { target: 'python' },
    }).shapes;

    expect(shapes).toEqual([
      expect.objectContaining({
        description: 'the package: targets.python.package_name is not set',
        configKeyPath: 'targets.python',
      }),
    ]);
  });

  it('refuses a package name Python cannot import as it is', () => {
    expect(
      describeShapes({
        ...skeletonModel,
        pythonTarget: { target: 'python', packageName: 'acme-sdk' },
      }),
    ).toEqual(['package acme-sdk: a name that is no snake_case Python identifier']);
  });

  it('refuses a verb the resource base does not bind, an alias or a keyword name; writes the bound verbs (task 410)', () => {
    expect(describeShapes(withMethod(skeletonModel, { httpMethod: HttpMethod.head }))).toEqual([
      'method cards.retrieve: the HTTP verb head, which the resource base does not bind',
    ]);
    expect(describeShapes(withMethod(skeletonModel, { httpMethod: HttpMethod.delete }))).toEqual(
      [],
    );
    expect(describeShapes(withMethod(skeletonModel, { aliasOf: 'get' }))).toEqual([
      'method cards.retrieve: an alias',
    ]);
    expect(describeShapes(withMethod(skeletonModel, { name: 'import' }))).toEqual([
      'method cards.import: a name that is no snake_case Python identifier',
    ]);
  });

  it('no longer refuses "parameters other than string path parameters" (task 410): the method and params writers are run instead', () => {
    const [retrieve] = skeletonModel.resources[0]?.methods ?? [];
    const [cardId] = retrieve?.parameters ?? [];
    if (cardId === undefined) {
      throw new Error('cards.retrieve has a card_id parameter');
    }
    const traceHeader = {
      ...cardId,
      name: 'x_trace',
      wireName: 'X-Trace',
      location: ParameterLocation.header,
      isPositional: false,
    };

    expect(
      describeShapes(withMethod(skeletonModel, { parameters: [{ ...cardId, name: 'class' }] })),
    ).toEqual([
      'method cards.retrieve: parameter card_id: a name that is no snake_case Python identifier',
    ]);
    expect(
      describeShapes(withMethod(skeletonModel, { parameters: [cardId, traceHeader] })),
    ).toEqual(['method cards.retrieve: parameter X-Trace: a header parameter']);
    expect(
      describeShapes(
        withMethod(skeletonModel, {
          parameters: [
            cardId,
            { ...traceHeader, wireName: 'trace', name: 'trace', location: ParameterLocation.query },
          ],
          paramsTypeName: 'CardRetrieveParams',
        }),
      ),
    ).toEqual([]);
    expect(
      describeShapes(
        withMethod(skeletonModel, { paramsTypeName: 'CardRetrieveParams', isBodySpread: true }),
      ),
    ).toEqual(['method cards.retrieve: a body spread over its variants']);
  });

  it('no longer refuses a nullable, camelCase or excluded field, which task 409 writes; still refuses what no SDK shows', () => {
    const [card] = skeletonModel.models;
    const [id] = card?.properties ?? [];
    if (id === undefined) {
      throw new Error('Card has an id field');
    }
    const nullableId = {
      ...id,
      wireName: 'cardId',
      type: {
        kind: TypeReferenceKind.primitive,
        primitive: PrimitiveKind.string,
        format: null,
        constraints: null,
        isNullable: true,
        isRecursionCut: false,
      },
    } as const;
    const excludedId = { ...id, excludedTargets: ['python'] };
    const dateId = { ...id, type: { ...nullableId.type, isNullable: false, format: 'date' } };

    expect(describeShapes(withModel(skeletonModel, { properties: [nullableId] }))).toEqual([]);
    expect(describeShapes(withModel(skeletonModel, { properties: [excludedId] }))).toEqual([]);
    expect(describeShapes(withModel(skeletonModel, { properties: [dateId] }))).toEqual([
      'model Card: a string of the date format',
    ]);
    expect(
      describeShapes(withModel(skeletonModel, { additionalProperties: nullableId.type })),
    ).toEqual(['model Card: additional properties']);
  });

  it('refuses an optional credential and a second environment', () => {
    const [apiKey] = skeletonModel.client.options;
    const [production] = skeletonModel.client.environments;
    if (apiKey === undefined || production === undefined) {
      throw new Error('the skeleton fixture has an api_key option and one environment');
    }

    expect(
      describeShapes({
        ...skeletonModel,
        client: {
          ...skeletonModel.client,
          options: [{ ...apiKey, isRequired: false }],
          environments: [production, { name: 'sandbox', baseUrl: 'https://sandbox.invalid' }],
        },
      }),
    ).toEqual([
      'the client: more or fewer than one environment',
      'client option api_key: optional',
    ]);
  });

  it('warns once per behaviour the skeleton always leaves out, with its owner (ON-25)', () => {
    const { warnings } = createTestPythonModule().pythonWriter.inspect(skeletonModel);

    expect(warnings).toEqual(
      [
        'the default Content-Type and User-Agent headers',
        'the X-Stainless platform, retry-count and read-timeout headers',
        'the async client',
        'with_options, the copy of the client with changed options',
        'the with_raw_response and with_streaming_response wrappers',
        'the base-URL environment variable',
        'the docstrings of the models, the params and their fields',
      ].map((behaviour) => ({
        code: 'Unsupported/BehaviourNotWritten',
        specPointer: null,
        description: `it does not write ${behaviour} yet (F22 (M5))`,
      })),
    );
  });

  it('warns of the omitted behaviours even beside a refused shape', () => {
    const { shapes, warnings } = createTestPythonModule().pythonWriter.inspect({
      ...skeletonModel,
      pythonTarget: { target: 'python' },
    });

    expect(shapes).toHaveLength(1);
    expect(warnings).toHaveLength(7);
  });
});
