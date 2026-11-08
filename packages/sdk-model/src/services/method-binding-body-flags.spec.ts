import { describe, expect, it } from 'vitest';

import type { IMethodModel } from '../interfaces/i-method-model.js';
import { buildInlineSdkModel } from './sdk-model-build.spec-support.js';

/**
 * A spec whose operations cover each branch of `IMethodModel.isRequestBodyRequired` and
 * `isResponseSchemaMaybeString` (M2c task 138): a required and an optional request body, and success
 * bodies with a string schema, a `type` list holding `string`, a `$ref`, an `allOf`, a `oneOf`, an
 * object schema, a schema of no type and no schema at all.
 */
const specYaml = [
  'openapi: 3.1.0',
  'info: { title: Flags, version: 1.0.0 }',
  'components:',
  '  schemas:',
  '    Blob: { type: string, format: binary }',
  'paths:',
  '  /required:',
  '    post:',
  '      requestBody:',
  '        required: true',
  '        content: { application/json: { schema: { type: object, properties: { a: { type: string } } } } }',
  "      responses: { '204': { description: ok } }",
  '  /optional:',
  '    post:',
  '      requestBody:',
  '        content: { application/json: { schema: { type: object, properties: { a: { type: string } } } } }',
  "      responses: { '204': { description: ok } }",
  ...[
    ['string', '{ type: string, format: binary }'],
    ['typelist', '{ type: [string, "null"] }'],
    ['ref', "{ $ref: '#/components/schemas/Blob' }"],
    ['allof', "{ allOf: [{ $ref: '#/components/schemas/Blob' }] }"],
    ['oneof', '{ oneOf: [{ type: string }, { type: integer }] }'],
    ['object', '{ type: object, properties: { a: { type: string } } }'],
    ['untyped', '{ description: bytes }'],
  ].flatMap(([path, schema]) => [
    `  /${path ?? ''}:`,
    '    get:',
    `      responses: { '200': { description: ok, content: { application/pdf: { schema: ${schema ?? ''} } } } }`,
  ]),
  '  /none:',
  '    get:',
  "      responses: { '200': { description: ok, content: { application/vnd.tcpdump.pcap: {} } } }",
  '',
].join('\n');

/** The config binding every operation of the spec. */
const configYaml = [
  'organization: { name: flags }',
  'environments: { production: https://api.flags.example }',
  'targets:',
  '  typescript: { package_name: flags }',
  'resources:',
  '  flags:',
  '    methods:',
  ...['required', 'optional'].map((name) => `      ${name}: post /${name}`),
  ...['string', 'typelist', 'ref', 'allof', 'oneof', 'object', 'untyped', 'none'].map(
    (name) => `      ${name}: get /${name}`,
  ),
  '',
].join('\n');

/**
 * Builds the spec's model and finds one of its methods.
 *
 * @param name - the method's name.
 * @returns the method.
 */
async function findMethod(name: string): Promise<IMethodModel> {
  const { model } = await buildInlineSdkModel(specYaml, configYaml);
  const method = model.resources
    .flatMap((resource) => resource.methods)
    .find((candidate) => candidate.name === name);
  if (method === undefined) {
    throw new Error(`no method ${name}`);
  }
  return method;
}

describe('the request and response body flags of a bound method (M2c task 138)', () => {
  it('isRequestBodyRequired is the request body’s required flag, false when it is not set', async () => {
    expect((await findMethod('required')).isRequestBodyRequired).toBe(true);
    expect((await findMethod('optional')).isRequestBodyRequired).toBe(false);
    expect((await findMethod('none')).isRequestBodyRequired).toBe(false);
  });

  it.each(['string', 'typelist', 'ref', 'allof', 'oneof'])(
    'isResponseSchemaMaybeString is true for a %s schema, which may be a string',
    async (name) => {
      expect((await findMethod(name)).isResponseSchemaMaybeString).toBe(true);
    },
  );

  it.each(['object', 'untyped', 'none'])(
    'isResponseSchemaMaybeString is false for a %s schema, which is no string',
    async (name) => {
      expect((await findMethod(name)).isResponseSchemaMaybeString).toBe(false);
    },
  );
});
