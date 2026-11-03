import { DiagnosticSeverity } from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import { buildInlineSdkModel, type IInlineBuild } from './sdk-model-build.spec-support.js';

/**
 * A spec whose request body, response and declared model each mark properties `readOnly` and
 * `writeOnly`, at the top and inside a nested inline object.
 */
const specYaml = [
  'openapi: 3.0.3',
  'info: { title: Presence API, version: 1.0.0 }',
  'paths:',
  '  /accounts:',
  '    post:',
  '      requestBody:',
  '        required: true',
  '        content:',
  '          application/json:',
  '            schema:',
  '              type: object',
  '              required: [name]',
  '              properties:',
  '                name: { type: string }',
  '                created_at: { type: string, readOnly: true }',
  '                password: { type: string, writeOnly: true }',
  '                profile:',
  '                  type: object',
  '                  properties:',
  '                    id: { type: string, readOnly: true }',
  '                    note: { type: string }',
  '      responses:',
  "        '200':",
  '          description: The account.',
  '          content:',
  '            application/json:',
  '              schema:',
  '                type: object',
  '                properties:',
  '                  name: { type: string }',
  '                  created_at: { type: string, readOnly: true }',
  '                  password: { type: string, writeOnly: true }',
  '                  profile:',
  '                    type: object',
  '                    properties:',
  '                      pin: { type: string, writeOnly: true }',
  '                      note: { type: string }',
  '  /accounts/{id}:',
  '    get:',
  '      parameters:',
  '        - { name: id, in: path, required: true, schema: { type: string } }',
  '      responses:',
  "        '200':",
  '          description: The stored account.',
  '          content:',
  "            application/json: { schema: { $ref: '#/components/schemas/Account' } }",
  'components:',
  '  schemas:',
  '    Account:',
  '      type: object',
  '      properties:',
  '        id: { type: string, readOnly: true }',
  '        password: { type: string, writeOnly: true }',
].join('\n');

const config = [
  'organization: { name: acme }',
  'environments: { production: https://api.acme.example }',
  'targets:',
  '  typescript: { package_name: acme }',
  'resources:',
  '  accounts:',
  '    models: { account: Account }',
  '    methods:',
  '      create: post /accounts',
  '      retrieve: get /accounts/{id}',
  '',
].join('\n');

/** Finds a method of `accounts` by name. */
function findMethod(build: IInlineBuild, name: string): IMethodModel {
  const method = build.model.resources[0]?.methods.find((candidate) => candidate.name === name);
  if (method === undefined) {
    throw new Error(`accounts.${name} was not built`);
  }
  return method;
}

/** Lists the property names of an object type, or none for any other type. */
function listPropertyNames(type: TypeReference | null | undefined): readonly string[] {
  return type?.kind === TypeReferenceKind.object
    ? type.properties.map(({ wireName }) => wireName)
    : [];
}

describe('readOnly and writeOnly properties (F19, ruling F-d)', () => {
  it('leaves readOnly properties out of the params, at every depth, and keeps writeOnly ones', async () => {
    const build = await buildInlineSdkModel(specYaml, config);
    const create = findMethod(build, 'create');

    expect(create.parameters.map(({ wireName }) => wireName)).toEqual([
      'name',
      'password',
      'profile',
    ]);
    const profile = create.parameters.find(({ wireName }) => wireName === 'profile');
    expect(listPropertyNames(profile?.type)).toEqual(['note']);
  });

  it('leaves writeOnly properties out of the response type, at every depth, and keeps readOnly ones', async () => {
    const build = await buildInlineSdkModel(specYaml, config);
    const { responseType } = findMethod(build, 'create');

    expect(listPropertyNames(responseType)).toEqual(['name', 'created_at', 'profile']);
    const profile =
      responseType?.kind === TypeReferenceKind.object
        ? responseType.properties.find(({ wireName }) => wireName === 'profile')
        : undefined;
    expect(listPropertyNames(profile?.type)).toEqual(['note']);
  });

  it('keeps both in a declared model, which serves requests and responses alike, with no finding', async () => {
    const build = await buildInlineSdkModel(specYaml, config);
    const account = build.model.models.find(({ name }) => name === 'Account');

    expect(account?.properties.map(({ wireName }) => wireName)).toEqual(['id', 'password']);
    expect(
      build.diagnostics.filter(({ severity }) => severity !== DiagnosticSeverity.note),
    ).toEqual([]);
  });
});

/** A spec whose `POST /accounts` body composes the declared model `Base` beside its own `id`. */
const composedSpecYaml = [
  'openapi: 3.0.3',
  'info: { title: Composed API, version: 1.0.0 }',
  'paths:',
  '  /accounts:',
  '    post:',
  '      requestBody:',
  '        required: true',
  '        content:',
  '          application/json:',
  '            schema:',
  '              allOf:',
  "                - $ref: '#/components/schemas/Base'",
  '                - type: object',
  '                  properties:',
  '                    id: { type: string }',
  "      responses: { '204': { description: ok } }",
  'components:',
  '  schemas:',
  '    Base:',
  '      type: object',
  '      required: [name]',
  '      properties:',
  '        name: { type: string }',
].join('\n');

const composedConfig = [
  'organization: { name: acme }',
  'environments: { production: https://api.acme.example }',
  'targets:',
  '  typescript: { package_name: acme }',
  'resources:',
  '  accounts:',
  '    models: { base: Base }',
  '    methods:',
  '      create: post /accounts',
  '',
].join('\n');

describe('a request body composing declared models (F7)', () => {
  it('yields its own properties as parameters and the composed models as paramsComposedModels', async () => {
    const build = await buildInlineSdkModel(composedSpecYaml, composedConfig);
    const create = findMethod(build, 'create');

    expect(create.parameters.map(({ wireName }) => wireName)).toEqual(['id']);
    expect(create.paramsComposedModels).toEqual([
      { kind: TypeReferenceKind.model, name: 'Base', isNullable: false, isEmptyObject: false },
    ]);
    expect(create.paramsTypeName).toBe('AccountCreateParams');
    expect(create.unmodelledShapes).toEqual([]);
  });
});
