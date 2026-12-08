/**
 * Each SDK's export paths, lower-cased, mapped to the declaration they reach
 * (`<declaredIn>#<declaredName>`), so two paths that re-export one declaration read alike and a
 * nearer namespace's own declaration of a name tells apart (review R1).
 */
export interface ISurfaceDeclarationIndex {
  /** The reference SDK's export paths. */
  reference: ReadonlyMap<string, string>;
  /** The generated SDK's export paths. */
  generated: ReadonlyMap<string, string>;
}
