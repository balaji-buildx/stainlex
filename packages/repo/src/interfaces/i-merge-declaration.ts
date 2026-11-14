/**
 * One declaration a merge grammar found in a source file: a top-level declaration, or a member of
 * a class or struct (F37, the AST merge).
 *
 * @remarks
 * Nesting is not stated: a declaration whose span lies inside another's is its member. The span is
 * spliced from the original text, so it covers everything that belongs to the declaration, such as
 * its doc comment and decorators, as the grammar decides.
 */
export interface IMergeDeclaration {
  /**
   * The identity the 3-way merge matches on, built by the grammar from the kind and the name; it
   * must be unique among the declaration's siblings, or the file is left unresolved.
   */
  readonly key: string;
  /** What the declaration is, in the grammar's words, for example `class` or `method`. */
  readonly kind: string;
  /** The declared name, as the merge names it in `Repo/SemanticMergeApplied`. */
  readonly name: string;
  /** Where the declaration starts: an index into the string the grammar parsed. */
  readonly start: number;
  /** Where the declaration ends, exclusive: an index into the string the grammar parsed. */
  readonly end: number;
}
