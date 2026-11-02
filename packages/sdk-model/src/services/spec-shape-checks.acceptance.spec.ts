import { DiagnosticSeverity } from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import { ParameterLocation } from '../enums/parameter-location.enum.js';
import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import { UnmodelledShapeKind } from '../enums/unmodelled-shape-kind.enum.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { ISdkModel } from '../interfaces/i-sdk-model.js';
import { buildInlineSdkModel } from './sdk-model-build.spec-support.js';

/** A config binding `get /items/{item_id}` and `post /items` of the inline specs below. */
const itemsConfig = [
  'organization: { name: acme }',
  'environments: { production: https://api.acme.example }',
  'resources:',
  '  items:',
  '    methods:',
  '      retrieve: get /items/{item_id}',
  '      create: post /items',
  'targets:',
  '  typescript: { package_name: acme }',
  '',
].join('\n');

/**
 * Writes a 3.0 spec with `get /items/{item_id}` and `post /items`.
 *
 * @param retrieve - the body of the `get` operation, indented six spaces.
 * @param create - the body of the `post` operation, indented six spaces.
 * @param components - the `components` block, indented two spaces, or nothing.
 */
function itemsSpec(retrieve: string, create: string, components = ''): string {
  return [
    'openapi: 3.0.3',
    'info: { title: Acme, version: 1.0.0 }',
    'paths:',
    '  /items/{item_id}:',
    '    get:',
    retrieve,
    '  /items:',
    '    post:',
    create,
    ...(components === '' ? [] : ['components:', components]),
    '',
  ].join('\n');
}

const pathParameter =
  '      parameters: [{ name: item_id, in: path, required: true, schema: { type: string } }]';
const okResponse = "      responses: { '200': { description: OK } }";
const createOk = "      responses: { '200': { description: OK } }";

/** Finds a method of `items` by name. */
function findMethod(model: ISdkModel, name: string): IMethodModel | undefined {
  return model.resources[0]?.methods.find((method) => method.name === name);
}

describe('P12 spec-shape checks (design §3C)', () => {
  it('in: body on a 3.0 parameter is Parameter/InvalidLocation, and the parameter is ignored', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      itemsSpec(
        [
          '      parameters:',
          '        - { name: item_id, in: path, required: true, schema: { type: string } }',
          '        - { name: payload, in: body, schema: { type: string } }',
          okResponse,
        ].join('\n'),
        createOk,
      ),
      itemsConfig,
    );

    expect(diagnostics.find(({ code }) => code === 'Parameter/InvalidLocation')).toMatchObject({
      severity: DiagnosticSeverity.warning,
      location: { spec: { jsonPointer: '/paths/~1items~1{item_id}/get/parameters/1' } },
    });
    expect(findMethod(model, 'retrieve')?.parameters.map(({ wireName }) => wireName)).toEqual([
      'item_id',
    ]);
  });

  it('a parameter with no in is Parameter/InvalidLocation; one with no name is Parameter/MissingName; both are ignored', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      itemsSpec(
        [
          '      parameters:',
          '        - { name: item_id, in: path, required: true, schema: { type: string } }',
          '        - { name: expand, schema: { type: string } }',
          '        - { in: query, schema: { type: string } }',
          okResponse,
        ].join('\n'),
        createOk,
      ),
      itemsConfig,
    );

    expect(diagnostics.map(({ code }) => code)).toEqual(
      expect.arrayContaining(['Parameter/InvalidLocation', 'Parameter/MissingName']),
    );
    expect(findMethod(model, 'retrieve')?.parameters.map(({ wireName }) => wireName)).toEqual([
      'item_id',
    ]);
  });

  it('a parameter with no schema is Parameter/MissingSchema and typed string', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      itemsSpec(
        [
          '      parameters:',
          '        - { name: item_id, in: path, required: true, schema: { type: string } }',
          '        - { name: expand, in: query }',
          okResponse,
        ].join('\n'),
        createOk,
      ),
      itemsConfig,
    );

    expect(diagnostics.find(({ code }) => code === 'Parameter/MissingSchema')).toMatchObject({
      severity: DiagnosticSeverity.warning,
      location: { spec: { jsonPointer: '/paths/~1items~1{item_id}/get/parameters/1' } },
    });
    const expand = findMethod(model, 'retrieve')?.parameters.find(
      ({ wireName }) => wireName === 'expand',
    );
    expect(expand?.type).toMatchObject({
      kind: TypeReferenceKind.primitive,
      primitive: PrimitiveKind.string,
    });
  });

  it('a requestBody with no or empty content is Method/RequestBodyWithoutContent', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      itemsSpec(
        [pathParameter, okResponse].join('\n'),
        ['      requestBody: { content: {} }', createOk].join('\n'),
      ),
      itemsConfig,
    );

    expect(
      diagnostics.find(({ code }) => code === 'Method/RequestBodyWithoutContent'),
    ).toMatchObject({
      severity: DiagnosticSeverity.error,
      location: { spec: { jsonPointer: '/paths/~1items/post/requestBody' } },
    });
  });

  it('a default-only response is Response/OnlyDefaultResponse', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      itemsSpec(
        [pathParameter, '      responses: { default: { description: Anything } }'].join('\n'),
        createOk,
      ),
      itemsConfig,
    );

    expect(diagnostics.find(({ code }) => code === 'Response/OnlyDefaultResponse')).toMatchObject({
      severity: DiagnosticSeverity.error,
      location: { spec: { jsonPointer: '/paths/~1items~1{item_id}/get/responses' } },
    });
  });

  it('a JSON success response with no schema is unknown, with Schema/TypeMissing', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      itemsSpec(
        [
          pathParameter,
          "      responses: { '200': { description: OK, content: { application/json: {} } } }",
        ].join('\n'),
        createOk,
      ),
      itemsConfig,
    );

    expect(diagnostics.find(({ code }) => code === 'Schema/TypeMissing')).toMatchObject({
      severity: DiagnosticSeverity.warning,
      location: {
        spec: {
          jsonPointer: '/paths/~1items~1{item_id}/get/responses/200/content/application~1json',
        },
      },
    });
    expect(findMethod(model, 'retrieve')?.responseType).toMatchObject({
      kind: TypeReferenceKind.primitive,
      primitive: PrimitiveKind.unknown,
    });
  });

  it('a +json response with parameters is read as JSON', async () => {
    const { model } = await buildInlineSdkModel(
      itemsSpec(
        [
          pathParameter,
          "      responses: { '200': { description: OK, content: { 'application/vnd.api+json; charset=UTF-8': { schema: { type: string } } } } }",
        ].join('\n'),
        createOk,
      ),
      itemsConfig,
    );

    expect(findMethod(model, 'retrieve')?.responseType).toMatchObject({
      kind: TypeReferenceKind.primitive,
      primitive: PrimitiveKind.string,
    });
  });
});

