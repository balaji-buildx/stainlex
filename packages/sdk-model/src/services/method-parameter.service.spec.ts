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
import { createTypeReferenceService, defaultCasing } from './type-reference.spec-support.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/acme/m0/', import.meta.url),
);
const openapiModule = createOpenapiModule(createSourcePositionsModule().yamlSourceService);
const methodParameterService = new MethodParameterService(
  createTypeReferenceService(openapiModule),
);

/**
 * Builds a schema context over a spec with no declared models.
 *
 * @param specPath - the spec to load; the acme M0 spec by default.
 * @returns the context.
 */
async function loadContext(
  specPath = join(fixtureDirectory, 'openapi.yml'),
): Promise<ISchemaContext> {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const spec = await openapiModule.specLoaderService.load(
    { specPaths: [specPath], allowRemoteRefs: false, transforms: [], configPositions: null },
    collector,
  );
  if (spec === null) {
    throw new Error(`${specPath} did not load`);
  }
  return {
    spec,
    collector,
    reportedSchemaFindings: new Set(),
    modelNamesByReference: new Map(),
    isVariantTitleFirst: false,
    sharedTypes: null,
    modelNamesByShape: new Map<string, string>(),
    ownModelPointer: null,
    casing: defaultCasing,
  };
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
  it('makes only the last path placeholder positional and lets the operation override the path item', async () => {
    const parameters = methodParameterService.buildParameters(cardEndpoint, await loadContext());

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

  it('flattens a JSON object body into one body parameter per property', async () => {
    const context = await loadContext();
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

  it('flattens a request body whose schema is an alias of another schema', async () => {
    const context = await loadContext(
      fileURLToPath(
        new URL('../../../../test/fixtures/sdk-model/reference-chain.yaml', import.meta.url),
      ),
    );
    const createOperation = context.spec.document.paths?.['/accounts']?.post;
    if (createOperation === undefined) {
      throw new Error('post /accounts is missing from the fixture');
    }

    const parameters = methodParameterService.buildParameters(
      {
        httpMethod: HttpMethod.post,
        path: '/accounts',
        key: 'post /accounts',
        pathItem: {},
        operation: createOperation,
      },
      context,
    );

    expect(
      parameters.map((parameter) => [parameter.wireName, parameter.location, parameter.isRequired]),
    ).toEqual([['name', ParameterLocation.body, true]]);
    expect(context.collector.list()).toEqual([]);
  });
});
