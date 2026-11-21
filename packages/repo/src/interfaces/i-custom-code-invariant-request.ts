/**
 * What the custom-code invariant compares: the state before an integration and the state after it.
 */
export interface ICustomCodeInvariantRequest {
  /** The SDK repository's working directory. */
  readonly repositoryPath: string;
  /** The generated branch, by name; a failed check sets it back to `generatedResetTarget`. */
  readonly generatedBranch: string;
  /** The integrated branch, by name (`next` or `main`); its tip is `I'`. */
  readonly integratedBranch: string;
  /** `G_prev`: the generated commit the integrated branch carried before the integration. */
  readonly previousGenerated: string;
  /** `I`: the integrated branch's tip before the integration; a failed check sets it back here. */
  readonly previousIntegrated: string;
  /**
   * `G_new`: the generated commit the integrated branch carries after it. It is behind the generated
   * branch's tip when commits wait in the queue (a pause, or a conflict partway through it).
   */
  readonly newGenerated: string;
  /** Where a failed check sets the generated branch: its tip before this run, so queued commits are never dropped. */
  readonly generatedResetTarget: string;
  /** The `extra-files` that release-please edits, beyond the always-excluded files; repo-relative. */
  readonly releaseManagedPaths: readonly string[];
  /**
   * Paths whose conflicts the AST merge or a human resolved. Only a custom hunk there that overlaps
   * a hunk of `diff(G_prev, G_new)` is exempt (ON-40); every other custom hunk is still checked.
   */
  readonly resolvedPaths: readonly string[];
  /**
   * Whether the integration resumes from a merged conflict review. A Fatal then says what a
   * review may hold, and names the way out (ON-51).
   */
  readonly isClosingReview: boolean;
  /**
   * Whether the integration resumes from a merged post-merge vetting review (570-V): a violating
   * hunk in a file `G_new` does not have (custom code only) and that the review listed (in
   *   `resolvedPaths`) is then accepted as new custom code.
   */
  readonly isAcceptingCustomOnlyHunks: boolean;
}
