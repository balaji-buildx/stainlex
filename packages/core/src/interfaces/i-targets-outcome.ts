import type { DomainException } from '@stainlex/diagnostics';

import type { IWrittenTarget } from './i-written-target.js';

/**
 * How the write-targets stage ended.
 */
export interface ITargetsOutcome {
  /** The targets whose checks passed and whose files replaced their output path. */
  writtenTargets: readonly IWrittenTarget[];
  /**
   * The targets not written. Their output paths are unchanged, and each has an
   * `Unsupported/NotYetWritten` diagnostic (a shape it cannot write yet) or a failed lint or test
   * step (a `LinterCommandError` or `TestCommandError` diagnostic).
   */
  failedTargets: readonly string[];
  /** The deliberate failure that stopped the stage, or `null`. Targets after it were not built. */
  error: DomainException | null;
}
