import type { IAdoptionHostedService } from './i-adoption-hosted-service.js';
import type { IAdoptionInputPinning } from './i-adoption-input-pinning.js';
import type { IAdoptionPreconditionRow } from './i-adoption-precondition-row.js';
import type { IAdoptionReportDrift } from './i-adoption-report-drift.js';
import type { IAdoptionReportInvariant } from './i-adoption-report-invariant.js';
import type { IAdoptionReportLayout } from './i-adoption-report-layout.js';
import type { IAdoptionReportReleaseState } from './i-adoption-report-release-state.js';
import type { IMigrationFinding } from './i-migration-finding.js';
import type { IMigrationResult } from './i-migration-result.js';

/**
 * The adoption report (M7 design appendix §C): what `stainlex adopt` found, step by step.
 *
 * @remarks
 * It is the JSON document of `stainlex adopt --format json` (without the CLI's `schemaVersion`) and
 * the data the Markdown is written from. A section is `null` when its step did not run, and the
 * findings then say why.
 */
export interface IAdoptionReport {
  /** The layout variant; `null` when the repository was refused before one was picked. */
  layout: IAdoptionReportLayout | null;
  /** Preconditions 1 to 4, in order. */
  preconditions: readonly IAdoptionPreconditionRow[];
  /** What the user must verify by hand, worded as the runbook words it. */
  manualSteps: readonly string[];
  /** The pinning ladder's trace; `null` when it did not run. */
  pinning: IAdoptionInputPinning | null;
  /** The drift, by class; `null` when it did not run. */
  drift: IAdoptionReportDrift | null;
  /** The invariant; `null` when it did not run. */
  invariant: IAdoptionReportInvariant | null;
  /** The release state; `null` when it did not run. */
  releaseState: IAdoptionReportReleaseState | null;
  /** H1 to H12, each once, in order. */
  hostedServices: readonly IAdoptionHostedService[];
  /** One row per diagnostic, in the collector's order. */
  findings: readonly IMigrationFinding[];
  /** The verdict. */
  result: IMigrationResult;
}
