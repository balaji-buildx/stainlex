import type { IDiagnosticsDelta } from './i-diagnostics-delta.js';
import type { IDiffOutcome } from './i-diff-outcome.js';

/**
 * What `stainlex preview` found (F40, F42): F41's diff of the base and the working tree, and the
 * diagnostics the change introduced and fixed.
 */
export interface IPreviewOutcome {
  /** The diff, `diff --breaking`'s own outcome; its `base` is the revision the preview used. */
  diff: IDiffOutcome;
  /** The findings the working tree introduced and fixed against the base build. */
  delta: IDiagnosticsDelta;
  /**
   * Whether the run exits `1`: the diff failed, or a diagnostic the change introduced is at or above
   * `--fail-on` (F40 acceptance 3).
   */
  isFailing: boolean;
}
