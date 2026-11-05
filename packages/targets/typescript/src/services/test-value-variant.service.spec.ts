import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import {
  createSdkModelModule,
  type IObjectTypeReference,
  type IPrimitiveTypeReference,
  type ISdkModel,
  type IUnionTypeReference,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import type { IUnwritableShape } from '@stainlex/writer-kit';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { ITestValueContext } from '../interfaces/i-test-value-context.js';
import {
  buildRequestContext,
  testValueParts,
  testValueService,
} from './test-value.spec-support.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../../test/fixtures/sdk-model/test-values/', import.meta.url),
);

/** Builds the SDK model of the test-values fixture; these tests use none of its models. */
async function buildModel(): Promise<ISdkModel> {
  const { yamlSourceService } = createSourcePositionsModule();
  const configModule = createConfigModule(yamlSourceService);
  const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
  const { sdkModelBuilderService } = createSdkModelModule(openapiModule, configModule);
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const configDocument = configModule.configLoaderService.load(
    join(fixtureDirectory, 'stainless.yml'),
    collector,
  );
  const config = configModule.configValidationService.validate(configDocument, collector);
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
  if (config === null || spec === null) {
    throw new Error('the test-values fixture did not load');
  }
  return sdkModelBuilderService.build(
    {
      spec,
      configDocument,
      config,
      editions: configModule.editionService.resolve(config, collector, configDocument.positions),
      extensionScanTargets: { enabledTargets: [], generatedTargets: [] },
      reservedTypeNames: [],
    },
    collector,
  );
}

/** A string no value can be derived for: its pattern holds a lookahead. */
const refusedText: IPrimitiveTypeReference = {
  kind: TypeReferenceKind.primitive,
  primitive: PrimitiveKind.string,
  format: null,
  constraints: {
    minimum: null,
    maximum: null,
    isMinimumExclusive: false,
    isMaximumExclusive: false,
    minLength: null,
    maxLength: null,
    pattern: '^(?=a)b$',
  },
  isNullable: false,
};

/** An object whose one required property, `child`, is of the type given. */
const holding = (child: TypeReference): IObjectTypeReference => ({
  kind: TypeReferenceKind.object,
  properties: [
    {
      wireName: 'child',
      specPointer: '',
      type: child,
      isRequired: true,
      isReadOnly: false,
      description: null,
      paginationPurpose: null,
      deprecation: null,
      excludedTargets: [],
      terraform: null,
    },
  ],
  additionalProperties: null,
  composedModels: [],
  unmergedTypes: [],
  objectConstraints: null,
  isNullable: false,
  isEmptyObject: false,
  nestedName: null,
  namingOverrides: [],
  hasArraySuffix: false,
});

/**
 * A union nested `depth` deep whose every variant refuses: a string no value matches, and an object
 * holding the next union down, which ends in that string.
 */
const nestRefusingUnions = (depth: number, isExclusive: boolean): TypeReference =>
  depth === 0
    ? refusedText
    : ({
        kind: TypeReferenceKind.union,
        variants: [refusedText, holding(nestRefusingUnions(depth - 1, isExclusive))].map(
          (type) => ({
            name: 'Variant',
            type,
            discriminatorValue: null,
            deprecation: null,
            reference: null,
            excludedTargets: [],
            namingOverrides: [],
          }),
        ),
        discriminatorProperty: null,
        isExclusive,
        isNullable: false,
        namingOverrides: [],
      } satisfies IUnionTypeReference);

describe('the cost of choosing a union variant (m6)', () => {
  let model: ISdkModel;

  beforeAll(async () => {
    model = await buildModel();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([false, true])(
    'derives each variant once per level, so unions that all refuse cost linearly in their depth (exclusive: %s)',
    (isExclusive) => {
      const depth = 10;
      const shapes: IUnwritableShape[] = [];
      const context: ITestValueContext = {
        ...buildRequestContext(model, false),
        findings: { shapes, subject: 'method things.create', specPointer: null },
      };
      const refusals = vi.spyOn(testValueParts.testValueFindingService, 'recordValueRefusal');

      testValueService.renderValue(nestRefusingUnions(depth, isExclusive), 'value', context);

      expect(refusals).toHaveBeenCalledTimes(depth + 1);
    },
  );
});
