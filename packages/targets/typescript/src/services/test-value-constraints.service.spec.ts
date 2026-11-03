import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import {
  createSdkModelModule,
  type IArrayTypeReference,
  type IObjectTypeReference,
  type IPrimitiveTypeReference,
  type IValueConstraintsModel,
  ModelNamingService,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';
import { beforeAll, describe, expect, it } from 'vitest';

import { noValueConstraints } from '../constants/no-value-constraints.constant.js';
import { TypePosition } from '../enums/type-position.enum.js';
import type { ITestValueContext } from '../interfaces/i-test-value-context.js';
import type { ITestValueFindings } from '../interfaces/i-test-value-findings.js';
import { ComposedTypeService } from './composed-type.service.js';
import { IndexSignatureService } from './index-signature.service.js';
import { LiteralTypeService } from './literal-type.service.js';
import { PatternCharacterService } from './pattern-character.service.js';
import { PatternValueService } from './pattern-value.service.js';
import { ScalarCompositionService } from './scalar-composition.service.js';
import { ScalarValueService } from './scalar-value.service.js';
import { TestValueService } from './test-value.service.js';
import { TypePositionService } from './type-position.service.js';
import { TypeScriptNamingService } from './typescript-naming.service.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../../test/fixtures/acme/m1/', import.meta.url),
);
const typePositionService = new TypePositionService();
const service = new TestValueService(
  new TypeScriptNamingService(new ModelNamingService()),
  new ScalarValueService(
    new LiteralTypeService(),
    new PatternValueService(new PatternCharacterService()),
  ),
  typePositionService,
  new ComposedTypeService(
    typePositionService,
    new IndexSignatureService(),
    new ScalarCompositionService(),
  ),
);

/**
 * Builds the SDK model of the acme M1 buildable fixture through the real pipeline, so the declared
 * `CardStatus` enum model is the one the writer sees.
 */
async function buildContext(): Promise<ITestValueContext> {
  const { yamlSourceService } = createSourcePositionsModule();
  const configModule = createConfigModule(yamlSourceService);
  const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
  const { sdkModelBuilderService } = createSdkModelModule(openapiModule, configModule);
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const configDocument = configModule.configLoaderService.load(
    join(fixtureDirectory, 'stainless.buildable.yml'),
    collector,
  );
  const config = configModule.configValidationService.validate(configDocument, collector);
  const spec = await openapiModule.specLoaderService.load(
    {
      specPaths: [join(fixtureDirectory, 'openapi/models.yaml')],
      allowRemoteRefs: false,
      readPaths: [],
      transforms: [],
      configPositions: null,
    },
    collector,
  );
  if (config === null || spec === null) {
    throw new Error('the acme M1 fixture did not load');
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
    modelsInProgress: [],
    findings: null,
  };
}

const text: IPrimitiveTypeReference = {
  kind: TypeReferenceKind.primitive,
  primitive: PrimitiveKind.string,
  format: null,
  constraints: null,
  isNullable: false,
};

describe('TestValueService with the schema’s formats, bounds, lengths and items (F35, D41)', () => {
  let context: ITestValueContext;

  beforeAll(async () => {
    context = await buildContext();
  });

  const constrained = (
    primitive: PrimitiveKind,
    format: string | null,
    constraints: Partial<IValueConstraintsModel>,
  ): IPrimitiveTypeReference => ({
    ...text,
    primitive,
    format,
    constraints: { ...noValueConstraints, ...constraints },
  });
  const listOf = (
    items: TypeReference,
    minItems: number | null,
    maxItems: number | null,
  ): IArrayTypeReference => ({
    kind: TypeReferenceKind.array,
    items,
    minItems,
    maxItems,
    isNullable: false,
    namingOverrides: [],
  });

  it('gives a limit with minimum 1 the value 1, and a uuid, an email and a date-time their values', () => {
    expect(
      service.renderValue(
        constrained(PrimitiveKind.integer, null, { minimum: 1 }),
        'limit',
        context,
      ),
    ).toBe('1');
    expect(service.renderValue(constrained(PrimitiveKind.string, 'uuid', {}), 'id', context)).toBe(
      "'00000000-0000-4000-8000-000000000000'",
    );
    expect(service.renderValue(constrained(PrimitiveKind.string, 'email', {}), 'to', context)).toBe(
      "'user@example.com'",
    );
    expect(
      service.renderValue(constrained(PrimitiveKind.string, 'date-time', {}), 'at', context),
    ).toBe("'2024-01-01T00:00:00Z'");
  });

  it('gives a list of max(minItems, 1) items cut to maxItems, and none for maxItems 0', () => {
    expect(service.renderValue(listOf(text, 2, null), 'tags', context)).toBe("['tags', 'tags']");
    expect(service.renderValue(listOf(text, null, null), 'tags', context)).toBe("['tags']");
    expect(service.renderValue(listOf(text, 3, 2), 'tags', context)).toBe("['tags', 'tags']");
    expect(service.renderValue(listOf(text, null, 0), 'tags', context)).toBe('[]');
  });

  it('gives a list item its own constraints', () => {
    const codes = listOf(
      constrained(PrimitiveKind.string, null, { pattern: '^[A-Z]{3}$' }),
      2,
      null,
    );

    expect(service.renderValue(codes, 'codes', context)).toBe("['AAA', 'AAA']");
  });

  it('records a pattern with no value as a testValue shape at the spec pointer, and leaves it out', () => {
    const shapes: IUnwritableShape[] = [];
    const findings: ITestValueFindings = {
      shapes,
      subject: 'parameter code of method items.list',
      specPointer: '/paths/~1items/get/parameters/0',
    };
    const backReference = constrained(PrimitiveKind.string, null, { pattern: '^(a)\\1$' });

    expect(service.renderValue(backReference, 'code', { ...context, findings })).toBeNull();
    expect(shapes).toEqual([
      {
        kind: UnwritableShapeKind.testValue,
        specPointer: '/paths/~1items/get/parameters/0',
        configKeyPath: null,
        owner: 'F35 (M2)',
        description:
          'parameter code of method items.list: code is a string whose pattern ^(a)\\1$ holds a lookaround, a back-reference, a Unicode property, or lengths that no value can meet, so no test value satisfies the spec',
      },
    ]);
  });

  it('throws for a pattern with no value when a test is being written, never writing a failing value', () => {
    const backReference = constrained(PrimitiveKind.string, null, { pattern: '^(a)\\1$' });

    expect(() => service.renderValue(backReference, 'code', context)).toThrow(
      /a test value for code yet: a string whose pattern .* the unwritable-shape finder refuses this before a test is written/,
    );
  });

  it('applies the format and lengths to the value of a composition of scalars', () => {
    const composed: IObjectTypeReference = {
      kind: TypeReferenceKind.object,
      properties: [],
      additionalProperties: null,
      composedModels: [],
      unmergedTypes: [
        constrained(PrimitiveKind.string, 'email', {}),
        constrained(PrimitiveKind.string, null, { maxLength: 20 }),
      ],
      isEmptyObject: false,
      nestedName: null,
      isNullable: false,
      namingOverrides: [],
      hasArraySuffix: false,
    };

    expect(service.renderValue(composed, 'contact', context)).toBe("'user@example.com'");
  });
});
