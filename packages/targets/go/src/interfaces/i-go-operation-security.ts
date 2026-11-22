/**
 * One written operation's effective security, for the check that its credentials are supplied.
 */
export interface IGoOperationSecurity {
  /** The operation's name, such as `cards.retrieve`. */
  subject: string;
  /** Its alternatives, each the names of the schemes it requires together; `{}` is an empty list. */
  alternatives: ReadonlyArray<readonly string[]>;
}
