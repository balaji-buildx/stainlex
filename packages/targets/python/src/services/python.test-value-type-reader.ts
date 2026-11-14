import {
  type IModelDefinition,
  type IModelTypeReference,
  type IObjectConstraintsModel,
  type IPropertyModel,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import type {
  IScalarComposition,
  ITestOmittedValue,
  ITestValueTypeReader,
} from '@stainlex/writer-kit';

import { pythonTarget } from '../constants/python-target.constant.js';
import type { IPythonTestValueTypeReader } from '../interfaces/i-python-test-value-type-reader.js';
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
 * The deriver's reason for a property with no finite value (`TestValueFindingService.toPropertyValue`),
 * which an optional union this reader emptied also gets.
 */
const noFiniteValueReason = 'a value with no finite value, such as a model that contains itself';

/** The reason an optional union with no variant Python writes is left out for (fix round 2, n4). */
const emptiedUnionReason = 'a union every variant of which is excluded from Python';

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
export class PythonTestValueTypeReader implements IPythonTestValueTypeReader {
  /** The definitions as Python writes them, by name, built once each. */
  private readonly writtenDefinitions = new Map<string, IModelDefinition>();

  /** The deriver's reasons for required names this reader moved to `undeclaredRequired`, reworded. */
  private readonly rewordedReasons = new Map<string, string>();

  /** The optional properties whose union this reader emptied: every variant excluded from Python. */
  private readonly emptiedUnionNames = new Set<string>();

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
   * Gives a block the deriver words for a shape this reader rewrote its Python reason (fix round
   * 2, n4): a required name the view moved to `undeclaredRequired` is not missing but excluded
   * from Python, and an optional union the view emptied has no variant Python writes.
   *
   * @param cause - a value with no valid derivation, as the deriver gives it.
   * @returns the value, reworded when this reader caused it.
   */
  rewordCause(cause: ITestOmittedValue): ITestOmittedValue {
    const reworded = this.rewordedReasons.get(cause.reason);
    if (reworded !== undefined) {
      return { ...cause, reason: reworded };
    }
    const isEmptiedUnion =
      cause.reason === noFiniteValueReason && this.emptiedUnionNames.has(cause.name);
    return isEmptiedUnion ? { ...cause, reason: emptiedUnionReason } : cause;
  }

  /**
   * An object's properties as its `TypedDict` declares them, each type as Python writes it, and its
   * constraints with each required property Python does not write (excluded from Python, or a
   * union of excluded variants only) as a required name no property declares.
   */
  private toWrittenObject(source: IPythonWrittenObject): IPythonWrittenObject {
    const written = source.properties
      .filter(({ excludedTargets }) => !excludedTargets.includes(pythonTarget))
      .map((property) => ({ ...property, type: this.toWrittenType(property.type) }));
    const isEmptied = ({ type }: IPropertyModel): boolean =>
      type.kind === TypeReferenceKind.union && type.variants.length === 0;
    for (const { wireName } of written.filter(
      (property) => isEmptied(property) && !property.isRequired,
    )) {
      this.emptiedUnionNames.add(wireName);
    }
    const unwrittenRequired = [
      ...source.properties.filter(
        ({ isRequired, isReadOnly, excludedTargets }) =>
          isRequired && !isReadOnly && excludedTargets.includes(pythonTarget),
      ),
      ...written.filter((property) => property.isRequired && isEmptied(property)),
    ].map(({ wireName }) => wireName);
    return {
      properties: written.filter(
        (property) => !property.isReadOnly && !unwrittenRequired.includes(property.wireName),
      ),
      objectConstraints:
        unwrittenRequired.length === 0
          ? source.objectConstraints
          : this.addUndeclaredRequired(source.objectConstraints, unwrittenRequired),
    };
  }

  /**
   * Constraints with more required names no property declares, recording the deriver's reason for
   * them (`FieldSelectionService.applyConstraints`) to reword when the object named none before.
   */
  private addUndeclaredRequired(
    constraints: IObjectConstraintsModel | null,
    names: readonly string[],
  ): IObjectConstraintsModel {
    const current = constraints ?? noObjectConstraints;
    if (current.undeclaredRequired.length === 0) {
      const listed = names.join(', ');
      this.rewordedReasons.set(
        `an object whose required ${listed} no property declares`,
        `an object whose required ${listed} Python's params type does not take (excluded from Python, or a union of excluded variants only)`,
      );
    }
    return { ...current, undeclaredRequired: [...current.undeclaredRequired, ...names] };
  }
}
