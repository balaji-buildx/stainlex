/**
 * The kinds of declared model a Go surface writes, each as its own Go declaration. The citations
 * are the v1 forms; the v2 forms are `ResponseStructService`'s and `UnionService`'s.
 */
export enum GoModelKind {
  /** A plain object: a struct with its `xxxJSON` metadata (O:agency.go:49-69@f279718). */
  object = 'object',
  /** A string enum: a named string type, its constants and `IsKnown()` (L:authrulev2.go:4566-4585@008aeaf). */
  enum = 'enum',
  /**
   * An open enum, `anyOf [string, enum]` or `anyOf [string, const...]`: an alias of `string` and
   * its constants (A:beta.go:41, message.go:4036@80df704). Only v2 writes one.
   */
  openEnum = 'openEnum',
  /** A union: an interface with a marker method (L:authrulev2.go:4515-4560@008aeaf). */
  union = 'union',
}
