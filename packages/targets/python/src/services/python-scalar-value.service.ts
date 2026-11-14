import {
  type IArrayTypeReference,
  type IPrimitiveTypeReference,
  type IValueConstraintsModel,
  noValueConstraints,
  PrimitiveKind,
} from '@stainlex/sdk-model';

/**
 * The values a string with a format takes: F35's own (the TypeScript writer's `formatValues`,
 * `scalar-value.service.ts`), a test literal not being public surface (D15).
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

/** The character a string too short for its `minLength` is padded with (UNCONFIRMED). */
const paddingCharacter = 'x';

/** The step a non-integer bound is moved off when it is exclusive (UNCONFIRMED). */
const numberStep = 0.5;

/**
 * Derives a scalar's test value within its schema's bounds, and checks an example against them
 * (F35's value rules, `f35-tests-and-mock-server-status.md`):
 * - a number is `0` moved into `[minimum, maximum]`, an exclusive bound stepped past (`1` for an
 *   integer); `null` when no number fits;
 * - a string is its format's value, else its name, padded to `minLength` and cut to `maxLength`; a
 *   format value outside the lengths has no derivation (`null`);
 * - a list holds `max(1, minItems)` items, at most `maxItems`.
 * A `pattern`, the `byte` format and a value cut by recursion are not derived: `findScalarRefusal`
 * names them, and the value is refused (ON-67).
 */
export class PythonScalarValueService {
  /**
   * Derives a number within its bounds.
   *
   * @param type - an integer or number type.
   * @returns the value, or `null` when the bounds leave none.
   */
  deriveNumber(type: IPrimitiveTypeReference): number | null {
    const { minimum, maximum, isMinimumExclusive, isMaximumExclusive } =
      type.constraints ?? noValueConstraints;
    const isInteger = type.primitive === PrimitiveKind.integer;
    const step = isInteger ? 1 : numberStep;
    const lowest = this.toBound(minimum, isMinimumExclusive, step, Number.NEGATIVE_INFINITY);
    const highest = this.toBound(maximum, isMaximumExclusive, -step, Number.POSITIVE_INFINITY);
    const clamped = Math.min(Math.max(0, lowest), highest);
    const fitted = isInteger ? Math.ceil(clamped) : clamped;
    return fitted >= lowest && fitted <= highest ? fitted : null;
  }

  /**
   * Derives a string within its lengths.
   *
   * @param type - a string type.
   * @param name - the argument or property, the string's text when it has no format value.
   * @returns the string, or `null` when a format value falls outside the lengths.
   */
  deriveString(type: IPrimitiveTypeReference, name: string): string | null {
    const constraints = type.constraints ?? noValueConstraints;
    const formatValue = formatValues.get(type.format ?? '');
    if (formatValue !== undefined) {
      return this.isWithinLengths(formatValue, constraints) ? formatValue : null;
    }
    const padded = name.padEnd(constraints.minLength ?? 0, paddingCharacter);
    return padded.slice(0, constraints.maxLength ?? padded.length);
  }

  /**
   * Names the rule a scalar needs that is not derived yet (ON-67): a value cut by recursion (D1-a; the
   * TypeScript writer refuses it too, `test-value.service.ts:392-395`), the `byte` format, or a
   * string `pattern`.
   *
   * @param type - the scalar's type.
   * @returns the rule, or `null` when the scalar is derived.
   */
  findScalarRefusal(type: IPrimitiveTypeReference): string | null {
    if (type.isRecursionCut) {
      return 'a value cut by recursion (D1-a)';
    }
    if (type.primitive !== PrimitiveKind.string) {
      return null;
    }
    if (type.format === 'byte') {
      return 'the byte format';
    }
    return (type.constraints?.pattern ?? null) === null ? null : 'a pattern';
  }

  /**
   * Whether a list's length is within its `minItems` and `maxItems`.
   *
   * @param type - the list type.
   * @param length - the length of the list.
   * @returns `true` when it is.
   */
  isWithinItemCounts(type: IArrayTypeReference, length: number): boolean {
    return length >= (type.minItems ?? 0) && length <= (type.maxItems ?? length);
  }

  /**
   * Writes a JSON scalar as a Python literal.
   *
   * @param value - the scalar.
   * @returns `True`, `False`, `None`, or the JSON text of a string or number.
   */
  renderLiteral(value: string | number | boolean | null): string {
    if (typeof value === 'boolean') {
      return value ? 'True' : 'False';
    }
    return value === null ? 'None' : JSON.stringify(value);
  }

  /**
   * How many items a list's value holds.
   *
   * @param type - the list type.
   * @returns `max(1, minItems)`, at most `maxItems`.
   */
  countItems(type: IArrayTypeReference): number {
    return Math.min(Math.max(1, type.minItems ?? 1), type.maxItems ?? Number.POSITIVE_INFINITY);
  }

  /**
   * Whether a scalar example meets its schema's bounds and lengths.
   *
   * @param constraints - the schema's constraints, or `null`.
   * @param example - a string or number example.
   * @returns `true` when it meets every bound it is subject to.
   */
  isWithinConstraints(
    constraints: IValueConstraintsModel | null,
    example: string | number,
  ): boolean {
    const bounds = constraints ?? noValueConstraints;
    if (typeof example === 'string') {
      return this.isWithinLengths(example, bounds);
    }
    const { minimum, maximum, isMinimumExclusive, isMaximumExclusive } = bounds;
    return (
      this.isPastBound(example, minimum, isMinimumExclusive, 1) &&
      this.isPastBound(example, maximum, isMaximumExclusive, -1)
    );
  }

  /**
   * Whether a number is on the allowed side of a bound: above a minimum (`direction` 1) or below a
   * maximum (`direction` -1), touching it only when the bound is inclusive.
   */
  private isPastBound(
    value: number,
    bound: number | null,
    isExclusive: boolean,
    direction: number,
  ): boolean {
    if (bound === null) {
      return true;
    }
    const distance = (value - bound) * direction;
    return isExclusive ? distance > 0 : distance >= 0;
  }

  /** Whether a string meets the lengths. */
  private isWithinLengths(text: string, constraints: IValueConstraintsModel): boolean {
    const { minLength, maxLength } = constraints;
    return text.length >= (minLength ?? 0) && text.length <= (maxLength ?? text.length);
  }

  /** A bound, stepped past when exclusive; the fallback for none. */
  private toBound(
    bound: number | null,
    isExclusive: boolean,
    step: number,
    fallback: number,
  ): number {
    if (bound === null) {
      return fallback;
    }
    return isExclusive ? bound + step : bound;
  }
}
