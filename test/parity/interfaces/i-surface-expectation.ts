/**
 * What a surface case's `api.md` headings must yield. The inputs are pinned by SHA-256, so these are
 * fixed; asserting them means a parse or a filter that silently empties the checked names fails.
 */
export interface ISurfaceExpectation {
  /** How many distinct names a spec component names, which the case checks. */
  checkedNameCount: number;
  /** How many distinct names no spec component names, which are excluded (`needsRealConfig`). */
  excludedNameCount: number;
  /** The checked names that show a run of capitals, in `api.md` order. */
  initialismNames: readonly string[];
}
