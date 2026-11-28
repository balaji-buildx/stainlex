import { DiagnosticSeverity } from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import { ParameterLocation } from '../enums/parameter-location.enum.js';
import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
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

describe('loader-resolved $refs outside components (F1)', () => {
  /**
   * A spec whose `/other` path holds a query parameter, a request body and a success response, and
   * whose bound operations take them, and a nested schema, by `$ref`.
   */
  function referencingSpec(parameter: string, body: string, response: string): string {
    return [
      'openapi: 3.0.3',
      'info: { title: Acme, version: 1.0.0 }',
      'paths:',
      '  /items/{item_id}:',
      '    get:',
      '      parameters:',
      '        - { name: item_id, in: path, required: true, schema: { type: string } }',
      `        - { $ref: '${parameter}' }`,
      `      responses: { '200': { $ref: '${response}' } }`,
      '  /items:',
      '    post:',
      `      requestBody: { $ref: '${body}' }`,
      createOk,
      '  /templated/{id}:',
      '    get:',
      '      parameters: [{ name: id, in: path, required: true }]',
      "      responses: { '200': { description: OK } }",
      '  /other:',
      '    get:',
      '      parameters: [{ name: limit, in: query, schema: { type: integer } }]',
      "      responses: { '200': { description: OK, content: { application/json: { schema: { type: integer } } } } }",
      '    post:',
      '      requestBody:',
      '        content: { application/json: { schema: { type: object, properties: { name: { type: string } } } } }',
      createOk,
      'components:',
      '  schemas:',
      '    A: { type: object, properties: { b: { type: boolean } } }',
      '    B: { type: object, description: not a response, properties: { c: { type: string } } }',
      '',
    ].join('\n');
  }

  const otherParameter = '#/paths/~1other/get/parameters/0';
  const otherBody = '#/paths/~1other/post/requestBody';
  const otherResponse = '#/paths/~1other/get/responses/200';

  it('a parameter, request body and success response $ref into paths are followed', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      referencingSpec(otherParameter, otherBody, otherResponse),
      itemsConfig,
    );

    const retrieve = findMethod(model, 'retrieve');
    const create = findMethod(model, 'create');
    expect(retrieve?.parameters.map(({ wireName, location }) => [wireName, location])).toEqual([
      ['item_id', ParameterLocation.path],
      ['limit', ParameterLocation.query],
    ]);
    expect(retrieve?.parameters[1]?.specPointer).toBe('/paths/~1other/get/parameters/0');
    expect(retrieve?.responseType).toMatchObject({ primitive: PrimitiveKind.integer });
    expect(create?.parameters.map(({ wireName, location }) => [wireName, location])).toEqual([
      ['name', ParameterLocation.body],
    ]);
    expect([retrieve?.unmodelledShapes, create?.unmodelledShapes]).toEqual([[], []]);
    expect(diagnostics.filter(({ severity }) => severity === DiagnosticSeverity.error)).toEqual([]);
  });

  it('a schema $ref to #/components/schemas/A/properties/b, in a response reached through paths, is followed', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      referencingSpec(otherParameter, otherBody, otherResponse).replace(
        'application/json: { schema: { type: integer } }',
        "application/json: { schema: { $ref: '#/components/schemas/A/properties/b' } }",
      ),
      itemsConfig,
    );

    expect(findMethod(model, 'retrieve')?.responseType).toMatchObject({
      primitive: PrimitiveKind.boolean,
    });
    expect(diagnostics.filter(({ severity }) => severity === DiagnosticSeverity.error)).toEqual([]);
  });

  it('a $ref into a templated path is followed, and its findings sit at the decoded pointer', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      referencingSpec('#/paths/~1templated~1%7Bid%7D/get/parameters/0', otherBody, otherResponse),
      itemsConfig,
    );

    const followed = findMethod(model, 'retrieve')?.parameters[1];
    expect(followed?.wireName).toBe('id');
    expect(followed?.specPointer).toBe('/paths/~1templated~1{id}/get/parameters/0');
    expect(diagnostics.find(({ code }) => code === 'Parameter/MissingSchema')).toMatchObject({
      location: { spec: { jsonPointer: '/paths/~1templated~1{id}/get/parameters/0' } },
    });
  });

  it('a $ref to the wrong kind of node is OAS/ReferenceNotFound, not read as that kind', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      referencingSpec(
        '#/components/schemas/A',
        '#/components/schemas/A/properties/b',
        '#/components/schemas/B',
      ),
      itemsConfig,
    );

    const wrongKind = diagnostics.filter(({ code }) => code === 'OAS/ReferenceNotFound');
    expect(wrongKind.map(({ message }) => message).sort()).toEqual([
      "The reference '#/components/schemas/A' points at nothing, or at the wrong kind of node, in this spec.",
      "The reference '#/components/schemas/A/properties/b' points at nothing, or at the wrong kind of node, in this spec.",
      "The reference '#/components/schemas/B' points at nothing, or at the wrong kind of node, in this spec.",
    ]);
  });

  it('a dangling $ref is OAS/ReferenceNotFound and nothing is left unmodelled', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      referencingSpec(
        '#/components/parameters/Nope',
        '#/components/requestBodies/Nope',
        '#/components/responses/Nope',
      ),
      itemsConfig,
    );

    const notFound = diagnostics.filter(({ code }) => code === 'OAS/ReferenceNotFound');
    expect(notFound.map(({ message }) => message).sort()).toEqual([
      "The reference '#/components/parameters/Nope' points at nothing, or at the wrong kind of node, in this spec.",
      "The reference '#/components/requestBodies/Nope' points at nothing, or at the wrong kind of node, in this spec.",
      "The reference '#/components/responses/Nope' points at nothing, or at the wrong kind of node, in this spec.",
    ]);
    expect([
      findMethod(model, 'retrieve')?.unmodelledShapes,
      findMethod(model, 'create')?.unmodelledShapes,
    ]).toEqual([[], []]);
  });

  it('a parameter $ref loop is Schema/DirectlyReferencesSelf or Schema/RecursiveMustBeModel', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      referencingSpec(
        '#/components/parameters/Selfish',
        '#/components/requestBodies/Ping',
        otherResponse,
      ).replace(
        'components:\n',
        [
          'components:',
          '  parameters:',
          "    Selfish: { $ref: '#/components/parameters/Selfish' }",
          '  requestBodies:',
          "    Ping: { $ref: '#/components/requestBodies/Pong' }",
          "    Pong: { $ref: '#/components/requestBodies/Ping' }",
          '',
        ].join('\n'),
      ),
      itemsConfig,
    );

    expect(
      diagnostics
        .filter(({ code }) => code.startsWith('Schema/'))
        .map(({ code, message }) => [code, message])
        .sort(),
    ).toEqual([
      [
        'Schema/DirectlyReferencesSelf',
        '#/components/parameters/Selfish is a $ref to itself, so it is ignored.',
      ],
      [
        'Schema/RecursiveMustBeModel',
        '#/components/requestBodies/Ping refers back to itself through its own $refs, so it is ignored.',
      ],
    ]);
  });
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

  it('a parameter with no schema is Parameter/MissingSchema, naming it with a space (M6 task 596)', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      itemsSpec(
        [
          '      parameters:',
          '        - { name: item_id, in: path, required: true, schema: { type: string } }',
          '        - { name: filter, in: query }',
          okResponse,
        ].join('\n'),
        createOk,
      ),
      itemsConfig,
    );

    expect(diagnostics.find(({ code }) => code === 'Parameter/MissingSchema')?.message).toBe(
      'Parameter filter has no schema, so it is typed string.',
    );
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

  it('a requestBody on a GET is Method/RequestBodyNotSupported at the operation, and the method keeps no body (T14)', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      itemsSpec(
        [
          pathParameter,
          '      requestBody:',
          '        required: true',
          '        content:',
          '          application/json:',
          '            schema: { type: object, required: [name], properties: { name: { type: string } } }',
          okResponse,
        ].join('\n'),
        createOk,
      ),
      itemsConfig,
    );

    expect(
      diagnostics.filter(({ code }) => code === 'Method/RequestBodyNotSupported'),
    ).toMatchObject([
      {
        severity: DiagnosticSeverity.warning,
        location: { spec: { jsonPointer: '/paths/~1items~1{item_id}/get' } },
      },
    ]);
    expect(findMethod(model, 'retrieve')).toMatchObject({
      parameters: [{ wireName: 'item_id' }],
      requestMediaType: null,
      requestMediaTypes: [],
    });
  });

  it('a type: string body with properties and additionalProperties raises Schema/KeywordIgnoredForType at each keyword (T18, I1)', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      itemsSpec(
        [pathParameter, okResponse].join('\n'),
        [
          '      requestBody:',
          '        content:',
          '          application/json:',
          '            schema:',
          '              type: string',
          '              properties: { email: { type: string } }',
          '              additionalProperties: false',
          createOk,
        ].join('\n'),
      ),
      itemsConfig,
    );

    expect(
      diagnostics
        .filter(({ code }) => code === 'Schema/KeywordIgnoredForType')
        .map(({ location }) => location.spec?.jsonPointer),
    ).toEqual([
      '/paths/~1items/post/requestBody/content/application~1json/schema/properties',
      '/paths/~1items/post/requestBody/content/application~1json/schema/additionalProperties',
    ]);
  });
});
