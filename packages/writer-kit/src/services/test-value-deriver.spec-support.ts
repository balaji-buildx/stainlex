import type { IModelDefinition, IModelTypeReference, ISdkModel } from '@stainlex/sdk-model';

import type { IScalarComposition } from '../interfaces/i-scalar-composition.js';
import type { ITestValueContext } from '../interfaces/i-test-value-context.js';
import type { ITestValueFindings } from '../interfaces/i-test-value-findings.js';
import type { ITestValueTypeReader } from '../ports/test-value-type-reader.port.js';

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
