import type { DomainException } from '@stainlex/diagnostics';

import type { IWrittenTarget } from './i-written-target.js';

/**
 * How the write-targets stage ended.
 */
export interface ITargetsOutcome {
  /** The targets whose checks passed and whose files replaced their output path. */
  writtenTargets: readonly IWrittenTarget[];
  /**
   * The targets whose lint or test step failed. Their output paths are unchanged, and each failure
   * is a `LinterCommandError` or `TestCommandError` diagnostic.
   */
  failedTargets: readonly string[];
  /** The deliberate failure that stopped the stage, or `null`. Targets after it were not built. */
  error: DomainException | null;
}
