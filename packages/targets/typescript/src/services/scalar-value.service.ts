import {
  type IEnumTypeReference,
  type IPrimitiveTypeReference,
  type IValueConstraintsModel,
  PrimitiveKind,
  noValueConstraints,
} from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { PatternFailure } from '../enums/pattern-failure.enum.js';
import { TestValueKind } from '../enums/test-value-kind.enum.js';
import type { ITestFileValue } from '../interfaces/i-test-file-value.js';
import type { LiteralTypeService } from './literal-type.service.js';
import type { PatternValueService } from './pattern-value.service.js';

/**
 * The values the generated tests send for a string with a format, which are stainlex's own: a test
 * literal is not public surface (D15). `hostname`, `ipv4` and `ipv6` are UNCONFIRMED against
 * Stainless: `ipv4` is in TEST-NET-1 (RFC 5737) and `ipv6` in the documentation prefix (RFC 3849).
 * `byte` is not here, because its value grows with `minLength` (`fitByteValue`).
 */
const formatValues: ReadonlyMap<string, string> = new Map([
  ['uri', 'https://example.com'],
  ['email', 'user@example.com'],
  ['uuid', '00000000-0000-4000-8000-000000000000'],
  ['date', '2024-01-01'],
  ['date-time', '2024-01-01T00:00:00Z'],
  ['hostname', 'example.com'],
  ['ipv4', '192.0.2.1'],
  ['ipv6', '2001:db8::1'],
]);

/** The longest local part of an email (RFC 5321, 4.5.3.1.1), beyond which `padFormatValue` stops. */
const maxEmailLocalPartLength = 64;

/**
 * Derives the test value of a scalar: a primitive that respects its format, bounds, lengths and
 * pattern (F35, D41), an enum's first member, or a constant.
 *
 * @remarks
 * A string without a format or pattern is its own parameter name, so two fields never share a value,
 * padded with `x` to its minimum length and cut to its maximum. A number is `0` when the bounds allow
 * it, else the nearest bound that holds. A value the schema would reject is never written: a primitive
 * with no value that satisfies it gives `null`, and the caller records it. Every method is pure.
 */
export class ScalarValueService {
  /**
   * @param literalTypeService - writes a value as a TypeScript literal.
   * @param patternValueService - derives a string that matches a pattern.
   */
  constructor(
    private readonly literalTypeService: LiteralTypeService,
    private readonly patternValueService: PatternValueService,
  ) {}

  /**
   * Derives the value of a primitive, honouring its format and constraints.
   *
   * @param type - the primitive.
   * @param name - the property or parameter the value is for, which a string takes as its text.
   * @returns the value, or `null` when no value satisfies the schema.
   */
  derivePrimitive(
    type: IPrimitiveTypeReference,
    name: string,
  ): string | number | boolean | ITestFileValue | null {
    const { primitive } = type;
    if (primitive === PrimitiveKind.integer || primitive === PrimitiveKind.number) {
      return this.deriveNumber(
        primitive === PrimitiveKind.integer,
        type.constraints ?? noValueConstraints,
      );
    }
    if (primitive === PrimitiveKind.string) {
      return this.deriveString(type, name);
    }
    return this.deriveUnconstrained(primitive, name);
  }

  /**
   * Writes a primitive's value when nothing constrains it.
   *
   * @param primitive - the primitive kind.
   * @param name - the property, parameter or option the value is for, which a string takes as its text.
   * @returns the value: for a file (F15), the one file every test uploads.
   */
  deriveUnconstrained(
    primitive: PrimitiveKind,
    name: string,
  ): string | number | boolean | ITestFileValue {
    switch (primitive) {
      case PrimitiveKind.integer:
      case PrimitiveKind.number:
        return 0;
      case PrimitiveKind.boolean:
        return true;
      case PrimitiveKind.string:
      case PrimitiveKind.unknown:
        return name;
      case PrimitiveKind.file:
        return { kind: TestValueKind.file };
    }
  }

  /**
   * Says why no value satisfies a primitive, for a finding.
   *
   * @param type - the primitive `derivePrimitive` gave `null` for.
   * @returns the reason, naming the pattern when there is one.
   */
  describeUnsatisfiable(type: IPrimitiveTypeReference): string {
    const pattern = type.constraints?.pattern ?? null;
    return pattern === null
      ? `a schema of type ${type.primitive}${type.format === null ? '' : ` and format ${type.format}`} whose bounds leave no value a test can send`
      : this.describeUnsatisfiablePattern(pattern, type.constraints ?? noValueConstraints);
  }

