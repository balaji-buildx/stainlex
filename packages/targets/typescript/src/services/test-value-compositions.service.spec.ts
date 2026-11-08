import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import {
  type IArrayTypeReference,
  type IEnumTypeReference,
  type IObjectTypeReference,
  ModelNamingService,
  PrimitiveKind,
  TypeReferenceKind,
  createSdkModelModule,
} from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { beforeAll, describe, expect, it } from 'vitest';

import { TypePosition } from '../enums/type-position.enum.js';
import type { ITestValueParts } from '../interfaces/i-test-value-parts.js';
import type { ITestValueContext } from '../interfaces/i-test-value-context.js';
import { ComposedTypeService } from './composed-type.service.js';
import { IndexSignatureService } from './index-signature.service.js';
import { LiteralTypeService } from './literal-type.service.js';
import { PatternCharacterService } from './pattern-character.service.js';
import { PatternValueService } from './pattern-value.service.js';
import { ScalarCompositionService } from './scalar-composition.service.js';
import { ScalarValueService } from './scalar-value.service.js';
import { TestValueFindingService } from './test-value-finding.service.js';
import { FieldSelectionService } from './field-selection.service.js';
import { ObjectVariantService } from './object-variant.service.js';
import { TestValueListService } from './test-value-list.service.js';
import { TestValueObjectService } from './test-value-object.service.js';
import { testValueParts } from './test-value.spec-support.js';
import { TestValueService } from './test-value.service.js';
import { TypePositionService } from './type-position.service.js';
import { TypeScriptNamingService } from './typescript-naming.service.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../../test/fixtures/sdk-model/test-values/', import.meta.url),
);
const typePositionService = new TypePositionService(
  new TypeScriptNamingService(new ModelNamingService()),
);
const composedTypeService = new ComposedTypeService(
  typePositionService,
  new IndexSignatureService(),
  new ScalarCompositionService(),
);
const parts: ITestValueParts = {
  typeScriptNamingService: new TypeScriptNamingService(new ModelNamingService()),
  scalarValueService: new ScalarValueService(
    new LiteralTypeService(),
    new PatternValueService(new PatternCharacterService()),
  ),
  typePositionService,
  composedTypeService,
  testValueFindingService: new TestValueFindingService(),
  fieldSelectionService: new FieldSelectionService(),
  objectVariantService: new ObjectVariantService(),
  testValueEntryService: testValueParts.testValueEntryService,
  testValueVariantService: testValueParts.testValueVariantService,
  testValueMatchService: testValueParts.testValueMatchService,
  testValueOmissionService: testValueParts.testValueOmissionService,
};
const service = new TestValueService(
  parts,
  new TestValueObjectService(parts),
  new TestValueListService(parts),
);

/** Builds the SDK model of the test-values fixture, for a context that finds no shape. */
async function buildContext(): Promise<ITestValueContext> {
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
  const model = sdkModelBuilderService.build(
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
  return {
    includesOptional: true,
    model,
    typeScope: typePositionService.buildScope(TypePosition.request, model.models),
    isCoerced: false,
    modelsInProgress: [],
    findings: null,
  };
}

const letter = (value: string): IEnumTypeReference => ({
  kind: TypeReferenceKind.enum,
  primitive: PrimitiveKind.string,
  members: [{ value, name: null, description: null, deprecation: null }],
  isNullable: false,
  isNominal: false,
  namingOverrides: [],
});
const listOf = (items: IEnumTypeReference): IArrayTypeReference => ({
  kind: TypeReferenceKind.array,
  items,
  minItems: null,
  maxItems: null,
  isNullable: false,
  namingOverrides: [],
});
const composedLists = (...lists: IArrayTypeReference[]): IObjectTypeReference => ({
  kind: TypeReferenceKind.object,
  properties: [],
  additionalProperties: null,
  isClosed: false,
  composedModels: [],
  unmergedTypes: lists,
  objectConstraints: null,
  isEmptyObject: false,
  nestedName: null,
  isNullable: false,
  namingOverrides: [],
  hasArraySuffix: false,
});

describe('TestValueService with an allOf of lists, when no finding is being collected', () => {
  let context: ITestValueContext;

  beforeAll(async () => {
    context = await buildContext();
  });

  it('throws for lists whose items share no value, because the finder refuses the shape first', () => {
    const composed = composedLists(listOf(letter('a')), listOf(letter('b')));

    expect(() => service.renderValue(composed, 'tags', context)).toThrow(
      /its list parts' items conflict: its enums and constants share no value/,
    );
  });

  it('is the one list the parts share, for lists whose items share a value', () => {
    const composed = composedLists(listOf(letter('a')), listOf(letter('a')));

    expect(service.renderValue(composed, 'tags', context)).toBe("['a']");
  });
});
