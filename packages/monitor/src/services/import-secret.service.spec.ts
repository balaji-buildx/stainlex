import { describe, expect, it } from 'vitest';

import { SecretVerdict } from '../enums/secret-verdict.enum.js';
import type { IMonitorCheckFile } from '../interfaces/i-monitor-check-file.js';
import type { IMonitorEnvironmentsFile } from '../interfaces/i-monitor-environments-file.js';
import type { IMonitorStepConfig } from '../interfaces/i-monitor-step-config.js';
import { SecretSentinelScanner } from '../test-support/secret-sentinel.spec-support.js';
import { ImportItemBuilderService } from './import-item-builder.service.js';
import { ImportSecretService } from './import-secret.service.js';
import { LiteralRewriterService } from './literal-rewriter.service.js';
import { SecretShapeService } from './secret-shape.service.js';
import { TemplateParserService } from './template-parser.service.js';

const importSecret = new ImportSecretService(
  new SecretShapeService(),
  new TemplateParserService(),
  new ImportItemBuilderService(),
  new LiteralRewriterService(),
);
const sentinels = new SecretSentinelScanner(4);
const [firstSentinel = '', secondSentinel = '', thirdSentinel = '', fourthSentinel = ''] =
  sentinels.values;
const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl';
const highEntropy = 'aZ3kP9xQ7mR2tW5yB8nC1vD4';
const noEnvironments: IMonitorEnvironmentsFile = { environments: {} };

/** A check called `checkout` with the given steps. */
function checkOf(
  steps: IMonitorStepConfig[],
  variables?: Record<string, string>,
): IMonitorCheckFile {
  return variables === undefined
    ? { name: 'checkout', steps }
    : { name: 'checkout', variables, steps };
}

