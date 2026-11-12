/**
 * What the custom-code invariant compares: the state before an integration and the state after it.
 */
export interface ICustomCodeInvariantRequest {
  /** The SDK repository's working directory. */
  readonly repositoryPath: string;
  /** The generated branch, by name; its tip is `G_new`. */
  readonly generatedBranch: string;
  /** The integrated branch, by name (`next` or `main`); its tip is `I'`. */
  readonly integratedBranch: string;
  /** `G_prev`: the generated branch's tip before the integration. */
  readonly previousGenerated: string;
  /** `I`: the integrated branch's tip before the integration. */
  readonly previousIntegrated: string;
  /** The `extra-files` that release-please edits, beyond the always-excluded files; repo-relative. */
  readonly releaseManagedPaths: readonly string[];
  /**
   * Paths whose conflicts the AST merge or a human resolved. Only a custom hunk there that overlaps
   * a hunk of `diff(G_prev, G_new)` is exempt (ON-40); every other custom hunk is still checked.
   */
  readonly resolvedPaths: readonly string[];
}
