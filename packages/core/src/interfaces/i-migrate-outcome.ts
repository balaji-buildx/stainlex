import type { IMigrationReport, MigrationRewriteKind } from '@stainlex/migrate';

/**
 * What `stainlex migrate` found (F46).
 */
export interface IMigrateOutcome {
  /** The report, always built; its `inputs` and `editions` are `null` when the run stopped before it knew them. */
  report: IMigrationReport;
  /** The report as Markdown, for people. */
  markdown: string;
  /** Whether the run failed: an unsuppressed Error or Fatal, or no config or spec could be read. */
  isFailing: boolean;
  /** The rewrites `--write` applied to the config; empty without `--write` or when none was needed. */
  appliedRewrites: readonly MigrationRewriteKind[];
  /** The `edition` the `targets.node` rename dropped, or `null` when none was dropped. */
  droppedNodeEdition: string | null;
}
