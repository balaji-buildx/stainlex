/**
 * How a type check over a merged tree ended (F37 post-merge vetting).
 */
export interface IIntegratedTreeCheckOutcome {
  /** Whether the check passed. */
  readonly isPassed: boolean;
  /** The command that ran, as a user would type it, for the diagnostic. */
  readonly command: string;
  /** The head and tail of what the check printed, LF only; empty when it printed nothing. */
  readonly outputExcerpt: string;
  /**
   * The tree's files the check's output names, repo-relative with `/`, sorted and each once: where
   * the errors are, read from everything the check printed, not only the excerpt.
   */
  readonly flaggedPaths: readonly string[];
  /**
   * Each error the check printed that is not an unresolved module, as `path: message` with the
   * position left out (a shifted line is the same error), sorted, a repeated error as many times as
   * it is printed. Post-merge vetting compares these between a merged tree and its parent (G2).
   */
  readonly errors: readonly string[];
  /**
   * Each unresolved-module error (a package the machine cannot resolve), in the same form: an
   * environment fact, not a property of the code, so vetting leaves it out of the comparison and
   * records it once per run (G2).
   */
  readonly unresolvedModuleErrors: readonly string[];
  /**
   * Whether the checker prints follow-on errors for an unresolved import, such as pyright's
   * `Type of "mark" is unknown` for `@pytest.mark` without pytest: `true` for Python's pyright and
   * mypy, `false` for tsc and go vet (G2 round 2). Vetting then asks the generated tree whether a new
   * error may follow from the unresolved modules.
   */
  readonly isUnresolvedImportCascading: boolean;
}
