import { describe, expect, it } from 'vitest';

import { AssertionSource } from '../enums/assertion-source.enum.js';
import { ComparisonOperator } from '../enums/comparison-operator.enum.js';
import { SecretVerdict } from '../enums/secret-verdict.enum.js';
import type { IMonitorCheckFile } from '../interfaces/i-monitor-check-file.js';
import type { IMonitorEnvironmentsFile } from '../interfaces/i-monitor-environments-file.js';
import type { IMonitorStepConfig } from '../interfaces/i-monitor-step-config.js';
import { SecretSentinelScanner } from '../test-support/secret-sentinel.spec-support.js';
import { ImportItemBuilderService } from './import-item-builder.service.js';
import { ImportSecretService } from './import-secret.service.js';
import { LiteralRewriterService } from './literal-rewriter.service.js';
import { MonitorFileRewriterService } from './monitor-file-rewriter.service.js';
import { SecretShapeService } from './secret-shape.service.js';
import { TemplateParserService } from './template-parser.service.js';

const importSecret = new ImportSecretService(
  new SecretShapeService(),
  new TemplateParserService(),
  new ImportItemBuilderService(),
  new MonitorFileRewriterService(new LiteralRewriterService()),
);
const sentinels = new SecretSentinelScanner(4);
const [firstSentinel = '', secondSentinel = '', thirdSentinel = '', fourthSentinel = ''] =
  sentinels.values;
