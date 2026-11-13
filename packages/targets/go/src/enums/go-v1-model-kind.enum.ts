/**
 * The kinds of declared model the v1 surface writes, each as its own Go declaration.
 */
export enum GoV1ModelKind {
  /** A plain object: a struct with its `xxxJSON` metadata (O:agency.go:49-69@f279718). */
  object = 'object',
  /** A string enum: a named string type, its constants and `IsKnown()` (L:authrulev2.go:4566-4585@008aeaf). */
  enum = 'enum',
  /** A union: an interface with a marker method (L:authrulev2.go:4515-4560@008aeaf). */
  union = 'union',
}
