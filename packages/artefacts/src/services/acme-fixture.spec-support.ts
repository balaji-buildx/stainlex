import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule } from '@stainlex/openapi';
import { createSdkModelModule } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';

import type { IAcmeFixture } from '../interfaces/i-acme-fixture.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/acme/m0/', import.meta.url),
);

/**
 * Builds the SDK model and config of the acme M0 fixture through the real pipeline, so the
 * artefact specs run against the names, hashes and counts the SDK model really produces.
 *
 * @returns the fixture's directory, validated config and SDK model.
 * @throws Error when the fixture does not load, which is a broken checkout rather than a finding.
 */
export function loadAcmeFixture(): IAcmeFixture {
  const { yamlSourceService } = createSourcePositionsModule();
  const configModule = createConfigModule(yamlSourceService);
  const openapiModule = createOpenapiModule(yamlSourceService);
  const { sdkModelBuilderService } = createSdkModelModule(configModule, openapiModule);
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const configDocument = configModule.configLoaderService.load(
    join(fixtureDirectory, 'stainless.yml'),
  );
  const config = configModule.configValidationService.validate(configDocument, collector);
  const spec = openapiModule.specLoaderService.load(
    join(fixtureDirectory, 'openapi.yml'),
    collector,
  );
  if (config === null || spec === null) {
    throw new Error('the acme M0 fixture did not load');
  }
  const editions = configModule.editionService.resolve(config, collector, configDocument.positions);
  const model = sdkModelBuilderService.build({ spec, configDocument, config, editions }, collector);
  return { directory: fixtureDirectory, config, spec, model };
}
