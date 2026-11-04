/**
 * One written operation and the security it requires (F11).
 */
export interface IOperationSecurity {
  /** The method, as findings name it, for example `method pings.list`. */
  subject: string;
  /** The JSON pointer of the operation, which locates the finding. */
  specPointer: string;
  /** The alternatives of its effective security, each the scheme names required together. */
  alternatives: ReadonlyArray<readonly string[]>;
}
