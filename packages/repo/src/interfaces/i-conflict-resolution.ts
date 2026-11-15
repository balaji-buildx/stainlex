import type { IDiagnostic } from '@stainlex/diagnostics';

/**
 * How a resolver settled every unmerged file of one pick (F37's merge chain): the merged texts, and
 * the notes to record once the pick has landed on its branch.
 */
export interface IConflictResolution {
  /** Each file's merged text, by repo-relative path. */
  readonly mergedByPath: ReadonlyMap<string, string>;
  /**
   * The `Repo/SemanticMergeApplied` notes, one per file. They are not recorded yet: staging or the
   * commit may still fail, and a note must never stand beside a pick that did not land.
   */
  readonly notes: readonly IDiagnostic[];
}