const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl';
const highEntropy = 'aZ3kP9xQ7mR2tW5yB8nC1vD4';
/** A value of `minSecretLength` characters or more that only its key flags: low entropy, no secret shape. */
const longNamedSecret = 'abc123abc123abc123abc123';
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
        reason: 'A secret-shaped value moved to {{env.RUNSCOPE_X_API_KEY}}.',
        action: 'Set the environment variable RUNSCOPE_X_API_KEY where the check runs.',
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

  it('moves a form-encoded body value judged by its key (final review B-C1)', () => {
    const file = checkOf([
      {
        request: {
          method: 'POST',
          url: 'https://api.example.com/token',
          text: 'username=admin&password=hunter2',
        },
      },
    ]);

    const outcome = importSecret.moveSecrets(file, noEnvironments);

    expect(outcome.file.steps[0]?.request?.text).toBe(
      'username=admin&password={{env.RUNSCOPE_PASSWORD}}',
    );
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

    const { secretNames, ...written } = outcome;
    expect(outcome.movedSecrets).toHaveLength(8);
    expect(outcome.items).toHaveLength(8);
    expect(secretNames.size).toBe(4);
    expect(sentinels.scanTexts([JSON.stringify(written)])).toEqual([]);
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

  it('moves every occurrence of a secret value, whatever its key or order', () => {
    const file = checkOf(
      [
        {
          request: {
            method: 'POST',
            path: '/cards',
            json: { copy: longNamedSecret },
          },
          scripts: { before: `const expected = '${longNamedSecret}';` },
        },
        { request: { method: 'GET', path: '/cards', headers: { 'X-API-Key': longNamedSecret } } },
      ],
      { clientRef: longNamedSecret, region: 'eu' },
    );

    const outcome = importSecret.moveSecrets(file, noEnvironments);

    expect(JSON.stringify(outcome.file)).not.toContain(longNamedSecret);
    expect(outcome.file.variables).toEqual({
      clientRef: '{{env.RUNSCOPE_X_API_KEY}}',
      region: 'eu',
    });
    expect(outcome.file.steps[0]?.scripts?.before).toBe(
      "const expected = '{{env.RUNSCOPE_X_API_KEY}}';",
    );
    expect(outcome.movedSecrets.map((moved) => moved.sourcePath)).toEqual([
      '/variables/clientRef',
      '/steps/0/request/json/copy',
      '/steps/0/scripts/before',
      '/steps/1/request/headers/X-API-Key',
    ]);
    expect(outcome.keptValues).toEqual([{ name: 'region', sourcePath: '/variables/region' }]);
  });

  it('moves a secret out of a backtick template literal and leaves its interpolations', () => {
    const file = checkOf([
      {
        request: { method: 'GET', path: '/cards' },
        scripts: {
          after: `const header = \`${firstSentinel}\`;\nlog(\`id \${id} \${'${jwt}'}\`);`,
        },
      },
    ]);

    const outcome = importSecret.moveSecrets(file, noEnvironments);

    expect(outcome.file.steps[0]?.scripts?.after).toBe(
      `const header = \`{{env.RUNSCOPE_CHECKOUT_STEP_0_SCRIPTS_AFTER}}\`;\nlog(\`id \${id} \${'{{env.RUNSCOPE_CHECKOUT_STEP_0_SCRIPTS_AFTER_2}}'}\`);`,
    );
  });

  it('moves a token in a URL path segment, a fragment and a bare query token', () => {
    const file = checkOf([
      {
        request: {
          method: 'GET',
          url: `https://api.example.com/bot${firstSentinel}/send?${secondSentinel}&page=2#${thirdSentinel}`,
        },
      },
      { request: { method: 'GET', path: `/hooks/${fourthSentinel}` } },
    ]);

    const outcome = importSecret.moveSecrets(file, noEnvironments);

    expect(outcome.file.steps[0]?.request?.url).toBe(
      'https://api.example.com/{{env.RUNSCOPE_CHECKOUT_STEP_0_REQUEST_URL}}/send?{{env.RUNSCOPE_CHECKOUT_STEP_0_REQUEST_URL_2}}&page=2#{{env.RUNSCOPE_CHECKOUT_STEP_0_REQUEST_URL_3}}',
    );
    expect(outcome.file.steps[1]?.request?.path).toBe(
      '/hooks/{{env.RUNSCOPE_CHECKOUT_STEP_1_REQUEST_PATH}}',
    );
    expect(sentinels.scanTexts([JSON.stringify(outcome.file)])).toEqual([]);
  });

  it('moves a secret assertion value', () => {
    const file = checkOf([
      {
        request: { method: 'GET', path: '/me' },
        assert: [
          {
            source: AssertionSource.header,
            name: 'X-Session',
            is: ComparisonOperator.equals,
            value: 'abc',
          },
          {
            source: AssertionSource.json,
            path: '$.token',
            is: ComparisonOperator.equals,
            value: jwt,
          },
          { source: AssertionSource.status, is: ComparisonOperator.equals, value: 200 },
        ],
      },
    ]);

    const outcome = importSecret.moveSecrets(file, noEnvironments);

    expect(outcome.file.steps[0]?.assert?.map((assertion) => assertion.value)).toEqual([
      '{{env.RUNSCOPE_X_SESSION}}',
      '{{env.RUNSCOPE_CHECKOUT_STEP_0_ASSERT_1_VALUE}}',
      200,
    ]);
  });

  it('gives one value one name across two checks', () => {
    const first = importSecret.moveSecrets(
      checkOf([
        { request: { method: 'GET', path: '/a', headers: { 'X-API-Key': firstSentinel } } },
      ]),
      noEnvironments,
    );
    const second = importSecret.moveSecrets(
      checkOf([{ request: { method: 'GET', path: '/b', query: { ref: firstSentinel } } }]),
      noEnvironments,
      first.secretNames,
    );

    expect(second.file.steps[0]?.request?.query).toEqual({ ref: '{{env.RUNSCOPE_X_API_KEY}}' });
    expect(second.movedSecrets.map((moved) => moved.environmentName)).toEqual([
      'RUNSCOPE_X_API_KEY',
    ]);
  });

  it('gives one key with two values two names across two checks', () => {
    const first = importSecret.moveSecrets(
      checkOf([
        { request: { method: 'GET', path: '/a', headers: { 'X-API-Key': firstSentinel } } },
      ]),
      noEnvironments,
    );
    const second = importSecret.moveSecrets(
      checkOf([
        { request: { method: 'GET', path: '/b', headers: { 'X-API-Key': secondSentinel } } },
      ]),
      noEnvironments,
      first.secretNames,
    );

    expect(second.file.steps[0]?.request?.headers).toEqual({
      'X-API-Key': '{{env.RUNSCOPE_X_API_KEY_2}}',
    });
    expect([...second.secretNames.values()]).toEqual([
      'RUNSCOPE_X_API_KEY',
      'RUNSCOPE_X_API_KEY_2',
    ]);
  });

  it('never reuses an env name already written in the files', () => {
    const environments: IMonitorEnvironmentsFile = {
      environments: { staging: { variables: { token: '{{env.RUNSCOPE_TOKEN}}' } } },
    };
    const file = checkOf([{ request: { method: 'GET', path: '/a', query: { token: 'abc' } } }]);

    const outcome = importSecret.moveSecrets(file, environments);

    expect(outcome.file.steps[0]?.request?.query).toEqual({ token: '{{env.RUNSCOPE_TOKEN_2}}' });
  });

  it.each([
    ['Authorization', 'abc', SecretVerdict.secretName],
    ['label', 'Bearer abc', SecretVerdict.secretValue],
    ['label', 'gift', SecretVerdict.plain],
    ['token', '', SecretVerdict.plain],
    ['token', '{{env.TOKEN}}', SecretVerdict.plain],
  ])('classifies %s=%j as %s', (name, value, verdict) => {
    expect(importSecret.classify(name, value, '')).toBe(verdict);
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

describe('ImportSecretService and benign values real exports hold (2026-12-12)', () => {
  it('keeps camel-case path segments, URLs and template functions, and moves every key-named value (fix round 4)', () => {
    const file = checkOf([
      {
        request: {
          method: 'POST',
          url: 'https://rapidapi.example/connect/JIRA/moveScreenFieldByNeighbours?count={{random_int(1,20)}}',
          json: {
            propertyKey: 'comment-prop',
            merchantKey: 'abcdefgh',
            image: 'https://logo.clearbit.com/jira.atlassian.com?s=128',
          },
        },
      },
    ]);

    const outcome = importSecret.moveSecrets(file, noEnvironments);

    expect(outcome.file.steps[0]?.request?.url).toBe(file.steps[0]?.request?.url);
    expect(outcome.file.steps[0]?.request?.json).toEqual({
      propertyKey: '{{env.RUNSCOPE_PROPERTY_KEY}}',
      merchantKey: '{{env.RUNSCOPE_MERCHANT_KEY}}',
      image: 'https://logo.clearbit.com/jira.atlassian.com?s=128',
    });
  });

  it('still moves a credential: by a credential name, and a token by its shape under any name', () => {
    const file = checkOf([
      {
        request: {
          method: 'POST',
          url: `https://api.example.com/x/${highEntropy}`,
          json: { apiKey: 'short', jiraPassword: 'hunter2', propertyKey: firstSentinel },
        },
      },
    ]);

    const outcome = importSecret.moveSecrets(file, noEnvironments);

    expect(sentinels.scanTexts([JSON.stringify(outcome.file)])).toEqual([]);
    expect(JSON.stringify(outcome.file)).not.toContain(highEntropy);
    expect(JSON.stringify(outcome.file)).not.toContain('hunter2');
    expect(outcome.movedSecrets).toHaveLength(4);
  });
});

describe('ImportSecretService, the review probes (fix round 3)', () => {
  it('moves a hex functions key, a hex ?key=, a password with symbols and a hex merchantKey', () => {
    const probes = [
      '9f86d081884c7d659a2feaa0c55ad015',
      '9f86d081884c7d659a2feaa0c55ad016',
      'S3cr3t!Passw0rd#2024xyz',
      'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6',
    ];
    const [functionsKey = '', queryKey = '', password = '', merchantKey = ''] = probes;
    const file = checkOf([
      {
        request: {
          method: 'POST',
          url: `https://maps.example.test/geo?key=${queryKey}`,
          headers: { 'x-functions-key': functionsKey },
          json: { pwd: password, merchantKey },
        },
      },
    ]);

    const outcome = importSecret.moveSecrets(file, noEnvironments);

    const written = JSON.stringify(outcome.file);
    expect(probes.filter((probe) => written.includes(probe))).toEqual([]);
    expect(outcome.movedSecrets).toHaveLength(4);
  });
});

describe('ImportSecretService and basicAuth (2026-12-12)', () => {
  it('keeps templated basicAuth values and moves a literal password', () => {
    const file = checkOf([
      {
        request: {
          method: 'GET',
          url: 'https://api.example.com/me',
          basicAuth: { username: '{{ownerMail}}', password: 'hunter2' },
        },
      },
    ]);

    const outcome = importSecret.moveSecrets(file, noEnvironments);

    expect(outcome.file.steps[0]?.request?.basicAuth).toEqual({
      username: '{{ownerMail}}',
      password: '{{env.RUNSCOPE_PASSWORD}}',
    });
  });
});

describe('ImportSecretService and short name-flagged values', () => {
  it('moves a short name-flagged value only at its own site', () => {
    const file = checkOf([
      {
        request: { method: 'POST', path: '/tests/test', json: { kind: 'test', password: 'test' } },
      },
    ]);
    const environments: IMonitorEnvironmentsFile = {
      environments: { staging: { variables: { password: 'test', label: 'test' } } },
    };

    const outcome = importSecret.moveSecrets(file, environments);

    expect(outcome.file.steps[0]?.request).toMatchObject({
      path: '/tests/test',
      json: { kind: 'test', password: '{{env.RUNSCOPE_PASSWORD}}' },
    });
    expect(outcome.environments.environments.staging?.variables).toEqual({
      password: '{{env.RUNSCOPE_PASSWORD}}',
      label: 'test',
    });
    expect(outcome.movedSecrets.map((moved) => moved.sourcePath)).toEqual([
      '/steps/0/request/json/password',
      '/environments/staging/variables/password',
    ]);
  });

  it('moves a short name-flagged value at its own site in a later check only', () => {
    const first = importSecret.moveSecrets(
      checkOf([{ request: { method: 'GET', path: '/a', query: { token: 'abc' } } }]),
      noEnvironments,
    );
    const second = importSecret.moveSecrets(
      checkOf([{ request: { method: 'GET', path: '/abc', query: { ref: 'abc', token: 'abc' } } }]),
      noEnvironments,
      first.secretNames,
    );

    expect(second.file.steps[0]?.request).toMatchObject({
      path: '/abc',
      query: { ref: 'abc', token: '{{env.RUNSCOPE_TOKEN}}' },
    });
  });
});

describe('ImportSecretService, well-known headers (controller ruling 2026-12-11)', () => {
  it('keeps a well-known header value as written and still moves a Bearer token in one', () => {
    const file = checkOf([
      {
        request: {
          method: 'POST',
          url: 'https://api.example.com/token',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Accept: 'application/vnd.example.cards+json;v=2',
            'content-type': 'Bearer abc123',
          },
        },
      },
    ]);

    const outcome = importSecret.moveSecrets(file, noEnvironments);

    expect(outcome.file.steps[0]?.request?.headers).toEqual({
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/vnd.example.cards+json;v=2',
      'content-type': '{{env.RUNSCOPE_CONTENT_TYPE}}',
    });
  });

  it('exempts only a header: a body key, query, form field, variable and with entry named host or accept are moved', () => {
    const file = checkOf(
      [
        {
          request: {
            method: 'POST',
            url: `https://api.example.com/x?accept=${highEntropy}`,
            form: { host: highEntropy },
            json: { accept: highEntropy },
          },
        },
        { call: 'cards.retrieve', with: { host: highEntropy } },
      ],
      { accept: highEntropy },
    );

    const outcome = importSecret.moveSecrets(file, noEnvironments);

    expect(JSON.stringify(outcome.file)).not.toContain(highEntropy);
    expect(outcome.movedSecrets.map(({ sourcePath }) => sourcePath)).toHaveLength(5);
  });

  it('lists a value kept only by the header exemption for review', () => {
    const file = checkOf([
      {
        request: {
          method: 'GET',
          url: 'https://api.example.com/x',
          headers: { Accept: highEntropy },
        },
      },
    ]);

    const outcome = importSecret.moveSecrets(file, noEnvironments);

    expect(outcome.file.steps[0]?.request?.headers).toEqual({ Accept: highEntropy });
    expect(outcome.keptValues).toEqual([
      { name: 'Accept', sourcePath: '/steps/0/request/headers/Accept' },
    ]);
  });
});
