/**
 * How the AST merge ended for one conflicted file (F37). Every verdict but `resolved` leaves the file
 * for the conflict review, untouched.
 */
export enum AstMergeVerdict {
  /** The file was merged and passed the safety rule. */
  resolved = 'resolved',
  /**
   * A version could not be outlined: it does not parse cleanly, two sibling declarations share a key,
   * or two spans overlap without nesting.
   */
  inputRejected = 'inputRejected',
  /** The 3-way rules found a change they cannot settle without guessing. */
  conflict = 'conflict',
  /** The merged text failed the safety rule: it re-parses with an error, or loses a side's change. */
  unsafeResult = 'unsafeResult',
}