describe('ImportSecretService', () => {
  it('moves a header named X-API-Key to an env reference', () => {
    const file = checkOf([
      {
        request: {
          method: 'GET',
          url: 'https://api.example.com/cards',
          headers: { 'X-API-Key': 'abc', Accept: 'application/json' },
        },
      },
    ]);

    const outcome = importSecret.moveSecrets(file, noEnvironments);

    expect(outcome.file.steps[0]?.request?.headers).toEqual({
      'X-API-Key': '{{env.RUNSCOPE_X_API_KEY}}',
      Accept: 'application/json',
    });
    expect(outcome.movedSecrets).toEqual([
      { environmentName: 'RUNSCOPE_X_API_KEY', sourcePath: '/steps/0/request/headers/X-API-Key' },
    ]);
    expect(outcome.items).toEqual([
      expect.objectContaining({
        testName: 'checkout',
        stepIndex: 0,
        sourcePath: '/steps/0/request/headers/X-API-Key',
        conversion: 'exact',
        action: null,
      }),
    ]);
    expect(file.steps[0]?.request?.headers?.['X-API-Key']).toBe('abc');
  });

  it('moves a Bearer, a JWT and a high-entropy value out of a request body', () => {
    const file = checkOf([
      {
        request: {
          method: 'POST',
          url: 'https://api.example.com/cards',
          json: {
            header: 'Bearer abc123',
            claims: [jwt],
            blob: highEntropy,
            amount: 5,
            label: 'gift',
          },
        },
      },
    ]);

    const outcome = importSecret.moveSecrets(file, noEnvironments);

    expect(outcome.file.steps[0]?.request?.json).toEqual({
      header: '{{env.RUNSCOPE_HEADER}}',
      claims: ['{{env.RUNSCOPE_CLAIMS}}'],
      blob: '{{env.RUNSCOPE_BLOB}}',
      amount: 5,
      label: 'gift',
    });
    expect(outcome.movedSecrets.map((moved) => moved.sourcePath)).toEqual([
      '/steps/0/request/json/header',
      '/steps/0/request/json/claims/0',
      '/steps/0/request/json/blob',
    ]);
  });

  it('moves a secret string literal out of a script', () => {
    const file = checkOf([
      {
        request: { method: 'GET', url: 'https://api.example.com/cards' },
        scripts: {
          after: `const key = '${firstSentinel}';\nvariables.set("cardId", "plain");\nlog("${jwt}");\n`,
        },
      },
    ]);

    const outcome = importSecret.moveSecrets(file, noEnvironments);

    expect(outcome.file.steps[0]?.scripts?.after).toBe(
      `const key = '{{env.RUNSCOPE_CHECKOUT_STEP_0_SCRIPTS_AFTER}}';\nvariables.set("cardId", "plain");\nlog("{{env.RUNSCOPE_CHECKOUT_STEP_0_SCRIPTS_AFTER_2}}");\n`,
    );
    expect(outcome.movedSecrets.map((moved) => moved.sourcePath)).toEqual([
      '/steps/0/scripts/after',
      '/steps/0/scripts/after',
    ]);
  });

  it('moves URL user info and a token query value', () => {
    const file = checkOf([
      {
        request: {
          method: 'GET',
          url: `https://user:${secondSentinel}@api.example.com/v1?token=abc&page=2#top`,
        },
      },
    ]);

    const outcome = importSecret.moveSecrets(file, noEnvironments);

    expect(outcome.file.steps[0]?.request?.url).toBe(
      'https://user:{{env.RUNSCOPE_PASSWORD}}@api.example.com/v1?token={{env.RUNSCOPE_TOKEN}}&page=2#top',
    );
    expect(outcome.movedSecrets).toEqual([
      { environmentName: 'RUNSCOPE_PASSWORD', sourcePath: '/steps/0/request/url' },
      { environmentName: 'RUNSCOPE_TOKEN', sourcePath: '/steps/0/request/url' },
    ]);
  });

  it('moves a secret environment value', () => {
    const environments: IMonitorEnvironmentsFile = {
      environments: {
        staging: {
          baseUrl: 'https://staging.example.com',
          variables: { apiKey: thirdSentinel, region: 'eu' },
          headers: { Authorization: `Basic ${fourthSentinel}` },
        },
      },
    };

    const outcome = importSecret.moveSecrets(checkOf([{ pause: '1s' }]), environments);

    expect(outcome.environments).toEqual({
      environments: {
        staging: {
          baseUrl: 'https://staging.example.com',
          variables: { apiKey: '{{env.RUNSCOPE_API_KEY}}', region: 'eu' },
          headers: { Authorization: '{{env.RUNSCOPE_AUTHORIZATION}}' },
        },
      },
    });
    expect(outcome.items.map((item) => [item.sourcePath, item.stepIndex])).toEqual([
      ['/environments/staging/variables/apiKey', null],
      ['/environments/staging/headers/Authorization', null],
    ]);
  });

  it('keeps a base URL and lists it for review', () => {
    const file = checkOf([{ pause: '1s' }], {
      baseUrl: 'https://api.example.com',
      cardId: 'card_1',
      token: '{{env.TOKEN}}',
    });
    const environments: IMonitorEnvironmentsFile = {
      environments: { production: { baseUrl: 'https://api.example.com' } },
    };

    const outcome = importSecret.moveSecrets(file, environments);

    expect(outcome.file.variables).toEqual(file.variables);
    expect(outcome.movedSecrets).toEqual([]);
    expect(outcome.keptValues).toEqual([
      { name: 'baseUrl', sourcePath: '/variables/baseUrl' },
      { name: 'cardId', sourcePath: '/variables/cardId' },
      { name: 'baseUrl', sourcePath: '/environments/production/baseUrl' },
    ]);
  });

  it('reuses one name for one value', () => {
    const file = checkOf([
      {
        request: {
          method: 'GET',
          url: 'https://api.example.com/a?auth=abc',
          headers: { Authorization: 'abc' },
        },
      },
      {
        request: {
          method: 'GET',
          url: 'https://api.example.com/b',
          headers: { Authorization: 'xyz' },
        },
      },
    ]);

    const outcome = importSecret.moveSecrets(file, noEnvironments);

    expect(outcome.file.steps[0]?.request?.url).toBe(
      'https://api.example.com/a?auth={{env.RUNSCOPE_AUTH}}',
    );
    expect(outcome.file.steps[0]?.request?.headers).toEqual({
      Authorization: '{{env.RUNSCOPE_AUTH}}',
    });
    expect(outcome.file.steps[1]?.request?.headers).toEqual({
      Authorization: '{{env.RUNSCOPE_AUTHORIZATION}}',
    });
    expect(outcome.movedSecrets.map((moved) => moved.environmentName)).toEqual([
      'RUNSCOPE_AUTH',
      'RUNSCOPE_AUTH',
      'RUNSCOPE_AUTHORIZATION',
    ]);
  });

  it('suffixes _2 for a second value under one name', () => {
    const file = checkOf([
      { request: { method: 'GET', url: 'https://api.example.com/a', query: { token: 'one' } } },
      { request: { method: 'GET', url: 'https://api.example.com/b', query: { token: 'two' } } },
    ]);

    const outcome = importSecret.moveSecrets(file, noEnvironments);

    expect(outcome.movedSecrets.map((moved) => moved.environmentName)).toEqual([
      'RUNSCOPE_TOKEN',
      'RUNSCOPE_TOKEN_2',
    ]);
  });

  it('lists every moved secret without its value', () => {
    const file = checkOf(
      [
        {
          request: {
            method: 'POST',
            url: `https://user:${secondSentinel}@api.example.com/v1`,
            headers: { 'X-Session': firstSentinel },
            form: { note: thirdSentinel },
            multipart: [{ name: 'file', value: fourthSentinel }],
          },
          with: { nested: { secret: firstSentinel } },
          scripts: { before: `const a = "${thirdSentinel}";` },
        },
      ],
      { password: secondSentinel },
    );
    const environments: IMonitorEnvironmentsFile = {
      environments: { staging: { variables: { signature: fourthSentinel } } },
    };

    const outcome = importSecret.moveSecrets(file, environments);

    expect(outcome.movedSecrets.length).toBe(outcome.items.length);
    expect(outcome.movedSecrets.length).toBeGreaterThanOrEqual(7);
    expect(sentinels.scanTexts([JSON.stringify(outcome)])).toEqual([]);
  });

  it('leaves a value holding a template as written', () => {
    const file = checkOf([
      {
        request: {
          method: 'GET',
          url: '{{baseUrl}}/cards?api_key={{env.KEY}}',
          headers: { Authorization: 'Bearer {{token}}' },
        },
      },
    ]);

    const outcome = importSecret.moveSecrets(file, noEnvironments);

    expect(outcome.file).toEqual(file);
    expect(outcome.movedSecrets).toEqual([]);
  });

  it.each([
    ['Authorization', 'abc', SecretVerdict.secretName],
    ['label', 'Bearer abc', SecretVerdict.secretValue],
    ['label', 'gift', SecretVerdict.plain],
    ['token', '', SecretVerdict.plain],
    ['token', '{{env.TOKEN}}', SecretVerdict.plain],
  ])('classifies %s=%j as %s', (name, value, verdict) => {
    expect(importSecret.classify(name, value)).toBe(verdict);
  });

  it.each([
    ['X-API-Key', 'RUNSCOPE_X_API_KEY'],
    ['apiKey', 'RUNSCOPE_API_KEY'],
    ['checkout_step_0_scripts_after', 'RUNSCOPE_CHECKOUT_STEP_0_SCRIPTS_AFTER'],
    ['--', 'RUNSCOPE'],
  ])('names %s %s', (name, environmentName) => {
    expect(importSecret.toEnvironmentName(name)).toBe(environmentName);
  });
});
