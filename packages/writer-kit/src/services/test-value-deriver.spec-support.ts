import type { IModelDefinition, IModelTypeReference, ISdkModel } from '@stainlex/sdk-model';

import type { IScalarComposition } from '../interfaces/i-scalar-composition.js';
import type { ITestValueContext } from '../interfaces/i-test-value-context.js';
import type { ITestValueDeriverSetup } from '../interfaces/i-test-value-deriver-setup.js';
import type { ITestValueFindings } from '../interfaces/i-test-value-findings.js';
import type { ITestValueParts } from '../interfaces/i-test-value-parts.js';
import type { ITestValueTypeReader } from '../ports/test-value-type-reader.port.js';
import { FieldSelectionService } from './field-selection.service.js';
import { ObjectVariantService } from './object-variant.service.js';
import { PatternCharacterService } from './pattern-character.service.js';
import { PatternValueService } from './pattern-value.service.js';
import { ScalarMatchService } from './scalar-match.service.js';
import { ScalarValueService } from './scalar-value.service.js';
import { TestValueCandidateService } from './test-value-candidate.service.js';
import { TestValueDeriverService } from './test-value-deriver.service.js';
import { TestValueEntryService } from './test-value-entry.service.js';
import { TestValueFindingService } from './test-value-finding.service.js';
import { TestValueListService } from './test-value-list.service.js';
import { TestValueMatchService } from './test-value-match.service.js';
import { TestValueObjectService } from './test-value-object.service.js';
import { TestValueOmissionService } from './test-value-omission.service.js';
import { TestValueVariantService } from './test-value-variant.service.js';

/**
 * Reads types as no target writes them, for specs of the test-value deriver: every model under its
 * own name, every field written, and no composition of scalars. It proves the deriver's rules need
 * nothing of a target beyond the port.
 */
export class PlainTestValueTypeReader implements ITestValueTypeReader {
  /**
   * @param definitions - the declared models, by name.
   */
  constructor(private readonly definitions: ReadonlyMap<string, IModelDefinition>) {}

  /** Every model is written under its own name. */
  resolveModelName(name: string): string {
    return name;
  }

  /** Finds a declared model by its own name. */
  findDefinition(name: string): IModelDefinition | undefined {
    return this.definitions.get(name);
  }

  /** A model's fields are read at the same position. */
  resolveFieldReader(): ITestValueTypeReader {
    return this;
  }

  /** Every field is written. */
  isPropertyWritten(): boolean {
    return true;
  }

  /** Every composed model is read under its own name. */
  resolveComposedModels(composedModels: readonly IModelTypeReference[]): IModelTypeReference[] {
    return [...composedModels];
  }

  /** No composition is decided as a scalar. */
  resolveScalarComposition(): IScalarComposition | null {
    return null;
  }
}

/**
 * Wires the test-value deriver as a target does, for a stub target, so a spec reaches every rule.
 *
 * @param target - the stub's target name, which exception text names.
 * @returns the deriver, and the parts it runs.
 */
export function createTestValueDeriver(target: string): ITestValueDeriverSetup {
  const patternValueService = new PatternValueService(new PatternCharacterService());
  const scalarValueService = new ScalarValueService(patternValueService, target);
  const testValueFindingService = new TestValueFindingService(target);
  const testValueOmissionService = new TestValueOmissionService();
  const testValueMatchService = new TestValueMatchService(
    new ScalarMatchService(patternValueService),
  );
  const parts: ITestValueParts = {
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
  const testValueDeriverService = new TestValueDeriverService(
    parts,
    new TestValueObjectService(parts),
    new TestValueListService(parts),
  );
  return { parts, testValueDeriverService };
}

/**
 * Builds the context a request's test value is derived in, through the plain reader.
 *
 * @param model - the SDK model.
 * @param includesOptional - whether optional fields are filled.
 * @param findings - where findings are collected, or `null` on the writer pass.
 * @returns the context.
 */
export function buildPlainContext(
  model: ISdkModel,
  includesOptional: boolean,
  findings: ITestValueFindings | null = null,
): ITestValueContext {
  return {
    includesOptional,
    model,
    typeReader: new PlainTestValueTypeReader(
      new Map(model.models.map((definition) => [definition.name, definition])),
    ),
    isCoerced: false,
    modelsInProgress: [],
    findings,
  };
}
