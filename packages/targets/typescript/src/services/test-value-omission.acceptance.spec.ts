import type { ITargetWarning, IUnwritableShape } from '@stainlex/writer-kit';
import { describe, expect, it } from 'vitest';

import { createTypescriptModule } from '../typescript.module.js';
import { buildInlineModel } from './inline-model.spec-support.js';

const configYaml = [
  'organization: { name: acme }',
  'environments: { production: https://api.acme.example }',
  'targets:',
  '  typescript: { package_name: acme }',
  'resources:',
  '  things:',
  '    methods:',
  '      create: post /things',
  '      update: put /things',
  '',
].join('\n');

/**
 * A spec whose `create` body has an optional property with no valid value, and whose `update` body
 * requires one: `subnet`, a `oneOf` of two strings, which no string matches alone (U1).
 */
function buildSpec(subnetSchema: string): string {
  return [
    'openapi: 3.0.3',
    'info: { title: Things API, version: 1.0.0 }',
    'paths:',
    '  /things:',
    '    post:',
    '      requestBody:',
    '        required: true',
    '        content:',
    '          application/json:',
    '            schema:',
    '              type: object',
    '              required: [name]',
    `              properties: { name: { type: string }, subnet: ${subnetSchema} }`,
    "      responses: { '204': { description: Done. } }",
    '    put:',
    '      requestBody:',
    '        required: true',
    '        content:',
    '          application/json:',
    '            schema:',
    '              type: object',
    '              required: [subnet]',
    `              properties: { subnet: ${subnetSchema} }`,
    "      responses: { '204': { description: Done. } }",
  ].join('\n');
}

const ambiguousSubnet = '{ oneOf: [{ type: string }, { type: string }] }';

/** What the writer gives for a spec: the things test file, its warnings and its shapes. */
interface IWrittenThingsTests {
  /** The text of `things.test.ts`. */
  tests: string;
  /** `ITargetWriter.findWarnings`. */
  warnings: readonly ITargetWarning[];
  /** `ITargetWriter.findUnwritableShapes`. */
  shapes: readonly IUnwritableShape[];
}

/** Writes the SDK for a spec and returns the things test file, the warnings and the shapes. */
async function writeThingsTests(specYaml: string): Promise<IWrittenThingsTests> {
  const model = await buildInlineModel(specYaml, configYaml);
  const { typeScriptWriter } = createTypescriptModule();
  const files = await typeScriptWriter.write(model, { generatorVersion: '0.0.0-test' });
  return {
    tests: files.find(({ path }) => path.endsWith('things.test.ts'))?.content ?? '',
    warnings: typeScriptWriter.findWarnings(model),
    shapes: typeScriptWriter.findUnwritableShapes(model),
  };
}

describe('a test value with no valid derivation, through the writer (T11, D4)', () => {
  it('leaves an optional U1 property out of the all-params test, skips a test that requires one, and warns of each', async () => {
    const { tests, warnings, shapes } = await writeThingsTests(buildSpec(ambiguousSubnet));

    expect(shapes).toEqual([]);
    expect(tests).toContain("client.things.create({ name: 'name' })");
    expect(tests).not.toContain("subnet: 'subnet'");
    expect(tests).toContain(
      [
        '  // skipped: subnet is a oneOf value that may match UnionVariant0, UnionVariant1',
        "  test.skip('update: only required params', async () => {});",
      ].join('\n'),
    );
    const reason = 'subnet is a oneOf value that may match UnionVariant0, UnionVariant1';
    const subnetPointer = '/requestBody/content/application~1json/schema/properties/subnet';
    expect(warnings).toEqual([
      {
        code: 'Test/ValueOmitted',
        specPointer: `/paths/~1things/post${subnetPointer}`,
        description: `parameter subnet of method things.create: subnet is left out of the test with optional params, because ${reason}`,
      },
      {
        code: 'Test/ValueOmitted',
        specPointer: `/paths/~1things/put${subnetPointer}`,
        description: `parameter subnet of method things.update: the test is skipped, because ${reason}`,
      },
    ]);
  });
});
