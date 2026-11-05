import {
  type IArrayTypeReference,
  type IConstantTypeReference,
  type IEnumTypeReference,
  type IModelTypeReference,
  type IObjectConstraintsModel,
  type IPrimitiveTypeReference,
  type IValueConstraintsModel,
  noValueConstraints,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import { formatShapePatterns } from '../constants/format-shape-patterns.constant.js';
import { TestValueKind } from '../enums/test-value-kind.enum.js';
import { TypePosition } from '../enums/type-position.enum.js';
import type { IComposedTypeSource } from '../interfaces/i-composed-type-source.js';
import type { ITestObjectValue } from '../interfaces/i-test-object-value.js';
import type { ITypeScope } from '../interfaces/i-type-scope.js';
import type { TestValue } from '../interfaces/i-test-value.js';
import type { PatternValueService } from './pattern-value.service.js';
import type { TypePositionService } from './type-position.service.js';

/**
 * Decides whether a structured test value may satisfy a type, as the generated tests' mock server
 * validates a request (T8b): the type, enum and constant; a string's format, pattern and lengths; a
 * number's bounds; a list's items and item counts; an object's properties, required names, extra
 * properties and object keywords (T4, T5, T6); a model, through its definition; a union, through its
 * variants. A `discriminator` is ignored, as Prism ignores it.
 *
 * @remarks
 * The answer leans one way: `false` only when the value is certainly refused, so a value proved to
 * match one variant of a `oneOf` alone does. Whatever cannot be judged is accepted: an `unknown`, a
 * format of no known shape (`formatShapePatterns`), a pattern that does not compile, a model that is
 * not found or is entered again without the value going deeper, the extra properties of an object
 * that composes other parts, and a `oneOf` nested in a variant, read as an `anyOf`. A `readOnly`
 * property is not required, because the mock spec drops it from `required` (T3). An object whose
 * `additionalProperties` is `false` reads as open: the SDK model does not tell it from one where it is
 * absent. Stateless and deterministic (P3). Stainlex's own reading, UNCONFIRMED against Stainless
 * and against Steady.
 */
export class TestValueMatchService {
  /**
   * @param typePositionService - names the model a reference is checked against.
   * @param patternValueService - tells whether a pattern refuses a string.
   */
  constructor(
    private readonly typePositionService: TypePositionService,
    private readonly patternValueService: PatternValueService,
  ) {}

  /**
   * Whether a value may satisfy a type.
   *
   * @param value - the value.
   * @param type - the type.
   * @param typeScope - where the value is written, which names the declared models.
   * @returns `false` only when the value is certainly refused.
   */
  matches(value: TestValue, type: TypeReference, typeScope: ITypeScope): boolean {
    return this.matchesWithin(value, type, typeScope, []);
  }

  /**
   * Whether an object value may satisfy what a composed type is made of: the object an object
   * variant is merged into (T7).
   *
   * @param value - the value.
   * @param source - the object's properties, parts and keywords.
   * @param typeScope - where the value is written, which names the declared models.
   * @returns `false` only when the value is certainly refused.
   */
  matchesSource(value: TestValue, source: IComposedTypeSource, typeScope: ITypeScope): boolean {
    const inner = value.kind === TestValueKind.ambiguous ? value.value : value;
    return inner.kind === TestValueKind.object && this.matchesObject(inner, source, typeScope, []);
  }

  /** Unwraps an ambiguous value and decides `null`, then checks the value against the type. */
  private matchesWithin(
    value: TestValue,
    type: TypeReference,
    typeScope: ITypeScope,
    enteredModels: readonly string[],
  ): boolean {
    if (value.kind === TestValueKind.ambiguous) {
      return this.matchesWithin(value.value, type, typeScope, enteredModels);
    }
    if (value.kind === TestValueKind.scalar && value.value === null) {
      const isUnknown =
        type.kind === TypeReferenceKind.primitive && type.primitive === PrimitiveKind.unknown;
      return type.isNullable || isUnknown || type.kind === TypeReferenceKind.model;
    }
    return this.matchesType(value, type, typeScope, enteredModels);
  }

  /** Checks a value that is not `null` against a type, by the type's kind. */
  private matchesType(
    value: TestValue,
    type: TypeReference,
    typeScope: ITypeScope,
    enteredModels: readonly string[],
  ): boolean {
    switch (type.kind) {
      case TypeReferenceKind.primitive:
        return this.matchesPrimitive(value, type);
      case TypeReferenceKind.enum:
      case TypeReferenceKind.constant:
        return this.matchesLiteral(value, type);
      case TypeReferenceKind.array:
        return this.matchesList(value, type, typeScope, enteredModels);
      case TypeReferenceKind.object:
        return this.matchesObjectValue(value, type, typeScope, enteredModels);
      case TypeReferenceKind.model:
        return this.matchesModel(value, type, typeScope, enteredModels);
      case TypeReferenceKind.union:
        return type.variants.some(({ type: variantType }) =>
          this.matchesWithin(value, variantType, typeScope, enteredModels),
        );
    }
  }

  /** Checks a value against an object type: an object value whose entries satisfy it. */
  private matchesObjectValue(
    value: TestValue,
    source: IComposedTypeSource,
    typeScope: ITypeScope,
    enteredModels: readonly string[],
  ): boolean {
    return (
      value.kind === TestValueKind.object &&
      this.matchesObject(value, source, typeScope, enteredModels)
    );
  }

  /** Checks a value against an enum's members or a constant's value. */
  private matchesLiteral(
    value: TestValue,
    type: IEnumTypeReference | IConstantTypeReference,
  ): boolean {
    if (value.kind !== TestValueKind.scalar) {
      return false;
    }
    return type.kind === TypeReferenceKind.enum
      ? type.members.some((member) => member.value === value.value)
      : value.value === type.value;
  }

  /** Checks a value against a primitive: any value for `unknown`, else a scalar of its kind. */
  private matchesPrimitive(value: TestValue, type: IPrimitiveTypeReference): boolean {
    if (type.primitive === PrimitiveKind.unknown) {
      return true;
    }
    return (
      value.kind === TestValueKind.scalar &&
      value.value !== null &&
      this.matchesScalar(value.value, type)
    );
  }

  /** Checks a scalar's JSON type against a primitive, and a string's or number's constraints. */
  private matchesScalar(scalar: string | number | boolean, type: IPrimitiveTypeReference): boolean {
    const constraints = type.constraints ?? noValueConstraints;
    switch (type.primitive) {
      case PrimitiveKind.string:
        return typeof scalar === 'string' && this.matchesString(scalar, type.format, constraints);
      case PrimitiveKind.integer:
      case PrimitiveKind.number:
        return this.matchesNumber(scalar, type.primitive, constraints);
      case PrimitiveKind.boolean:
        return typeof scalar === 'boolean';
      case PrimitiveKind.unknown:
        return true;
    }
  }

  /** Checks a number, an integer one for `integer`, against its bounds. */
  private matchesNumber(
    scalar: string | number | boolean,
    primitive: PrimitiveKind,
    constraints: IValueConstraintsModel,
  ): boolean {
    if (typeof scalar !== 'number') {
      return false;
    }
    const isWhole = primitive !== PrimitiveKind.integer || Number.isInteger(scalar);
    return isWhole && this.isInBounds(scalar, constraints);
  }

  /** Checks a string's lengths, counted by code point, its pattern and its format's shape. */
  private matchesString(
    text: string,
    format: string | null,
    constraints: IValueConstraintsModel,
  ): boolean {
    const { minLength, maxLength, pattern } = constraints;
    const length = Array.from(text).length;
    const isLengthHeld = length >= (minLength ?? 0) && length <= (maxLength ?? Infinity);
    const isPatternHeld = pattern === null || !this.patternValueService.rejects(pattern, text);
    return isLengthHeld && isPatternHeld && this.hasFormatShape(text, format);
  }

  /** Whether a string has its format's shape; any string has a format of no known shape. */
  private hasFormatShape(text: string, format: string | null): boolean {
    const shape = format === null ? undefined : formatShapePatterns.get(format);
    return shape === undefined || shape.test(text);
  }

  /** Checks a number against its bounds, each inclusive or exclusive. */
  private isInBounds(value: number, constraints: IValueConstraintsModel): boolean {
    const { minimum, maximum, isMinimumExclusive, isMaximumExclusive } = constraints;
    const isAboveMinimum =
      minimum === null || (isMinimumExclusive ? value > minimum : value >= minimum);
    const isBelowMaximum =
      maximum === null || (isMaximumExclusive ? value < maximum : value <= maximum);
    return isAboveMinimum && isBelowMaximum;
  }

  /** Checks a list's item count and every item. */
  private matchesList(
    value: TestValue,
    type: IArrayTypeReference,
    typeScope: ITypeScope,
    enteredModels: readonly string[],
  ): boolean {
    if (value.kind !== TestValueKind.list) {
      return false;
    }
    const count = value.items.length;
    const isCountHeld = count >= (type.minItems ?? 0) && count <= (type.maxItems ?? Infinity);
    return (
      isCountHeld &&
      value.items.every((item) => this.matchesWithin(item, type.items, typeScope, enteredModels))
    );
  }

  /**
   * Checks an object's declared properties that it has, the required ones it lacks, its extra
   * properties when the object composes nothing, its composed models and other parts, and its
   * object keywords.
   */
  private matchesObject(
    value: ITestObjectValue,
    source: IComposedTypeSource,
    typeScope: ITypeScope,
    enteredModels: readonly string[],
  ): boolean {
    const arePropertiesHeld = source.properties.every((property) => {
      const entry = value.entries.find(({ wireName }) => wireName === property.wireName);
      return entry === undefined
        ? !property.isRequired || property.isReadOnly
        : this.matchesWithin(entry.value, property.type, typeScope, enteredModels);
    });
    const arePartsHeld =
      this.typePositionService
        .resolveComposedModels(source.composedModels, typeScope)
        .every((model) => this.matchesModel(value, model, typeScope, enteredModels)) &&
      source.unmergedTypes.every((part) =>
        this.matchesWithin(value, part, typeScope, enteredModels),
      );
    return (
      arePropertiesHeld &&
      arePartsHeld &&
      this.areExtrasHeld(value, source, typeScope, enteredModels) &&
      this.areConstraintsHeld(
        value.entries.map(({ wireName }) => wireName),
        source.objectConstraints,
      )
    );
  }

  /**
   * Checks the entries no property declares against `additionalProperties`, only for an object that
   * composes no other part, whose own properties are then all it declares.
   */
  private areExtrasHeld(
    value: ITestObjectValue,
    source: IComposedTypeSource,
    typeScope: ITypeScope,
    enteredModels: readonly string[],
  ): boolean {
    const { additionalProperties, properties } = source;
    const isOwnOnly = source.composedModels.length === 0 && source.unmergedTypes.length === 0;
    if (additionalProperties === null || !isOwnOnly) {
      return true;
    }
    const declared = properties.map(({ wireName }) => wireName);
    return value.entries
      .filter(({ wireName }) => !declared.includes(wireName))
      .every((entry) =>
        this.matchesWithin(entry.value, additionalProperties, typeScope, enteredModels),
      );
  }

  /**
   * Checks an object's keywords against the names it has: `minProperties` and `maxProperties`, the
   * required names no property declares, each set of alternatives (exactly one filled for a `oneOf`,
   * at least one for an `anyOf`) and the forbidden sets.
   */
  private areConstraintsHeld(
    names: readonly string[],
    constraints: IObjectConstraintsModel | null,
  ): boolean {
    if (constraints === null) {
      return true;
    }
    const isFilled = (set: readonly string[]): boolean => set.every((name) => names.includes(name));
    const { minProperties, maxProperties } = constraints;
    const isCountHeld =
      names.length >= (minProperties ?? 0) && names.length <= (maxProperties ?? Infinity);
    const areAlternativesHeld = constraints.requiredAlternatives.every(
      ({ alternatives, isExclusive }) => {
        const filled = alternatives.filter(isFilled).length;
        return isExclusive ? filled === 1 : filled > 0;
      },
    );
    return (
      isCountHeld &&
      isFilled(constraints.undeclaredRequired) &&
      areAlternativesHeld &&
      !constraints.forbiddenSets.some(isFilled)
    );
  }

  /**
   * Checks a value against a declared model, as the test value fills it: the params model in a
   * request scope, then the model as its spec authors it.
   */
  private matchesModel(
    value: TestValue,
    reference: IModelTypeReference,
    typeScope: ITypeScope,
    enteredModels: readonly string[],
  ): boolean {
    const name = this.typePositionService.resolveModelName(reference.name, typeScope);
    const definition = typeScope.definitions.get(name);
    if (definition === undefined || enteredModels.includes(name)) {
      return true;
    }
    const authored = this.typePositionService.changePosition(typeScope, TypePosition.response);
    const entered = [...enteredModels, name];
    if (definition.aliasOf !== null) {
      return this.matchesModel(
        value,
        { ...reference, name: definition.aliasOf },
        authored,
        entered,
      );
    }
    if (definition.nonObjectType !== null) {
      return this.matchesWithin(value, definition.nonObjectType, authored, entered);
    }
    return this.matchesObjectValue(value, definition, authored, entered);
  }
}
