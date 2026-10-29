import type { IWrittenTarget } from '@stainlex/core';
import type { IDiagnostic } from '@stainlex/diagnostics';

import type { IJsonReportError } from './i-json-report-error.js';

/**
 * What `--format json` prints for a run that finished: the result of one `build` or `lint`.
 *
 * @remarks
 * Keys are written in this order on every run. The diagnostics are F4's JSON objects, field order
 * included, so a consumer of F4's diagnostic shape reads them unchanged.
 */
export interface IJsonReport {
  /** Every finding, in the collector's order. */
  diagnostics: readonly IDiagnostic[];
  /** The targets written. */
  writtenTargets: readonly IWrittenTarget[];
  /** The targets not written because a lint or test step failed. */
  failedTargets: readonly string[];
  /** The deliberate failure that ended the run, or `null`. */
  error: IJsonReportError | null;
}
