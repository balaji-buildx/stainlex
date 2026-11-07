import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { KeyPathService } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import {
  createOpenapiModule,
  type ISpecDocument,
  NodeRemoteDocumentFetcher,
} from '@stainlex/openapi';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { describe, expect, it } from 'vitest';

import { HttpMethod } from '../enums/http-method.enum.js';
import { EndpointAccountingService } from './endpoint-accounting.service.js';
import { EndpointShapeService } from './endpoint-shape.service.js';
import { MediaTypeChoiceService } from './media-type-choice.service.js';
import { SchemaDiagnosticService } from './schema-diagnostic.service.js';
import { buildInlineSdkModel } from './sdk-model-build.spec-support.js';
import { TargetAttributeService } from './target-attribute.service.js';
import { createUploadSchemaWalkService } from './type-reference.spec-support.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/acme/m0/', import.meta.url),
);
const openapiModule = createOpenapiModule(
  createSourcePositionsModule().yamlSourceService,
  new NodeRemoteDocumentFetcher(null),
);
const endpointAccountingService = new EndpointAccountingService(
  openapiModule.specPointerService,
  new KeyPathService(),
  new EndpointShapeService(
    openapiModule.specPointerService,
    openapiModule.referenceResolverService,
    new SchemaDiagnosticService(openapiModule.specPointerService),
    new MediaTypeChoiceService(
      new TargetAttributeService(),
      new SchemaDiagnosticService(openapiModule.specPointerService),
      openapiModule.specPointerService,
      createUploadSchemaWalkService(openapiModule),
    ),
  ),
);
const accountingDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/sdk-model/accounting/', import.meta.url),
);
const accountingSpec = readFileSync(join(accountingDirectory, 'openapi.yml'), 'utf8');
const accountingConfig = readFileSync(join(accountingDirectory, 'stainless.yml'), 'utf8');

/**
 * Replaces the accounting fixture's `unspecified_endpoints` entries.
 *
 * @param entries - the new entries, each already a YAML list item.
 * @returns the config text.
 */
function withUnspecified(entries: readonly string[]): string {
  return accountingConfig.replace(
    /unspecified_endpoints:\n(?: {2}- .*\n)+/,
    `unspecified_endpoints:\n${entries.join('\n')}\n`,
  );
}

/**
 * Loads the acme M0 spec, failing the test if loading reported anything.
 *
 * @returns the loaded spec.
 */
async function loadSpec(): Promise<ISpecDocument> {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const spec = await openapiModule.specLoaderService.load(
    {
      specPaths: [join(fixtureDirectory, 'openapi.yml')],
      allowRemoteRefs: false,
      readPaths: [],
      transforms: [],
      configPositions: null,
    },
    collector,
  );
  expect(collector.list()).toEqual([]);
  if (spec === null) {
    throw new Error('openapi.yml did not load');
  }
  return spec;
}

describe('EndpointAccountingService', () => {
  it('lists every spec endpoint in path source order', async () => {
    const endpoints = endpointAccountingService.listEndpoints(
      await loadSpec(),
      new DiagnosticCollector(diagnosticCatalogue),
      ['typescript'],
    );

    expect(endpoints.map((endpoint) => [endpoint.httpMethod, endpoint.path])).toEqual([
      [HttpMethod.get, '/accounts/{account_id}'],
      [HttpMethod.post, '/accounts'],
      [HttpMethod.get, '/internal/health'],
    ]);
  });

  it('reports each unbound endpoint as Endpoint/NotConfigured and counts the bound ones', async () => {
    const spec = await loadSpec();
    const collector = new DiagnosticCollector(diagnosticCatalogue);
    const endpoints = endpointAccountingService.listEndpoints(spec, collector, ['typescript']);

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

  it('f6-acceptance-2: 40 operations, 30 configured, 5 unspecified: 5 NotConfigured, 5 IsIgnored, configured_endpoints 30', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(accountingSpec, accountingConfig);

    const accountingFindings = diagnostics
      .filter(({ code }) => code.startsWith('Endpoint/'))
      .map(({ code, severity, location }) => [
        code,
        severity,
        location.spec?.jsonPointer,
        location.config?.keyPath,
      ]);
    expect(accountingFindings).toEqual([
      ['Endpoint/IsIgnored', 'note', '/paths/~1things16/get', 'unspecified_endpoints[0]'],
      ['Endpoint/IsIgnored', 'note', '/paths/~1things16/post', 'unspecified_endpoints[1]'],
      ['Endpoint/IsIgnored', 'note', '/paths/~1things17/get', 'unspecified_endpoints[2]'],
      ['Endpoint/IsIgnored', 'note', '/paths/~1things17/post', 'unspecified_endpoints[3]'],
      ['Endpoint/IsIgnored', 'note', '/paths/~1things18/get', 'unspecified_endpoints[4]'],
      ['Endpoint/NotConfigured', 'note', '/paths/~1things18/post', undefined],
      ['Endpoint/NotConfigured', 'note', '/paths/~1things19/get', undefined],
      ['Endpoint/NotConfigured', 'note', '/paths/~1things19/post', undefined],
      ['Endpoint/NotConfigured', 'note', '/paths/~1things20/get', undefined],
      ['Endpoint/NotConfigured', 'note', '/paths/~1things20/post', undefined],
    ]);
    expect(model.configuredEndpointCount).toBe(30);
  });

  it('an endpoint both configured and unspecified is Endpoint/BothSpecifiedAndUnspecified and still generated', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      accountingSpec,
      withUnspecified(['  - get /things01']),
    );

    expect(
      diagnostics
        .filter(({ code }) => code === 'Endpoint/BothSpecifiedAndUnspecified')
        .map(({ severity, location }) => [severity, location.config?.keyPath]),
    ).toEqual([['error', 'unspecified_endpoints[0]']]);
    expect(diagnostics.map(({ code }) => code)).not.toContain('Endpoint/IsIgnored');
    expect(model.resources[0]?.methods.map(({ name }) => name)).toEqual(['list', 'create']);
    expect(model.configuredEndpointCount).toBe(30);
  });

  it('a repeated unspecified entry is reported once', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      accountingSpec,
      withUnspecified(['  - get /things16', '  - get /things16']),
    );

    expect(
      diagnostics
        .filter(({ code }) => code === 'Endpoint/IsIgnored')
        .map(({ location }) => location.config?.keyPath),
    ).toEqual(['unspecified_endpoints[0]']);
  });

  it('an unspecified entry that is not a spec endpoint is Endpoint/NotFound', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      accountingSpec,
      withUnspecified(['  - get /nope', '  - get /things16']),
    );

    expect(
      diagnostics
        .filter(({ code }) => code === 'Endpoint/NotFound' || code === 'Endpoint/IsIgnored')
        .map(({ code, location }) => [code, location.config?.keyPath]),
    ).toEqual([
      ['Endpoint/NotFound', 'unspecified_endpoints[0]'],
      ['Endpoint/IsIgnored', 'unspecified_endpoints[1]'],
    ]);
  });
});
