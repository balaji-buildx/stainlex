import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import {
  createSdkModelModule,
  type IConstantTypeReference,
  type IEnumTypeReference,
  type IUnionTypeReference,
  ModelNamingService,
  PrimitiveKind,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { beforeAll, describe, expect, it } from 'vitest';

import type { ITestValueContext } from '../interfaces/i-test-value-context.js';
import { LiteralTypeService } from './literal-type.service.js';
import { TestValueService } from './test-value.service.js';
import { TypeScriptNamingService } from './typescript-naming.service.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../../test/fixtures/acme/m1/', import.meta.url),
);
const service = new TestValueService(
  new TypeScriptNamingService(new ModelNamingService()),
  new LiteralTypeService(),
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
    },
    collector,
  );
  return { includesOptional: true, model, modelsInProgress: [] };
}

const roleEnum: IEnumTypeReference = {
  kind: TypeReferenceKind.enum,
  primitive: PrimitiveKind.string,
  members: ['user', 'assistant'].map((value) => ({
    value,
    name: null,
    description: null,
    deprecation: null,
  })),
  isNullable: true,
  isNominal: false,
};

describe('TestValueService', () => {
  let context: ITestValueContext;

  beforeAll(async () => {
    context = await buildContext();
  });

  it("the test value of a role enum is 'user', its first non-null member, even when nullable", () => {
    expect(service.renderValue(roleEnum, 'role', context)).toBe("'user'");
  });

  it('an enum of numbers gives its first number, and the test value of a constant is its own value', () => {
    const numbers: IEnumTypeReference = {
      ...roleEnum,
      primitive: PrimitiveKind.integer,
      members: [7, 9].map((value) => ({ value, name: null, description: null, deprecation: null })),
    };
    const constant: IConstantTypeReference = {
      kind: TypeReferenceKind.constant,
      value: 'model',
      isNullable: false,
      isNominal: false,
    };

    expect(service.renderValue(numbers, 'level', context)).toBe('7');
    expect(service.renderValue(constant, 'type', context)).toBe("'model'");
  });

  it("a reference to a declared enum model gives the enum's first member, not an object", () => {
    expect(
      service.renderValue(
        { kind: TypeReferenceKind.model, name: 'CardStatus', isNullable: false },
        'status',
        context,
      ),
    ).toBe("'active'");
  });

  it('refuses a union, which the unwritable-shape finder lists first', () => {
    const union: IUnionTypeReference = {
      kind: TypeReferenceKind.union,
      variants: [],
      discriminatorProperty: null,
      isNullable: false,
    };

    expect(() => service.renderValue(union, 'method', context)).toThrow(/a test value for method/);
  });

  it('refuses an enum with no member rather than leaving its property out', () => {
    expect(() => service.renderValue({ ...roleEnum, members: [] }, 'role', context)).toThrow(
      /an enum of string yet: it has no member to use as a test value/,
    );
  });
});
