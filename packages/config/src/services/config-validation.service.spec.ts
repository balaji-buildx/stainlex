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
  const document = configModule.configLoaderService.load(join(fixtureDirectory, fixtureName));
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

  it('places a violation at the offending key', () => {
    const collector = new DiagnosticCollector(diagnosticCatalogue);
    const document = configModule.configLoaderService.load(
      join(fixtureDirectory, 'misspelled-target.yml'),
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
});
