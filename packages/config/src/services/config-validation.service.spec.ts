import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DiagnosticCollector,
  diagnosticCatalogue,
  DiagnosticSeverity,
  type IDiagnostic,
} from '@stainlex/diagnostics';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { describe, expect, it } from 'vitest';

import { createConfigModule } from '../config.module.js';
import type { IStainlessConfig } from '../interfaces/i-stainless-config.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/config/', import.meta.url),
);
const configModule = createConfigModule(createSourcePositionsModule().yamlSourceService);

interface IValidationOutcome {
  config: IStainlessConfig | null;
  diagnostics: readonly IDiagnostic[];
}

/**
 * Loads a fixture and validates it.
 *
 * @param fixtureName - file name under `test/fixtures/config/`.
 * @returns the validated config (or `null`) and every diagnostic raised.
 */
function validateFixture(fixtureName: string): IValidationOutcome {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const document = configModule.configLoaderService.load(
    join(fixtureDirectory, fixtureName),
    collector,
  );
  const config = configModule.configValidationService.validate(document, collector);
  return { config, diagnostics: collector.list() };
}

/**
 * Asserts that validating a fixture returns no config and exactly one schema error, for the
 * missing `organization`, at the start of the file.
 *
 * @param fixtureName - file name under `test/fixtures/config/`.
 */
function expectOnlyMissingOrganization(fixtureName: string): void {
  const { config, diagnostics } = validateFixture(fixtureName);

  expect(config).toBeNull();
  expect(diagnostics).toEqual([
    {
      code: 'Config/SchemaViolation',
      severity: DiagnosticSeverity.error,
      message: "organization: must have required property 'organization'.",
      location: {
        spec: null,
        config: {
          file: join(fixtureDirectory, fixtureName),
          line: 1,
          column: 1,
          keyPath: 'organization',
        },
      },
      target: null,
      fix: null,
    },
  ]);
}

/**
 * Validates data in place of a fixture's own, keeping that fixture's (empty) positions.
 *
 * @param data - the parsed config to validate.
 * @returns the validated config (or `null`) and every diagnostic raised.
 */
function validateData(data: unknown): IValidationOutcome {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const document = configModule.configLoaderService.load(
    join(fixtureDirectory, 'empty.yml'),
    collector,
  );
  const config = configModule.configValidationService.validate({ ...document, data }, collector);
  return { config, diagnostics: collector.list() };
}

