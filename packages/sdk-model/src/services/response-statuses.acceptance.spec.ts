import { describe, expect, it } from 'vitest';

import { buildInlineSdkModel } from './sdk-model-build.spec-support.js';

/** Three operations: one with a success and an error, one with only errors, one a 101 upgrade. */
const specYaml = [
  'openapi: 3.0.3',
  'info: { title: Status API, version: 1.0.0 }',
  'paths:',
  '  /things:',
  '    get:',
  "      responses: { '200': { description: Fine. }, '404': { description: Missing. } }",
  '    post:',
  "      responses: { '410': { description: Gone. }, '4XX': { description: Failed. } }",
  '  /things/subscribe:',
  '    get:',
  "      responses: { '101': { description: Upgraded. }, '400': { description: Bad. } }",
].join('\n');

const config = [
  'organization: { name: acme }',
  'environments: { production: https://api.acme.example }',
  'targets:',
  '  typescript: { package_name: acme }',
  'resources:',
  '  things:',
  '    methods:',
  '      list: get /things',
  '      create: post /things',
  '      subscribe: get /things/subscribe',
  '',
].join('\n');

describe('the response statuses an operation declares (T16)', () => {
  it('are carried on the method in spec order, whether or not one is a success', async () => {
    const { model } = await buildInlineSdkModel(specYaml, config);

    expect(
      model.resources[0]?.methods.map(({ name, responseStatuses }) => [name, responseStatuses]),
    ).toEqual([
      ['list', ['200', '404']],
      ['create', ['410', '4XX']],
      ['subscribe', ['101', '400']],
    ]);
  });
});
