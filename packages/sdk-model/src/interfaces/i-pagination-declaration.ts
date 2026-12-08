import type { IDiagnosticLocation } from '@stainlex/diagnostics';

/** What one method's declaration says about paging it (F13), and where its findings go. */
export interface IPaginationDeclaration {
  /** Its `paginated`: `true`, `false`, a scheme name, or `undefined` when it writes none. */
  paginated: boolean | string | undefined;
  /** The method's own key, in the config or the spec's `x-stainless-method`. */
  methodLocation: IDiagnosticLocation;
  /** Its `paginated` key, or the method's own key when it has none. */
  paginatedLocation: IDiagnosticLocation;
  /**
   * Its resource's config key tokens, whose two families its page alias name is checked in (M5c,
   * `ModelNamingService.resolveTypeNameFamilies`).
   */
  resourceTokens: readonly string[];
}
