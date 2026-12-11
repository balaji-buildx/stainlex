import type { IDiagnostic } from '@stainlex/diagnostics';

import type { IRedactionSet } from './i-redaction-set.js';

/**
 * What the pre-flight of one check decided before it runs (F48, design §5 step 3).
 *
 * @remarks
 * A check whose pre-flight raised an Error is reported `skipped` and never sends a request.
 */
export interface ICheckPreflight {
  /** The value of `{{baseUrl}}`: the environment's, else the SDK model's of that name, else the spec's first server. */
  baseUrl: string | null;
  /** Every `{{env.NAME}}` the check needs that the environment does not set, sorted. */
  missingEnvironmentNames: readonly string[];
  /** The secrets the check's results must never show. */
  redactionSet: IRedactionSet;
  /** `Monitor/EnvironmentVariableMissing` and `Monitor/ApiModelUnavailable`, when raised; empty otherwise. */
  diagnostics: readonly IDiagnostic[];
}
