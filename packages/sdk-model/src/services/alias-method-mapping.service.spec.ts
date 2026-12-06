import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createConfigModule, type IMethodConfig, KeyPathService } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { describe, expect, it } from 'vitest';

import type { IFixtureBuild } from '../interfaces/i-fixture-build.js';
import type { IMethodDeclaration } from '../interfaces/i-method-declaration.js';
import type { IResourceScope } from '../interfaces/i-resource-scope.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';
import { AliasMethodMappingService } from './alias-method-mapping.service.js';
import { ConfigKeyOrderService } from './config-key-order.service.js';
import { ArrayFormat } from '../enums/array-format.enum.js';
import { NestedFormat } from '../enums/nested-format.enum.js';
import { MethodConfigReadService } from './method-config-read.service.js';
import { buildInlineSdkModel } from './sdk-model-build.spec-support.js';
import { TargetAttributeService } from './target-attribute.service.js';
import { defaultCasing } from './type-reference.spec-support.js';

const fixtureDirectory = new URL(
  '../../../../test/fixtures/sdk-model/resource-tree/',
  import.meta.url,
);
const specPath = fileURLToPath(new URL('openapi.yml', fixtureDirectory));
const configPath = fileURLToPath(new URL('stainless.yml', fixtureDirectory));
const { yamlSourceService } = createSourcePositionsModule();
const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
const configModule = createConfigModule(yamlSourceService);
const keyPathService = new KeyPathService();
const aliasMethodMappingService = new AliasMethodMappingService(
  new MethodConfigReadService(keyPathService, new TargetAttributeService()),
);
const scope: IResourceScope = {
  keyTokens: ['resources', 'accounts'],
  config: { methods: { retrieve: 'get /accounts/{account_id}' } },
  typePrefix: 'Account',
  excludedTargets: [],
  droppedMethodNames: [],
};

/**
 * Builds the resource-tree fixture's build context and its `accounts.retrieve` method, the bound
 * target the aliases point at. The context's collector is fresh, so a spec sees only its own findings.
 *
 * @returns the context and the bound method.
 */
async function loadFixture(): Promise<IFixtureBuild> {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const configDocument = configModule.configLoaderService.load(configPath, collector);
  const config = configModule.configValidationService.validate(configDocument, collector);
  const spec = await openapiModule.specLoaderService.load(
    {
      specPaths: [specPath],
      allowRemoteRefs: false,
      readPaths: [],
      transforms: [],
      configPositions: null,
    },
    collector,
  );
  const { model } = await buildInlineSdkModel(
    readFileSync(specPath, 'utf8'),
    readFileSync(configPath, 'utf8'),
  );
  const retrieve = model.resources
    .find(({ name }) => name === 'accounts')
    ?.methods.find(({ name }) => name === 'retrieve');
  if (spec === null || config === null || retrieve === undefined) {
    throw new Error('the resource-tree fixture did not load');
  }
  const context: ISdkModelBuildContext = {
    spec,
    querySettings: {
      arrayFormat: ArrayFormat.comma,
      nestedFormat: NestedFormat.brackets,
      targetDefaults: [],
    },
    clientAuthHeaderNamesByEndpoint: new Map(),
    configDocument,
    config,
    keyOrder: new ConfigKeyOrderService(keyPathService).index(configDocument.positions),
    endpointsByKey: new Map(),
    specMethodDeclarations: [],
    declaredModelNames: new Set(),
    claimedTypeNames: new Set(),
    claimedTypeNamesByFamily: new Map(),
    leftOutEndpointKeys: new Set<string>(),
    collector: new DiagnosticCollector(diagnosticCatalogue),
    reportedSchemaFindings: new Set(),
    modelNamesByReference: new Map(),
    modelNamesByLink: new Map(),
    modelNamesByDuplicatePointer: new Map(),
    propertyOnlyNullableReferences: new Set<string>(),
    isVariantTitleFirst: false,
    namingOverrideCarriers: new Map(),
    sharedTypes: null,
    ownModelPointer: null,
    direction: null,
    isMultipartBody: false,
    casing: defaultCasing,
    reservedTypeNames: [],
    generatedTargets: ['typescript'],
  };
  return { context, retrieve };
}

/** Declares method `name` of `accounts` with this config, located at the fixture retrieve key. */
function declare(
  context: ISdkModelBuildContext,
  name: string,
  declaration: IMethodConfig,
): IMethodDeclaration {
  return {
    resourceKeyTokens: scope.keyTokens,
    name,
    declaration,
    location: keyPathService.locateConfigKey(context.configDocument, [
      ...scope.keyTokens,
      'methods',
      'retrieve',
    ]),
    annotationPointer: null,
  };
}

describe('AliasMethodMappingService', () => {
  it('leaves a method that is not an alias to the http mapping', async () => {
    const { context, retrieve } = await loadFixture();
    const method = declare(context, 'get', { endpoint: 'get /accounts/{account_id}' });

    const mapped = aliasMethodMappingService.mapAliasMethod(
      scope,
      method,
      new Map([['retrieve', retrieve]]),
      context,
    );

    expect(mapped).toBeNull();
    expect(context.collector.list()).toEqual([]);
  });

  it('maps an alias onto its bound target under its own name', async () => {
    const { context, retrieve } = await loadFixture();
    const method = declare(context, 'get', { type: 'alias', to: 'retrieve' });

    const mapped = aliasMethodMappingService.mapAliasMethod(
      scope,
      method,
      new Map([['retrieve', retrieve]]),
      context,
    );

    expect(mapped).toEqual({ ...retrieve, name: 'get', aliasOf: 'retrieve' });
    expect(context.collector.list()).toEqual([]);
  });

  it('raises Method/AliasTargetInvalid for an alias that names no method', async () => {
    const { context, retrieve } = await loadFixture();
    const method = declare(context, 'get', { type: 'alias', to: 'missing' });

    const mapped = aliasMethodMappingService.mapAliasMethod(
      scope,
      method,
      new Map([['retrieve', retrieve]]),
      context,
    );

    expect(mapped).toBeNull();
    expect(context.collector.list().map(({ code }) => code)).toEqual(['Method/AliasTargetInvalid']);
  });

  it('refuses the keys an alias cannot apply: endpoint never, the overrides not yet', async () => {
    const { context, retrieve } = await loadFixture();
    const method = declare(context, 'get', {
      type: 'alias',
      to: 'retrieve',
      endpoint: 'get /accounts/legacy',
      unwrap_response: 'data',
    });

    aliasMethodMappingService.mapAliasMethod(
      scope,
      method,
      new Map([['retrieve', retrieve]]),
      context,
    );

    expect(context.collector.list().map(({ code }) => code)).toEqual([
      'Config/KeyNotApplicable',
      'Config/NotYetHonoured',
    ]);
  });
});
