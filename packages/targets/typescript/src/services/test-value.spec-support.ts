import { type IMethodModel, type ISdkModel, ModelNamingService } from '@stainlex/sdk-model';

import { TypePosition } from '../enums/type-position.enum.js';
import type { ITestValueContext } from '../interfaces/i-test-value-context.js';
import type { ITestValueParts } from '../interfaces/i-test-value-parts.js';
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
import { TestValueOmissionService } from './test-value-omission.service.js';
import { TestValueVariantService } from './test-value-variant.service.js';
import { TestValueEntryService } from './test-value-entry.service.js';
import { TestValueMatchService } from './test-value-match.service.js';
import { ScalarMatchService } from './scalar-match.service.js';
import { TestValueCandidateService } from './test-value-candidate.service.js';
import { TestValueService } from './test-value.service.js';
import { TypePositionService } from './type-position.service.js';
import { TypeScriptNamingService } from './typescript-naming.service.js';

/** The type-position service the test-value services and the contexts share. */
export const testTypePositionService = new TypePositionService(
  new TypeScriptNamingService(new ModelNamingService()),
);

const patternValueService = new PatternValueService(new PatternCharacterService());
const scalarValueService = new ScalarValueService(new LiteralTypeService(), patternValueService);

/** The services a test value is derived with, as `typescript.module.ts` builds them. */
const testValueFindingService = new TestValueFindingService();
const testValueOmissionService = new TestValueOmissionService();
const testValueMatchService = new TestValueMatchService(
  testTypePositionService,
  new ScalarMatchService(patternValueService),
);
export const testValueParts: ITestValueParts = {
  typeScriptNamingService: new TypeScriptNamingService(new ModelNamingService()),
  scalarValueService,
  typePositionService: testTypePositionService,
  composedTypeService: new ComposedTypeService(
    testTypePositionService,
    new IndexSignatureService(),
    new ScalarCompositionService(),
  ),
  testValueFindingService,
  fieldSelectionService: new FieldSelectionService(),
  objectVariantService: new ObjectVariantService(),
  testValueEntryService: new TestValueEntryService(testValueFindingService),
  testValueVariantService: new TestValueVariantService(
    testValueMatchService,
    new TestValueCandidateService(scalarValueService, testTypePositionService),
    testValueOmissionService,
  ),
  testValueMatchService,
  testValueOmissionService,
};

/** The test-value writer under test. */
export const testValueService = new TestValueService(
  testValueParts,
  new TestValueObjectService(testValueParts),
  new TestValueListService(testValueParts),
);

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
    typeScope: testTypePositionService.buildScope(TypePosition.request, model.models),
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
