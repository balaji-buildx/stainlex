import { type IMethodModel, type ISdkModel, ModelNamingService } from '@stainlex/sdk-model';
import {
  FieldSelectionService,
  type ITestValueContext,
  type ITestValueParts,
  type ITestValueTypeReader,
  ObjectVariantService,
  PatternCharacterService,
  PatternValueService,
  ScalarMatchService,
  ScalarValueService,
  TestValueCandidateService,
  TestValueDeriverService,
  TestValueEntryService,
  TestValueFindingService,
  TestValueListService,
  TestValueMatchService,
  TestValueObjectService,
  TestValueOmissionService,
  TestValueVariantService,
} from '@stainlex/writer-kit';

import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { TypePosition } from '../enums/type-position.enum.js';
import type { ITypeScope } from '../interfaces/i-type-scope.js';
import { ComposedTypeService } from './composed-type.service.js';
import { IndexSignatureService } from './index-signature.service.js';
import { LiteralTypeService } from './literal-type.service.js';
import { ScalarCompositionService } from './scalar-composition.service.js';
import { TestValueService } from './test-value.service.js';
import { TypePositionService } from './type-position.service.js';
import { TypeScriptNamingService } from './typescript-naming.service.js';
import { TypeScriptTestValueTypeReader } from './typescript.test-value-type-reader.js';

/** The type-position service the test-value services and the contexts share. */
export const testTypePositionService = new TypePositionService(
  new TypeScriptNamingService(new ModelNamingService()),
);

/** The composed-type service the reader of each context decides scalar compositions with. */
export const testComposedTypeService = new ComposedTypeService(
  testTypePositionService,
  new IndexSignatureService(),
  new ScalarCompositionService(),
);

const patternValueService = new PatternValueService(new PatternCharacterService());
const scalarValueService = new ScalarValueService(patternValueService, typescriptTarget);

/** The services a test value is derived with, as `typescript-type.module.ts` builds them. */
const testValueFindingService = new TestValueFindingService(typescriptTarget);
const testValueOmissionService = new TestValueOmissionService();
const testValueMatchService = new TestValueMatchService(
  new ScalarMatchService(patternValueService),
);
export const testValueParts: ITestValueParts = {
  scalarValueService,
  testValueFindingService,
  fieldSelectionService: new FieldSelectionService(),
  objectVariantService: new ObjectVariantService(),
  testValueEntryService: new TestValueEntryService(testValueFindingService),
  testValueVariantService: new TestValueVariantService(
    testValueMatchService,
    new TestValueCandidateService(scalarValueService),
    testValueOmissionService,
  ),
  testValueMatchService,
  testValueOmissionService,
};

/** The deriver the test-value writer runs. */
export const testValueDeriverService = new TestValueDeriverService(
  testValueParts,
  new TestValueObjectService(testValueParts),
  new TestValueListService(testValueParts),
);

/** The test-value writer under test. */
export const testValueService = new TestValueService(
  testValueParts,
  testValueDeriverService,
  new TypeScriptNamingService(new ModelNamingService()),
  new LiteralTypeService(),
);

/**
 * Builds the reader of a scope's types, as the endpoint test writer builds it.
 *
 * @param typeScope - the scope.
 * @returns the reader.
 */
export function readTypes(typeScope: ITypeScope): ITestValueTypeReader {
  return new TypeScriptTestValueTypeReader(
    testTypePositionService,
    testComposedTypeService,
    typeScope,
  );
}

/**
 * Builds the context a request's test value is written in, collecting no findings.
 *
 * @param model - the SDK model.
 * @param includesOptional - whether optional fields are filled.
 * @returns the context.
 */
export function buildRequestContext(
  model: ISdkModel,
  includesOptional: boolean,
): ITestValueContext {
  return {
    includesOptional,
    model,
    typeReader: readTypes(testTypePositionService.buildScope(TypePosition.request, model.models)),
    isCoerced: false,
    modelsInProgress: [],
    findings: null,
  };
}

/**
 * Finds a method of the first resource by name.
 *
 * @param model - the SDK model.
 * @param name - the method's name.
 * @returns the method.
 */
export function findMethod(model: ISdkModel, name: string): IMethodModel {
  const method = model.resources[0]?.methods.find((candidate) => candidate.name === name);
  if (method === undefined) {
    throw new Error(`${name} was not built`);
  }
  return method;
}
