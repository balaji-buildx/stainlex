import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import type { ISdkModel } from '../interfaces/i-sdk-model.js';
import { SdkModelDiffService } from './sdk-model-diff.service.js';
import { buildInlineSdkModel } from './sdk-model-build.spec-support.js';

const fixtureDirectory = new URL(
  '../../../../test/fixtures/sdk-model/resource-tree/',
  import.meta.url,
);
const specYaml = readFileSync(fileURLToPath(new URL('openapi.yml', fixtureDirectory)), 'utf8');
const baseConfig = readFileSync(fileURLToPath(new URL('stainless.yml', fixtureDirectory)), 'utf8');
const diffService = new SdkModelDiffService();

/**
 * Builds the fixture model with one textual edit to its config.
 *
 * @param from - the text to replace; it must occur in the fixture config.
 * @param to - its replacement.
 * @returns the SDK model.
 */
async function buildEdited(from: string, to: string): Promise<ISdkModel> {
  if (!baseConfig.includes(from)) {
    throw new Error(`fixture config lacks ${from}`);
  }
  return (await buildInlineSdkModel(specYaml, baseConfig.replace(from, to))).model;
}

describe('SdkModelDiffService', () => {
  it('gives an empty diff for an equal pair', async () => {
    const { model } = await buildInlineSdkModel(specYaml, baseConfig);
    const { model: again } = await buildInlineSdkModel(specYaml, baseConfig);

    expect(diffService.diff(model, again)).toEqual({
      addedMethods: [],
      removedMethods: [],
      changedMethods: [],
      changedDefaults: [],
    });
  });

  it('lists an added method with the config key that declares it', async () => {
    const { model: base } = await buildInlineSdkModel(specYaml, baseConfig);
    const head = await buildEdited(
      '      create_v2: post /accounts\n',
      '      create_v2: post /accounts\n      fetch: get /accounts/{id}\n',
    );

    expect(diffService.diff(base, head)).toMatchObject({
      addedMethods: [
        { methodKey: 'accounts.fetch', configKeyPath: 'resources.accounts.methods.fetch' },
      ],
      removedMethods: [],
    });
  });

  it('names the resources.*.methods.* key of a removed sub-resource method', async () => {
    const { model: base } = await buildInlineSdkModel(specYaml, baseConfig);
    const head = await buildEdited(
      '    subresources:\n      cards:\n        methods:\n          retrieve: get /accounts/cards/{card_id}\n',
      '',
    );

    expect(diffService.diff(base, head).removedMethods).toEqual([
      {
        methodKey: 'accounts.cards.retrieve',
        configKeyPath: 'resources.accounts.subresources.cards.methods.retrieve',
      },
    ]);
  });

  it('lists a changed timeout and retries default of the client and of a method', async () => {
    const { model: base } = await buildInlineSdkModel(specYaml, baseConfig);
    const clientHead = await buildEdited(
      'resources:\n',
      'client_settings: { default_timeout: PT5S, default_retries: { max_retries: 7 } }\nresources:\n',
    );
    const methodHead = await buildEdited(
      '      retrieve: get /accounts/{id}\n',
      '      retrieve:\n        endpoint: get /accounts/{id}\n        default_request_options: { timeout: PT2S, max_retries: 0 }\n',
    );

    expect(diffService.diff(base, clientHead).changedDefaults).toEqual([
      expect.objectContaining({
        subject: 'client',
        field: 'timeoutMs',
        headValue: 5000,
        configKeyPath: 'client_settings.default_timeout',
      }),
      expect.objectContaining({
        subject: 'client',
        field: 'retryPolicy.maxRetries',
        headValue: 7,
        configKeyPath: 'client_settings.default_retries',
      }),
    ]);
    expect(diffService.diff(base, methodHead).changedDefaults).toEqual([
      {
        subject: 'accounts.retrieve',
        field: 'timeoutMs',
        baseValue: null,
        headValue: 2000,
        configKeyPath: 'resources.accounts.methods.retrieve.default_request_options.timeout',
      },
      {
        subject: 'accounts.retrieve',
        field: 'maxRetries',
        baseValue: null,
        headValue: 0,
        configKeyPath: 'resources.accounts.methods.retrieve.default_request_options.max_retries',
      },
    ]);
    expect(diffService.diff(base, methodHead).changedMethods).toEqual([]);
  });

  it('lists a changed method with the fields that differ', async () => {
    const { model: base } = await buildInlineSdkModel(specYaml, baseConfig);
    const head = await buildEdited(
      '      retrieve: get /accounts/{id}\n',
      '      retrieve:\n        endpoint: get /accounts/{id}\n        deprecated: Gone\n',
    );

    expect(diffService.diff(base, head).changedMethods).toEqual([
      {
        methodKey: 'accounts.retrieve',
        configKeyPath: 'resources.accounts.methods.retrieve',
        changedFields: ['deprecation'],
      },
    ]);
  });

  it('reports a field that exists on one side only, whichever side it is', async () => {
    const { model } = await buildInlineSdkModel(specYaml, baseConfig);
    const [health] = model.client.methods;
    if (health === undefined) {
      throw new Error('fixture has no client method');
    }
    const withNote = Object.assign({}, health, { note: 'only here' });
    const modelWithNote: ISdkModel = {
      ...model,
      client: { ...model.client, methods: [withNote] },
    };
    const expected = [
      {
        methodKey: '$client.health',
        configKeyPath: 'resources.$client.methods.health',
        changedFields: ['note'],
      },
    ];

    expect(diffService.diff(model, modelWithNote).changedMethods).toEqual(expected);
    expect(diffService.diff(modelWithNote, model).changedMethods).toEqual(expected);
  });

  it('gives a null config key to a method an operation declares with x-stainless-method', async () => {
    const annotatedSpec = specYaml.replace(
      '      operationId: getLegacyAccounts\n',
      '      operationId: getLegacyAccounts\n      x-stainless-method: accounts.legacy\n',
    );
    const withoutLegacy = baseConfig.replace(/ {6}legacy:\n(?: {8}.*\n)+/, '');
    const { model: base } = await buildInlineSdkModel(specYaml, baseConfig);
    const { model: head } = await buildInlineSdkModel(annotatedSpec, withoutLegacy);
    const annotated = head.resources[0]?.methods.find(({ name }) => name === 'legacy');

    expect(annotated?.configKeyPath).toBeNull();
    const change = diffService
      .diff(base, head)
      .changedMethods.find(({ methodKey }) => methodKey === 'accounts.legacy');

    expect(change?.configKeyPath).toBeNull();
    expect(change?.changedFields).toContain('excludedTargets');
  });

  it('names a method on the client with its resources.$client key', async () => {
    const { model } = await buildInlineSdkModel(specYaml, baseConfig);

    expect(model.client.methods.map(({ configKeyPath }) => configKeyPath)).toEqual([
      'resources.$client.methods.health',
    ]);
  });
});
