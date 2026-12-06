/**
 * What `client_test.go` is written from (M5b task 466): the package, the client's options and name,
 * the call its tests make, and the attempts that call makes.
 */
export interface IGoClientTestParts {
  /** The client's constructor, qualified, for example `acme.NewClient` (`options.client_name` renames it). */
  clientConstructor: string;
  /** The client's name, which the `User-Agent` header starts with (`<Name>/Go <version>`). */
  clientName: string;
  /** The credential options every test client sets, each a whole argument line with its comma. */
  optionArguments: readonly string[];
  /** What a call whose outcome is ignored is assigned to: `_, _ = `, or `_ = ` for a method with no result. */
  discardPrefix: string;
  /** What a call whose error is read is assigned to: `_, err := `, or `err := ` for a method with no result. */
  errorPrefix: string;
  /** How many attempts the call makes: its retries plus the first. */
  attemptCount: number;
  /**
   * Writes the call the tests make, the `default` README example's.
   *
   * @param prefix - what the call is assigned to: `discardPrefix` or `errorPrefix`.
   * @param contextExpression - the context it takes, for example `context.Background()`.
   * @param indent - the indent of its first line.
   * @returns its lines.
   */
  renderCall(prefix: string, contextExpression: string, indent: string): string[];
}
