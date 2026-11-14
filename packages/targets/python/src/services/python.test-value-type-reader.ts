import type { IModelDefinition, IModelTypeReference, IPropertyModel } from '@stainlex/sdk-model';
import type { IScalarComposition, ITestValueTypeReader } from '@stainlex/writer-kit';

import { pythonTarget } from '../constants/python-target.constant.js';

/**
 * Reads Python's request types for the writer-kit test-value deriver (`ITestValueTypeReader`, task
 * 474). A generated test passes each value to a params `TypedDict`, so every answer is the params
 * side's:
 * - a model is written as its params twin, built from the model's own definition
 *   (`PythonAnnotationService.toModelAnnotation`, `ModelFileService.buildModelModules`), so its
 *   name is kept and its fields are read at the same position. `paramsModelName` (`param_model`)
 *   is not read, as no Python type writer reads it;
 * - a field is written unless it is `readOnly` or excluded from Python (`PythonClassService.toFields`);
 * - no composition is decided as a scalar: the Python writer refuses a declared-model composition
 *   and an inline one for the whole build (`ModelFileService`, `PythonAnnotationService.toObjectAnnotation`),
 *   so no test value meets one.
 */
export class PythonTestValueTypeReader implements ITestValueTypeReader {
  /**
   * @param modelsByName - the models the Python writer writes, by name
   *   (`ModelFileService.mapModelsByName`).
   */
  constructor(private readonly modelsByName: ReadonlyMap<string, IModelDefinition>) {}

  /** {@inheritDoc ITestValueTypeReader.resolveModelName} */
  resolveModelName(name: string): string {
    return name;
  }

  /** {@inheritDoc ITestValueTypeReader.findDefinition} */
  findDefinition(name: string): IModelDefinition | undefined {
    return this.modelsByName.get(name);
  }

  /** {@inheritDoc ITestValueTypeReader.resolveFieldReader} */
  resolveFieldReader(): ITestValueTypeReader {
    return this;
  }

  /** {@inheritDoc ITestValueTypeReader.isPropertyWritten} */
  isPropertyWritten(property: IPropertyModel): boolean {
    return !property.isReadOnly && !property.excludedTargets.includes(pythonTarget);
  }

  /** {@inheritDoc ITestValueTypeReader.resolveComposedModels} */
  resolveComposedModels(composedModels: readonly IModelTypeReference[]): IModelTypeReference[] {
    return [...composedModels];
  }

  /** {@inheritDoc ITestValueTypeReader.resolveScalarComposition} */
  resolveScalarComposition(): IScalarComposition | null {
    return null;
  }
}
