import {
  type IModelDefinition,
  type IModelTypeReference,
  type IObjectConstraintsModel,
  type IPropertyModel,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import type { IScalarComposition, ITestValueTypeReader } from '@stainlex/writer-kit';

import { pythonTarget } from '../constants/python-target.constant.js';
import type { IPythonWrittenObject } from '../interfaces/i-python-written-object.js';

/** An object's constraints when it states none (as sdk-model's `ObjectConstraintService` reads them). */
const noObjectConstraints: IObjectConstraintsModel = {
  minProperties: null,
  maxProperties: null,
  undeclaredRequired: [],
  requiredAlternatives: [],
  forbiddenSets: [],
  composedRequired: [],
};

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
 *
 * The deriver selects an object's fields from its properties without asking `isPropertyWritten`
 * (task 474 fix round 1, L2), so the reader also gives each type as Python writes it
 * (`toWrittenType`, and `findDefinition` for a model): an object keeps only the properties its
 * `TypedDict` declares, and a union only the variants Python writes. A field the `TypedDict` leaves
 * out is then never sent, and a required one excluded from Python becomes a required name no
 * property declares (`undeclaredRequired`), which the deriver gives no value, so the test is
 * left out rather than sent without it. A `readOnly` field is dropped whether required or not: the
 * mock spec drops it from `required` (T3).
 */
export class PythonTestValueTypeReader implements ITestValueTypeReader {
  /** The definitions as Python writes them, by name, built once each. */
  private readonly writtenDefinitions = new Map<string, IModelDefinition>();

  /**
   * @param modelsByName - the models the Python writer writes, by name
   *   (`ModelFileService.mapModelsByName`).
   */
  constructor(private readonly modelsByName: ReadonlyMap<string, IModelDefinition>) {}

  /** {@inheritDoc ITestValueTypeReader.resolveModelName} */
  resolveModelName(name: string): string {
    return name;
  }

  /**
   * {@inheritDoc ITestValueTypeReader.findDefinition}
   *
   * @remarks The definition as its params twin writes it (`toWrittenObject`).
   */
  findDefinition(name: string): IModelDefinition | undefined {
    const cached = this.writtenDefinitions.get(name);
    if (cached !== undefined) {
      return cached;
    }
    const definition = this.modelsByName.get(name);
    if (definition === undefined) {
      return undefined;
    }
    const { nonObjectType } = definition;
    const written: IModelDefinition = {
      ...definition,
      ...this.toWrittenObject(definition),
      nonObjectType: nonObjectType === null ? null : this.toWrittenType(nonObjectType),
    };
    this.writtenDefinitions.set(name, written);
    return written;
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

  /**
   * Gives a type as Python's params side writes it: an inline object with only its written
   * properties (`toWrittenObject`), a union with only the variants not excluded from Python, a list
   * of such items; a model is read through `findDefinition`, and any other type is unchanged.
   *
   * @param type - a parameter's or property's type.
   * @returns the type a test value for Python is derived from.
   */
  toWrittenType(type: TypeReference): TypeReference {
    switch (type.kind) {
      case TypeReferenceKind.object:
        return { ...type, ...this.toWrittenObject(type) };
      case TypeReferenceKind.union:
        return {
          ...type,
          variants: type.variants
            .filter(({ excludedTargets }) => !excludedTargets.includes(pythonTarget))
            .map((variant) => ({ ...variant, type: this.toWrittenType(variant.type) })),
        };
      case TypeReferenceKind.array:
        return { ...type, items: this.toWrittenType(type.items) };
      case TypeReferenceKind.model:
      case TypeReferenceKind.primitive:
      case TypeReferenceKind.enum:
      case TypeReferenceKind.constant:
        return type;
    }
  }

  /**
   * An object's properties as its `TypedDict` declares them, each type as Python writes it, and its
   * constraints with each required property excluded from Python as a required name no property
   * declares.
   */
  private toWrittenObject(source: IPythonWrittenObject): IPythonWrittenObject {
    const excludedRequired = source.properties
      .filter(({ isRequired, isReadOnly, excludedTargets }) => {
        return isRequired && !isReadOnly && excludedTargets.includes(pythonTarget);
      })
      .map(({ wireName }) => wireName);
    return {
      properties: source.properties
        .filter((property) => this.isPropertyWritten(property))
        .map((property) => ({ ...property, type: this.toWrittenType(property.type) })),
      objectConstraints:
        excludedRequired.length === 0
          ? source.objectConstraints
          : this.addUndeclaredRequired(source.objectConstraints, excludedRequired),
    };
  }

  /** Constraints with more required names no property declares. */
  private addUndeclaredRequired(
    constraints: IObjectConstraintsModel | null,
    names: readonly string[],
  ): IObjectConstraintsModel {
    const current = constraints ?? noObjectConstraints;
    return { ...current, undeclaredRequired: [...current.undeclaredRequired, ...names] };
  }
}
