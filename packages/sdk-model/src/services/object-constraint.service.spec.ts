import { describe, expect, it } from 'vitest';

import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { IModelDefinition } from '../interfaces/i-model-definition.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import { buildInlineSdkModel, type IInlineBuild } from './sdk-model-build.spec-support.js';

/** The `info` block every spec here shares. */
const specHeader = ['openapi: 3.0.3', 'info: { title: Keywords API, version: 1.0.0 }'];

/** A config of one resource whose `create` posts to `/things`, declaring `models` when given. */
function buildConfig(models = ''): string {
  return [
    'organization: { name: acme }',
    'environments: { production: https://api.acme.example }',
    'targets:',
    '  typescript: { package_name: acme }',
    'resources:',
    '  things:',
    ...(models === '' ? [] : [`    models: { ${models} }`]),
    '    methods:',
    '      create: post /things',
    '',
  ].join('\n');
}

/** A spec whose `POST /things` body is `bodySchema`, with `components` after it. */
function buildSpec(bodySchema: string, components: readonly string[]): string {
  return [
    ...specHeader,
    'paths:',
    '  /things:',
    '    post:',
    '      requestBody:',
    '        required: true',
    '        content:',
    `          application/json: { schema: ${bodySchema} }`,
    "      responses: { '204': { description: Done. } }",
    'components:',
    '  schemas:',
    ...components,
  ].join('\n');
}

/** Finds `things.create`. */
function findCreate(build: IInlineBuild): IMethodModel {
  const method = build.model.resources[0]?.methods.find(({ name }) => name === 'create');
  if (method === undefined) {
    throw new Error('things.create was not built');
  }
  return method;
}

/** Finds a declared model by name. */
function findModel(build: IInlineBuild, name: string): IModelDefinition {
  const model = build.model.models.find((candidate) => candidate.name === name);
  if (model === undefined) {
    throw new Error(`${name} was not built`);
  }
  return model;
}

/** Lists the property names of an object type, or none for any other type. */
function listPropertyNames(type: TypeReference | undefined): readonly string[] {
  return type?.kind === TypeReferenceKind.object
    ? type.properties.map(({ wireName }) => wireName)
    : [];
}

/** The components of a `Thing` whose `id` is read-only three ways. */
const readOnlyComponents = [
  '    Thing:',
  '      type: object',
  '      required: [id, name]',
  '      properties:',
  "        id: { allOf: [{ $ref: '#/components/schemas/ThingId' }, { readOnly: true, type: string }] }",
  "        version: { $ref: '#/components/schemas/Version' }",
  '        name: { type: string }',
  '        child:',
  '          type: object',
  '          properties:',
  "            key: { $ref: '#/components/schemas/Version' }",
  '            note: { type: string }',
  '    ThingId: { type: string, pattern: "^[0-9a-f]{32}$" }',
  '    Version: { type: string, readOnly: true }',
];

describe('readOnly through $ref and allOf (T3, F19)', () => {
  it('leaves a readOnly property behind an allOf entry or a $ref out of a request body, at every depth', async () => {
    const build = await buildInlineSdkModel(
      buildSpec("{ $ref: '#/components/schemas/Thing' }", readOnlyComponents),
      buildConfig(),
    );
    const create = findCreate(build);

    expect(create.parameters.map(({ wireName }) => wireName)).toEqual(['name', 'child']);
    const child = create.parameters.find(({ wireName }) => wireName === 'child');
    expect(listPropertyNames(child?.type)).toEqual(['note']);
  });

  it('keeps them in a declared model, marked isReadOnly, and marks no other property', async () => {
    const build = await buildInlineSdkModel(
      buildSpec("{ $ref: '#/components/schemas/Thing' }", readOnlyComponents),
      buildConfig('thing: Thing'),
    );
    const thing = findModel(build, 'Thing');

    expect(thing.properties.map(({ wireName, isReadOnly }) => [wireName, isReadOnly])).toEqual([
      ['id', true],
      ['version', true],
      ['name', false],
      ['child', false],
    ]);
  });
});
