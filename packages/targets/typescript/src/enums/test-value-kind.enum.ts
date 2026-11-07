/**
 * What a structured test value is (`TestValue`, T8a): the JSON a generated test sends, built before it
 * is written as TypeScript, so it can be checked against the types it must satisfy (T8b).
 */
export enum TestValueKind {
  /** A string, number, boolean or `null`: `ITestScalarValue`. */
  scalar = 'scalar',
  /** A file the test uploads (F15): `ITestFileValue`. */
  file = 'file',
  /** An array: `ITestListValue`. */
  list = 'list',
  /** An object, its entries in the order they are written: `ITestObjectValue`. */
  object = 'object',
  /**
   * A value written as it is, but which every type-correct candidate leaves matching more than one
   * variant of a `oneOf` (U1): `ITestAmbiguousValue`.
   */
  ambiguous = 'ambiguous',
  /**
   * No value: nothing valid can be derived, so the nearest optional entry or parameter holding it is
   * left out, or the test is skipped (T11, D4): `ITestOmittedValue`.
   */
  omitted = 'omitted',
}
