import type { IDiagnostic } from '@stainlex/diagnostics';

import type { IBuildSources } from './i-build-sources.js';
import type { IRelativePathScope } from './i-relative-path-scope.js';

/**
 * What the source stages of a run found, for a command that reads them without building (F46
 * `migrate`).
 */
export interface IInspectedSources {
  /** The validated inputs, or `null` when the config or the spec is invalid, or a Fatal stopped the run. */
  sources: IBuildSources | null;
  /** The findings, past `diagnostics.ignored`, with their paths relative to the workspace root. */
  diagnostics: readonly IDiagnostic[];
  /** What the run's paths are relative to; the start directory when discovery did not return. */
  pathScope: IRelativePathScope;
}
