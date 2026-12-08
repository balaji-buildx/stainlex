import { describe, expect, it } from 'vitest';

import { buildInlineSdkModel } from './sdk-model-build.spec-support.js';

const configYaml = [
  'organization: { name: acme }',
  'environments: { production: https://api.acme.example }',
  'resources:',
  '  buckets:',
  '    methods:',
  '      create: put /buckets/{bucket_name}',
  '',
].join('\n');

/**
 * The string `x-stainless-param` on a header parameter's own schema (F8, task 498), in the shape the
 * Cloudflare R2 spec writes it (`R2 Bucket.json`, evidence in the F8 page's M4 note): the SDK names
 * the field `storage_class` and sends it under the wire name `cf-r2-storage-class`.
 */
describe('x-stainless-param string form on a header parameter schema (F8 task 498)', () => {
  it('names the SDK field by the string and keeps the header as its wire name, with no extension finding', async () => {
    const specYaml = [
      'openapi: 3.1.0',
      'info: { title: R2, version: 1.0.0 }',
      'paths:',
      '  /buckets/{bucket_name}:',
      '    put:',
      '      parameters:',
      '        - { name: bucket_name, in: path, required: true, schema: { type: string } }',
      '        - name: cf-r2-storage-class',
      '          in: header',
      '          schema:',
      "            allOf: [{ $ref: '#/components/schemas/StorageClass' }]",
      '            x-stainless-param: storage_class',
      "      responses: { '204': { description: ok } }",
      'components:',
      '  schemas:',
      '    StorageClass: { type: string, enum: [Standard, InfrequentAccess] }',
      '',
    ].join('\n');

    const { model, diagnostics } = await buildInlineSdkModel(specYaml, configYaml);

    const header = model.resources[0]?.methods[0]?.parameters.find(
      ({ wireName }) => wireName === 'cf-r2-storage-class',
    );
    expect(header).toMatchObject({ name: 'storage_class', location: 'header' });
    expect(
      diagnostics.filter(
        ({ code }) => code.startsWith('OAS/Extension') || code.includes('NotYetHonoured'),
      ),
    ).toEqual([]);
  });
});