describe('ConfigValidationService', () => {
  it('an empty stainless.yml yields one schema error for organization and no exception', () => {
    expectOnlyMissingOrganization('empty.yml');
  });

  it('a stainless.yml holding only comments is treated as empty', () => {
    expectOnlyMissingOrganization('comments-only.yml');
  });

  it('returns the typed, frozen config and accepts keys the schema does not model', () => {
    const { config, diagnostics } = validateFixture('honoured-only.yml');

    expect(diagnostics).toEqual([]);
    expect(config?.organization.name).toBe('acme');
    expect(config?.targets?.typescript?.package_name).toBe('acme-sdk');
    expect(Object.isFrozen(config)).toBe(true);
    expect(Object.isFrozen(config?.organization)).toBe(true);
  });

  it.each([
    ['organization.docs', { organization: { name: 'acme', docs: null } }],
    ['organization.contact', { organization: { name: 'acme', contact: null } }],
    ['targets', { organization: { name: 'acme' }, targets: null }],
    ['targets.typescript', { organization: { name: 'acme' }, targets: { typescript: null } }],
    [
      'targets.typescript.package_name',
      { organization: { name: 'acme' }, targets: { typescript: { package_name: null } } },
    ],
    [
      'targets.typescript.skip',
      {
        organization: { name: 'acme' },
        targets: { typescript: { skip: null, package_name: 'x' } },
      },
    ],
  ])('rejects a null %s instead of typing it as present', (keyPath, data) => {
    const { config, diagnostics } = validateData(data);

    expect(config).toBeNull();
    expect(
      diagnostics.map((diagnostic) => [
        diagnostic.code,
        diagnostic.location.config?.keyPath,
        diagnostic.message,
      ]),
    ).toEqual([['Config/SchemaViolation', keyPath, `${keyPath}: must not be empty or null.`]]);
  });

  it('accepts a skipped target with no package_name, because only an enabled target needs one', () => {
    const { config, diagnostics } = validateData({
      organization: { name: 'acme' },
      targets: { typescript: { skip: true } },
    });

    expect(diagnostics).toEqual([]);
    expect(config?.targets?.typescript?.skip).toBe(true);
  });

  it('requires package_name of an enabled target, with one finding', () => {
    const { diagnostics } = validateData({
      organization: { name: 'acme' },
      targets: { typescript: { skip: false } },
    });

    expect(
      diagnostics.map((diagnostic) => [diagnostic.code, diagnostic.location.config?.keyPath]),
    ).toEqual([['Config/SchemaViolation', 'targets.typescript.package_name']]);
  });

  it('places a violation at the offending key', () => {
    const collector = new DiagnosticCollector(diagnosticCatalogue);
    const document = configModule.configLoaderService.load(
      join(fixtureDirectory, 'misspelled-target.yml'),
      collector,
    );
    const invalidDocument = {
      ...document,
      data: { organization: { name: 5 }, targets: { typescript: {} } },
    };

    expect(configModule.configValidationService.validate(invalidDocument, collector)).toBeNull();
    expect(
      collector.list().map((diagnostic) => [diagnostic.code, diagnostic.location.config?.keyPath]),
    ).toEqual([
      ['Config/SchemaViolation', 'organization.name'],
      ['Config/SchemaViolation', 'targets.typescript.package_name'],
    ]);
    expect(collector.list()[0]?.location.config?.line).toBe(2);
  });

  it('raises Config/DuplicateKey at the repeated key', () => {
    const { diagnostics } = validateFixture('duplicate-key.yml');

    expect(diagnostics).toEqual([
      expect.objectContaining({
        code: 'Config/DuplicateKey',
        severity: DiagnosticSeverity.error,
        location: {
          spec: null,
          config: {
            file: join(fixtureDirectory, 'duplicate-key.yml'),
            line: 3,
            column: 3,
            keyPath: 'organization.name',
          },
        },
      }),
    ]);
  });

  it('rejects an empty edition key and an undocumented normalizer or package manager', () => {
    const { config, diagnostics } = validateData({
      organization: { name: 'Acme' },
      edition: null,
      settings: { normalizer: 'v2' },
      targets: { typescript: { package_name: 'acme', options: { package_manager: 'bun' } } },
    });

    expect(config).toBeNull();
    expect(diagnostics.map((diagnostic) => diagnostic.location.config?.keyPath)).toEqual([
      'edition',
      'settings.normalizer',
      'targets.typescript.options.package_manager',
    ]);
  });

  it('accepts methods and models in shorthand and object form, typing environments and opts', () => {
    const { config, diagnostics } = validateData({
      organization: { name: 'acme' },
      environments: { production: 'https://api.acme.example' },
      client_settings: { opts: { api_key: { type: 'string', read_env: 'ACME_API_KEY' } } },
      resources: {
        accounts: {
          models: { account: 'Account', card: { openapi_uri: '#/components/schemas/Card' } },
          methods: { retrieve: 'get /accounts/{id}', list: { endpoint: 'get /accounts' } },
        },
      },
    });

    expect(diagnostics).toEqual([]);
    expect(config?.environments?.production).toBe('https://api.acme.example');
    expect(config?.client_settings?.opts?.api_key?.read_env).toBe('ACME_API_KEY');
    expect(config?.resources?.accounts?.methods?.retrieve).toBe('get /accounts/{id}');
  });

  it('rejects a client option with no type and a method that is neither a string nor an object', () => {
    const { config, diagnostics } = validateData({
      organization: { name: 'acme' },
      client_settings: { opts: { api_key: { read_env: 'ACME_API_KEY' } } },
      resources: { accounts: { methods: { retrieve: 42 } } },
    });

    expect(config).toBeNull();
    expect(diagnostics.map((diagnostic) => diagnostic.location.config?.keyPath)).toEqual([
      'client_settings.opts.api_key.type',
      'resources.accounts.methods.retrieve',
      'resources.accounts.methods.retrieve',
      'resources.accounts.methods.retrieve',
    ]);
  });
  it('types readme.example_requests.default and rejects a request with no endpoint, at the endpoint key', () => {
    const valid = validateData({
      organization: { name: 'acme' },
      readme: {
        example_requests: {
          default: {
            type: 'request',
            endpoint: 'post /accounts',
            params: { name: 'Jane', address: { city: 'Leeds', lines: ['1', '2'] }, nickname: null },
          },
        },
      },
    });
    const invalid = validateData({
      organization: { name: 'acme' },
      readme: { example_requests: { default: { type: 'request', params: { name: 'Jane' } } } },
    });

    expect(valid.diagnostics).toEqual([]);
    expect(valid.config?.readme?.example_requests?.default?.endpoint).toBe('post /accounts');
    expect(invalid.config).toBeNull();
    expect(invalid.diagnostics.map((diagnostic) => diagnostic.location.config?.keyPath)).toEqual([
      'readme.example_requests.default.endpoint',
    ]);
  });
});