  /**
   * Says which of the three causes left a pattern with no value (F-2), in stainlex's own words.
   *
   * @param pattern - the pattern `generate` gave `null` for.
   * @param constraints - the bounds it was held to.
   * @returns the reason, naming the pattern.
   */
  private describeUnsatisfiablePattern(
    pattern: string,
    { minLength, maxLength }: IValueConstraintsModel,
  ): string {
    switch (this.patternValueService.explainFailure(pattern, minLength, maxLength)) {
      case PatternFailure.unwritableConstruct:
        return `a string whose pattern ${pattern} holds a lookaround or a construct the generator writes no value for`;
      case PatternFailure.unreachedLength:
        return `a string whose pattern ${pattern} has no value the generator reaches between minLength ${minLength ?? 'none'} and maxLength ${maxLength ?? 'none'}`;
      case PatternFailure.valueRejected:
        return `a string whose pattern ${pattern} refuses the value the generator writes for it`;
    }
  }

  /**
   * Derives an enum's first member, which is never `null`.
   *
   * @throws UnwritableSdkModelException for an enum with no member, which the SDK model never
   *   builds; a property is never silently left out.
   */
  deriveEnumValue(type: IEnumTypeReference): string | number | boolean {
    const [firstMember] = type.members;
    if (firstMember === undefined) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        `an enum of ${type.primitive}`,
        'it has no member to use as a test value',
      );
    }
    return firstMember.value;
  }

  /**
   * Writes a scalar test value as its TypeScript literal: a string single-quoted, `null` as `null`.
   */
  renderLiteral(value: string | number | boolean | null): string {
    return value === null ? 'null' : this.literalTypeService.renderLiteral(value);
  }

  /**
   * Derives a string held to the schema's lengths.
   *
   * @remarks
   * With a pattern, a format's value that the pattern accepts wins, so a sibling `format` is never
   * broken. Otherwise, a string with no format of ours takes its own name when the pattern accepts it,
   * else the pattern's match. Both name-first and the format-first order are stainlex's own rules,
   * UNCONFIRMED against Stainless (T9). Without a pattern: the format's value, else the name.
   */
  private deriveString(type: IPrimitiveTypeReference, name: string): string | null {
    const { pattern, minLength, maxLength } = type.constraints ?? noValueConstraints;
    const formatValue = this.deriveFormatValue(type.format, minLength, maxLength);
    const hasFormatValue = type.format === 'byte' || formatValues.has(type.format ?? '');
    if (pattern === null) {
      return hasFormatValue ? formatValue : this.fitName(name, minLength, maxLength);
    }
    const candidates = hasFormatValue ? [formatValue] : [name];
    const accepted = candidates.find(
      (candidate) =>
        candidate !== null &&
        this.patternValueService.accepts(pattern, candidate, minLength, maxLength),
    );
    return accepted ?? this.patternValueService.generate(pattern, minLength, maxLength);
  }

  /**
   * Derives the value of a format stainlex fills, held to the lengths.
   *
   * @returns the value, or `null` for a format it has no value for or one outside the lengths.
   */
  private deriveFormatValue(
    format: string | null,
    minLength: number | null,
    maxLength: number | null,
  ): string | null {
    if (format === 'byte') {
      return this.fitByteValue(minLength, maxLength);
    }
    const formatValue = formatValues.get(format ?? '');
    return formatValue === undefined
      ? null
      : this.fitFormatValue(
          this.padFormatValue(format, formatValue, minLength),
          minLength,
          maxLength,
        );
  }

  /**
   * Lengthens a `uri` or an `email` to the schema's minimum length, which a value of those formats
   * can reach: a `uri` takes a path of `a` after its first slash, and an `email` takes `x` at the end
   * of its local part, up to the 64 characters a local part may have (a longer one is not padded, so
   * it is refused). Both rules are stainlex's own, UNCONFIRMED against Stainless (task 500). Any
   * other format's value is returned as it is, since its length is fixed.
   *
   * @param format - the schema's format.
   * @param formatValue - the format's value.
   * @param minLength - the shortest the string may be, or `null`.
   * @returns the value, as long as `minLength` when it could be lengthened.
   */
  private padFormatValue(
    format: string | null,
    formatValue: string,
    minLength: number | null,
  ): string {
    const missing = (minLength ?? 0) - formatValue.length;
    if (missing <= 0) {
      return formatValue;
    }
    if (format === 'uri') {
      return `${formatValue}/${'a'.repeat(missing - 1)}`;
    }
    const localPart = formatValue.indexOf('@') + missing;
    return format === 'email' && localPart <= maxEmailLocalPartLength
      ? formatValue.replace('@', `${'x'.repeat(missing)}@`)
      : formatValue;
  }

  /**
   * Pads a name with `x` to the schema's minimum length and cuts it to its maximum.
   *
   * @returns the text, or `null` when the minimum is above the maximum.
   */
  private fitName(name: string, minLength: number | null, maxLength: number | null): string | null {
    if (minLength !== null && maxLength !== null && minLength > maxLength) {
      return null;
    }
    return name.padEnd(minLength ?? 0, 'x').slice(0, maxLength ?? undefined);
  }

  /**
   * Writes a `byte` (base64) value: `A` repeated to whole groups of four, at least one group and at
   * least `minLength` characters, so it stays valid base64 (UNCONFIRMED against Stainless).
   *
   * @returns the value, or `null` when `maxLength` is below its length.
   */
  private fitByteValue(minLength: number | null, maxLength: number | null): string | null {
    const groups = Math.max(Math.ceil((minLength ?? 0) / 4), 1);
    return this.fitFormatValue('A'.repeat(groups * 4), minLength, maxLength);
  }

  /**
   * Holds a format's value to the schema's lengths, which it cannot be padded or cut to.
   *
   * @returns the value, or `null` when its length is outside them.
   */
  private fitFormatValue(
    formatValue: string,
    minLength: number | null,
    maxLength: number | null,
  ): string | null {
    const isLongEnough = formatValue.length >= (minLength ?? 0);
    const isShortEnough = maxLength === null || formatValue.length <= maxLength;
    return isLongEnough && isShortEnough ? formatValue : null;
  }

  /**
   * Derives `0` when the bounds allow it, else the nearest value that satisfies them: an inclusive
   * bound itself, an exclusive bound plus one for an integer, or for a number the midpoint of both
   * bounds (the bound plus one when only one is set).
   *
   * @returns the number, or `null` when the bounds leave none.
   */
  private deriveNumber(isInteger: boolean, constraints: IValueConstraintsModel): number | null {
    const { minimum, maximum } = constraints;
    const candidates: number[] = [];
    if (minimum !== null) {
      candidates.push(minimum, this.nudgeInside(minimum, 1, isInteger, maximum));
    }
    if (maximum !== null) {
      candidates.push(maximum, this.nudgeInside(maximum, -1, isInteger, minimum));
    }
    const nearestFirst = candidates.toSorted((a, b) => Math.abs(a) - Math.abs(b));
    const value = [0, ...nearestFirst].find((candidate) =>
      this.isInBounds(candidate, isInteger, constraints),
    );
    return value ?? null;
  }

  /**
   * Moves a bound one step inside the range: the next integer, or the midpoint of the two bounds.
   *
   * @param bound - the bound to move.
   * @param direction - `1` for a lower bound, `-1` for an upper one.
   * @param isInteger - whether the value is an integer.
   * @param otherBound - the opposite bound, or `null`.
   */
  private nudgeInside(
    bound: number,
    direction: 1 | -1,
    isInteger: boolean,
    otherBound: number | null,
  ): number {
    if (isInteger) {
      return direction === 1 ? Math.floor(bound) + 1 : Math.ceil(bound) - 1;
    }
    return otherBound === null ? bound + direction : (bound + otherBound) / 2;
  }

  /**
   * Whether a number is one the bounds and the type allow.
   */
  private isInBounds(
    value: number,
    isInteger: boolean,
    constraints: IValueConstraintsModel,
  ): boolean {
    const { minimum, maximum, isMinimumExclusive, isMaximumExclusive } = constraints;
    const isAboveMinimum =
      minimum === null || (isMinimumExclusive ? value > minimum : value >= minimum);
    const isBelowMaximum =
      maximum === null || (isMaximumExclusive ? value < maximum : value <= maximum);
    return isAboveMinimum && isBelowMaximum && (!isInteger || Number.isInteger(value));
  }
}