describe('component references (ruling S6)', () => {
  it('resolves $refs into components.parameters, requestBodies and responses', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      itemsSpec(
        [
          "      parameters: [{ $ref: '#/components/parameters/ItemId' }]",
          "      responses: { '200': { $ref: '#/components/responses/Item' } }",
        ].join('\n'),
        ["      requestBody: { $ref: '#/components/requestBodies/NewItem' }", createOk].join('\n'),
        [
          '  parameters:',
          '    ItemId: { name: item_id, in: path, required: true, schema: { type: string } }',
          '  requestBodies:',
          '    NewItem:',
          '      content:',
          '        application/json:',
          '          schema: { type: object, properties: { name: { type: string } } }',
          '  responses:',
          '    Item:',
          '      description: OK',
          '      content: { application/json: { schema: { type: integer } } }',
        ].join('\n'),
      ),
      itemsConfig,
    );

    const retrieve = findMethod(model, 'retrieve');
    const create = findMethod(model, 'create');
    expect(retrieve?.parameters.map(({ wireName, location }) => [wireName, location])).toEqual([
      ['item_id', ParameterLocation.path],
    ]);
    expect(retrieve?.parameters[0]?.specPointer).toBe('/components/parameters/ItemId');
    expect(retrieve?.responseType).toMatchObject({ primitive: PrimitiveKind.integer });
    expect(create?.parameters.map(({ wireName, location }) => [wireName, location])).toEqual([
      ['name', ParameterLocation.body],
    ]);
    expect([retrieve?.unmodelledShapes, create?.unmodelledShapes]).toEqual([[], []]);
    expect(diagnostics.filter(({ severity }) => severity === DiagnosticSeverity.error)).toEqual([]);
  });

  it('a Swagger 2 spec with a shared body builds, with no Parameter/InvalidLocation', async () => {
    const swagger = [
      'swagger: "2.0"',
      'info: { title: Acme, version: 1.0.0 }',
      'host: api.acme.example',
      'consumes: [application/json]',
      'produces: [application/json]',
      'paths:',
      '  /items:',
      '    post:',
      "      parameters: [{ $ref: '#/parameters/NewItem' }]",
      "      responses: { '200': { description: OK, schema: { type: string } } }",
      '  /items/{item_id}:',
      '    get:',
      '      parameters: [{ name: item_id, in: path, required: true, type: string }]',
      "      responses: { '200': { description: OK, schema: { type: string } } }",
      '    put:',
      '      parameters:',
      '        - { name: item_id, in: path, required: true, type: string }',
      "        - { $ref: '#/parameters/NewItem' }",
      "      responses: { '200': { description: OK, schema: { type: string } } }",
      'parameters:',
      '  NewItem:',
      '    name: body',
      '    in: body',
      '    required: true',
      '    schema: { type: object, properties: { name: { type: string } } }',
      '',
    ].join('\n');

    const { model, diagnostics } = await buildInlineSdkModel(swagger, itemsConfig);

    expect(diagnostics.map(({ code }) => code)).not.toContain('Parameter/InvalidLocation');
    expect(diagnostics.filter(({ severity }) => severity === DiagnosticSeverity.error)).toEqual([]);
    expect(findMethod(model, 'create')?.parameters.map(({ wireName }) => wireName)).toEqual([
      'name',
    ]);
    expect(findMethod(model, 'create')?.unmodelledShapes).toEqual([]);
  });
});

