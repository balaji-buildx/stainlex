/** One value a generated Go test writes (M5b task 466): its Go expression, and what it imports. */
export interface IGoTestArgument {
  /** The expression, for example `acme.F("name")` or `acme.Int(0)`. */
  expression: string;
  /** The standard library packages the expression needs, for example `bytes` and `io` for a file. */
  imports: readonly string[];
}
