import {
  type IConstantTypeReference,
  type IEnumTypeReference,
  type IPrimitiveTypeReference,
  type IValueConstraintsModel,
  noValueConstraints,
  PrimitiveKind,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import {
  calendarDateFormats,
  exactFormatPatterns,
  formatShapePatterns,
  hasExistingDate,
} from '../constants/format-shape-patterns.constant.js';
import { TestValueKind } from '../enums/test-value-kind.enum.js';
import type { TestValue } from '../interfaces/i-test-value.js';
import type { PatternValueService } from './pattern-value.service.js';

/**
 * Decides whether a scalar test value may satisfy a primitive, an enum or a constant, for
 * `TestValueMatchService` (T8b): its JSON type, a string's lengths, pattern and format shape, and a
 * number's bounds.
 *
 * @remarks
 * Like the matcher, it says `false` only when the value is certainly refused. A path, query, header
 * or cookie parameter reaches the mock as text, and Prism 5.16.0 validates parameters with ajv's
 * `coerceTypes: true` (`validator/validators/params.js`, `utils.js`) but JSON bodies without it
 * (`body.js`): a coerced value is judged as each reading ajv may give the text, as a string, as the
 * number it spells and as the boolean `true` or `false` it spells, and may match when any reading
 * does (D3 I2). Steady's coercion is UNCONFIRMED. Stateless and deterministic (P3).
 */
export class ScalarMatchService {
  /**
   * @param patternValueService - tells whether a pattern refuses a string.
   */
  constructor(private readonly patternValueService: PatternValueService) {}

  /**
   * Whether a value may satisfy a primitive: any value for `unknown`, a file for a file (F15), else
   * a scalar of its kind.
   *
   * @param value - the value, not `null` and not ambiguous.
   * @param type - the primitive.
   * @param isCoerced - whether the value is a parameter the mock coerces from text.
   * @param isFormatExact - whether a string's format is judged by its exact rule
   *   (`ITestValueMatchScope.isFormatExact`).
   * @returns `false` only when the value is certainly refused.
   */
  matchesPrimitive(
    value: TestValue,
    type: IPrimitiveTypeReference,
    isCoerced: boolean,
    isFormatExact: boolean,
  ): boolean {
    if (type.primitive === PrimitiveKind.unknown) {
      return true;
    }
    if (type.primitive === PrimitiveKind.file) {
      return value.kind === TestValueKind.file;
    }
    if (value.kind !== TestValueKind.scalar || value.value === null) {
      return false;
    }
    const constraints = type.constraints ?? noValueConstraints;
    return this.listReadings(value.value, isCoerced).some((reading) =>
      this.matchesScalar(reading, type, constraints, isFormatExact),
    );
  }

  /**
   * Whether a value may be one of an enum's members or a constant's value.
   *
   * @param value - the value, not `null` and not ambiguous.
   * @param type - the enum or the constant.
   * @param isCoerced - whether the value is a parameter the mock coerces from text.
   * @returns `false` only when the value is certainly refused.
   */
  matchesLiteral(
    value: TestValue,
    type: IEnumTypeReference | IConstantTypeReference,
    isCoerced: boolean,
  ): boolean {
    if (value.kind !== TestValueKind.scalar || value.value === null) {
      return false;
    }
    const allowed =
      type.kind === TypeReferenceKind.enum
        ? type.members.map((member) => member.value)
        : [type.value];
    return this.listReadings(value.value, isCoerced).some((reading) => allowed.includes(reading));
  }

  /**
   * Lists the values the mock may see for a scalar: itself in a body; for a coerced parameter, its
   * text, the number the text spells and the boolean it spells.
   */
  private listReadings(
    scalar: string | number | boolean,
    isCoerced: boolean,
  ): Array<string | number | boolean> {
    if (!isCoerced) {
      return [scalar];
    }
    const text = String(scalar);
    const number = text.trim() === '' ? Number.NaN : Number(text);
    const numbers = Number.isFinite(number) ? [number] : [];
    const booleans = text === 'true' || text === 'false' ? [text === 'true'] : [];
    return [text, ...numbers, ...booleans];
  }

  /**
   * Checks a scalar's JSON type against a primitive, and a string's or number's constraints. No JSON
   * scalar is a file (F15).
   *
   * @param constraints - the primitive's constraints, or none.
   * @param isFormatExact - whether a string's format is judged by its exact rule.
   */
  private matchesScalar(
    scalar: string | number | boolean,
    type: IPrimitiveTypeReference,
    constraints: IValueConstraintsModel,
    isFormatExact: boolean,
  ): boolean {
    switch (type.primitive) {
      case PrimitiveKind.string:
        return (
          typeof scalar === 'string' &&
          this.matchesString(scalar, type.format, constraints, isFormatExact)
        );
      case PrimitiveKind.integer:
      case PrimitiveKind.number:
        return this.matchesNumber(scalar, type.primitive, constraints);
      case PrimitiveKind.boolean:
        return typeof scalar === 'boolean';
      case PrimitiveKind.unknown:
        return true;
      case PrimitiveKind.file:
        return false;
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

  /** Checks a string's lengths, counted by code point, its pattern and its format. */
  private matchesString(
    text: string,
    format: string | null,
    constraints: IValueConstraintsModel,
    isFormatExact: boolean,
  ): boolean {
    const { minLength, maxLength, pattern } = constraints;
    const length = Array.from(text).length;
    const isLengthHeld = length >= (minLength ?? 0) && length <= (maxLength ?? Infinity);
    const isPatternHeld = pattern === null || !this.patternValueService.rejects(pattern, text);
    return isLengthHeld && isPatternHeld && this.hasFormatShape(text, format, isFormatExact);
  }

  /**
   * Whether a string has its format's shape, or under `isFormatExact` its exact rule where one is
   * known, a date included only when it exists (`hasExistingDate`); any string has a format of no
   * known shape.
   */
  private hasFormatShape(text: string, format: string | null, isFormatExact: boolean): boolean {
    if (format === null) {
      return true;
    }
    const exactShape = isFormatExact ? exactFormatPatterns.get(format) : undefined;
    if (exactShape !== undefined) {
      return (
        exactShape.test(text) && (!calendarDateFormats.includes(format) || hasExistingDate(text))
      );
    }
    const shape = formatShapePatterns.get(format);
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
}
