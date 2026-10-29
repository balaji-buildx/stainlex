import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule } from '@stainlex/openapi';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { describe, expect, it } from 'vitest';

import { HttpMethod } from '../enums/http-method.enum.js';
import { ParameterLocation } from '../enums/parameter-location.enum.js';
import type { IEndpoint } from '../interfaces/i-endpoint.js';
import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import { MethodParameterService } from './method-parameter.service.js';
import { TypeReferenceService } from './type-reference.service.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/acme/m0/', import.meta.url),
);
const openapiModule = createOpenapiModule(createSourcePositionsModule().yamlSourceService);
const methodParameterService = new MethodParameterService(
  new TypeReferenceService(openapiModule.referenceResolverService),
);

/**
 * Builds a schema context over the acme M0 spec with no declared models.
 *
 * @returns the context.
 */
function loadContext(): ISchemaContext {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const spec = openapiModule.specLoaderService.load(
    join(fixtureDirectory, 'openapi.yml'),
    collector,
  );
  if (spec === null) {
    throw new Error('openapi.yml did not load');
  }
  return { spec, collector, modelNamesByReference: new Map() };
}

const cardEndpoint: IEndpoint = {
  httpMethod: HttpMethod.get,
  path: '/accounts/{account_id}/cards/{card_id}',
  key: 'get /accounts/{account_id}/cards/{card_id}',
  pathItem: {
    parameters: [
      { name: 'account_id', in: 'path', required: true, schema: { type: 'string' } },
      { name: 'expand', in: 'query', schema: { type: 'string' } },
    ],
  },
  operation: {
    parameters: [
      { name: 'card_id', in: 'path', required: true, schema: { type: 'string' } },
      { name: 'expand', in: 'query', required: true, schema: { type: 'boolean' } },
      { $ref: '#/components/parameters/Nope' },
    ],
  },
};

describe('MethodParameterService', () => {
  it('makes only the last path placeholder positional and lets the operation override the path item', () => {
    const parameters = methodParameterService.buildParameters(cardEndpoint, loadContext());

    expect(
      parameters.map((parameter) => [
        parameter.wireName,
        parameter.location,
        parameter.isRequired,
        parameter.isPositional,
      ]),
    ).toEqual([
      ['account_id', ParameterLocation.path, true, false],
      ['expand', ParameterLocation.query, true, false],
      ['card_id', ParameterLocation.path, true, true],
    ]);
  });

  it('flattens a JSON object body into one body parameter per property', () => {
    const context = loadContext();
    const createEndpoint = context.spec.document.paths?.['/accounts']?.post;
    if (createEndpoint === undefined) {
      throw new Error('post /accounts is missing from the fixture');
    }

    const parameters = methodParameterService.buildParameters(
      {
        httpMethod: HttpMethod.post,
        path: '/accounts',
        key: 'post /accounts',
        pathItem: {},
        operation: createEndpoint,
      },
      context,
    );

    expect(parameters.map((parameter) => [parameter.wireName, parameter.isRequired])).toEqual([
      ['name', true],
      ['nickname', false],
    ]);
  });
});
