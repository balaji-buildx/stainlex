import type { IDiagnostic } from '@stainlex/diagnostics';

/** What `stainlex monitor setup` did (R2). Every refusal is a diagnostic here, never a rejection. */
export interface IDenoSetupOutcome {
  /** Every URL announced before it was fetched, in order; empty when nothing was fetched. */
  readonly fetchedUrls: readonly string[];
  /** Where the Deno executable is, or would have been put; `null` when the platform is not pinned. */
  readonly denoPath: string | null;
  /** The `DENO_DIR` holding the script libraries; `null` for a binary-only setup or an unpinned platform. */
  readonly denoDirectory: string | null;
  /** Whether the setup markers already matched, so nothing was fetched or written. */
  readonly isAlreadySetUp: boolean;
  /**
   * The refusal, if any: `Monitor/DenoPlatformUnsupported`, `Monitor/DenoDownloadMismatch`,
   * `Monitor/DenoLibraryMismatch` or `Monitor/DenoSetupFailed`. Empty on success; a refused setup writes no marker.
   */
  readonly diagnostics: readonly IDiagnostic[];
}