describe('references the SDK model cannot follow (fix round 1, Important 1)', () => {
  /** A spec whose second `get` parameter, `post` body and `get` success response are `$ref`s. */
  function referencingSpec(parameter: string, body: string, response: string): string {
    return itemsSpec(
      [
        '      parameters:',
        '        - { name: item_id, in: path, required: true, schema: { type: string } }',
        `        - { $ref: '${parameter}' }`,
        `      responses: { '200': { $ref: '${response}' } }`,
      ].join('\n'),
      [`      requestBody: { $ref: '${body}' }`, createOk].join('\n'),
      ['  schemas:', '    Item: { type: object, properties: { name: { type: string } } }'].join(
        '\n',
      ),
    );
  }

  it.each([
    [
      'a $ref into the wrong components section',
      '#/components/schemas/Item',
      '#/components/schemas/Item',
      '#/components/schemas/Item',
    ],
    [
      'a local $ref outside components',
      '#/paths/~1items~1{item_id}/get/parameters/0',
      '#/paths/~1items~1{item_id}/get/parameters/0',
      '#/paths/~1items~1{item_id}/get/responses/200',
    ],
  ])(
    'records %s for a parameter, a request body and a success response, never dropping them',
    async (_label, parameter, body, response) => {
      const { model } = await buildInlineSdkModel(
        referencingSpec(parameter, body, response),
        itemsConfig,
      );

      expect(findMethod(model, 'retrieve')?.unmodelledShapes).toEqual([
        {
          kind: UnmodelledShapeKind.unresolvedReference,
          specPointer: '/paths/~1items~1{item_id}/get/parameters/1',
        },
        {
          kind: UnmodelledShapeKind.unresolvedReference,
          specPointer: '/paths/~1items~1{item_id}/get/responses/200',
        },
      ]);
      expect(findMethod(model, 'create')?.unmodelledShapes).toEqual([
        {
          kind: UnmodelledShapeKind.unresolvedReference,
          specPointer: '/paths/~1items/post/requestBody',
        },
      ]);
    },
  );
});

describe('parameter shapes (fix round 1, m4 and m5)', () => {
  it('a parameter with content takes the schema of its media type, with no Parameter/MissingSchema', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      itemsSpec(
        [
          '      parameters:',
          '        - { name: item_id, in: path, required: true, schema: { type: string } }',
          '        - { name: filter, in: query, content: { application/json: { schema: { type: integer } } } }',
          okResponse,
        ].join('\n'),
        createOk,
      ),
      itemsConfig,
    );

    const filter = findMethod(model, 'retrieve')?.parameters.find(
      ({ wireName }) => wireName === 'filter',
    );
    expect(filter?.type).toMatchObject({ primitive: PrimitiveKind.integer });
    expect(diagnostics.map(({ code }) => code)).not.toContain('Parameter/MissingSchema');
  });

  it('a parameter with content but no schema there is Parameter/MissingSchema, saying so', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      itemsSpec(
        [
          '      parameters:',
          '        - { name: item_id, in: path, required: true, schema: { type: string } }',
          '        - { name: filter, in: query, content: { application/json: {} } }',
          okResponse,
        ].join('\n'),
        createOk,
      ),
      itemsConfig,
    );

    expect(diagnostics.find(({ code }) => code === 'Parameter/MissingSchema')?.message).toContain(
      'content has no schema',
    );
  });

  it('two parameters with no name are each Parameter/MissingName, at their own pointers', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      itemsSpec(
        [
          '      parameters:',
          '        - { name: item_id, in: path, required: true, schema: { type: string } }',
          '        - { in: query, schema: { type: string } }',
          '        - { in: query, schema: { type: integer } }',
          okResponse,
        ].join('\n'),
        createOk,
      ),
      itemsConfig,
    );

    expect(
      diagnostics
        .filter(({ code }) => code === 'Parameter/MissingName')
        .map(({ location }) => location.spec?.jsonPointer),
    ).toEqual([
      '/paths/~1items~1{item_id}/get/parameters/1',
      '/paths/~1items~1{item_id}/get/parameters/2',
    ]);
  });
});
