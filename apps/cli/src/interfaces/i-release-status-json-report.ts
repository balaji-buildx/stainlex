import type { IMaturityPosition } from '@stainlex/core';
import type { IDiagnostic } from '@stainlex/diagnostics';

/**
 * What `stainlex release status --format json` prints (F38, F42).
 *
 * @remarks
 * A document of its own, not the build and lint result. Keys are written in this order. Its schema is
 * `releaseStatusResultSchema`, one of the documents `stainlex schema --result` accepts.
 */
export interface IReleaseStatusJsonReport {
  /** The result schema's version, `cliResultSchemaVersion`. */
  schemaVersion: number;
  /** Whether the run exits `1`: a finding at or above `--fail-on`. */
  isFailing: boolean;
  /** The manifest's version of the root package, or `null` when there is none. */
  currentVersion: string | null;
  /** The version the next release carries, or `null` when there is nothing to release. */
  nextVersion: string | null;
  /** The changelog section the next release would add, or `null` when there is nothing to release. */
  changelogPreview: string | null;
  /** Where the SDK stands on the maturity ladder. */
  maturity: IMaturityPosition;
  /** The findings behind the maturity position, in the collector's deterministic order. */
  diagnostics: readonly IDiagnostic[];
}
