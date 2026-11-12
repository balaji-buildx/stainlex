import type { MigrationRewriteKind } from '../enums/migration-rewrite-kind.enum.js';

/**
 * A config text after `migrate --write`'s rewrites.
 */
export interface IMigrationRewrite {
  /** The rewritten text, LF only; the input text itself when no rewrite applied. */
  text: string;
  /** The rewrites that applied, in the order they ran. Empty when the config needs none. */
  applied: readonly MigrationRewriteKind[];
  /** The `edition` the rename dropped from `targets.node`, or `null` when it had none. */
  droppedEdition: string | null;
}
