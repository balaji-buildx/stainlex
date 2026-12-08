/**
 * The units only the non-skeleton side added, queued by the skeleton member each is placed by, in
 * that side's order (F37, the AST merge).
 */
export interface IMergeInsertions {
  /** The units placed right after a member, by its key. */
  readonly after: Map<string, string[]>;
  /** The units placed right before a member, by its key: those nothing in their side preceded. */
  readonly before: Map<string, string[]>;
}
