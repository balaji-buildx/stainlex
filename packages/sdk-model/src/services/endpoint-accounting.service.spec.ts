import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule, type ISpecDocument } from '@stainlex/openapi';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { describe, expect, it } from 'vitest';

import { HttpMethod } from '../enums/http-method.enum.js';
import { EndpointAccountingService } from './endpoint-accounting.service.js';
import { JsonPointerService } from './json-pointer.service.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/acme/m0/', import.meta.url),
);
const openapiModule = createOpenapiModule(createSourcePositionsModule().yamlSourceService);
const endpointAccountingService = new EndpointAccountingService(new JsonPointerService());

/**
 * Loads the acme M0 spec, failing the test if loading reported anything.
 *
 * @returns the loaded spec.
 */
function loadSpec(): ISpecDocument {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const spec = openapiModule.specLoaderService.load(
    join(fixtureDirectory, 'openapi.yml'),
    collector,
  );
  expect(collector.list()).toEqual([]);
  if (spec === null) {
    throw new Error('openapi.yml did not load');
  }
  return spec;
}

describe('EndpointAccountingService', () => {
  it('lists every spec endpoint in path source order', () => {
    const endpoints = endpointAccountingService.listEndpoints(loadSpec());

    expect(endpoints.map((endpoint) => [endpoint.httpMethod, endpoint.path])).toEqual([
      [HttpMethod.get, '/accounts/{account_id}'],
      [HttpMethod.post, '/accounts'],
      [HttpMethod.get, '/internal/health'],
    ]);
  });

  it('reports each unbound endpoint as Endpoint/NotConfigured and counts the bound ones', () => {
    const spec = loadSpec();
    const endpoints = endpointAccountingService.listEndpoints(spec);
    const collector = new DiagnosticCollector(diagnosticCatalogue);

    const configuredEndpointCount = endpointAccountingService.reportNotConfigured(
      spec,
      endpoints,
      new Set(['get /accounts/{account_id}']),
      collector,
    );

    expect(configuredEndpointCount).toBe(1);
    expect(
      collector
        .list()
        .map((diagnostic) => [diagnostic.code, diagnostic.location.spec?.jsonPointer]),
    ).toEqual([
      ['Endpoint/NotConfigured', '/paths/~1accounts/post'],
      ['Endpoint/NotConfigured', '/paths/~1internal~1health/get'],
    ]);
  });

  it('toEndpointKey writes the config shorthand of an endpoint', () => {
    expect(endpointAccountingService.toEndpointKey(HttpMethod.post, '/accounts')).toBe(
      'post /accounts',
    );
  });
});
