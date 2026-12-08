import type { IDiagnostic } from '@stainlex/diagnostics';

import type { IBuildLoaded } from './i-build-loaded.js';

/**
 * What the source stages of a run found, for a command that reads them without building (F46
 * `migrate`).
 */
export interface IInspectedSources {
  /** What was loaded before the run ended, or `null` when it stopped before the config was read. */
  loaded: IBuildLoaded | null;
  /** The findings, past `diagnostics.ignored`, with their paths relative to the workspace root. */
  diagnostics: readonly IDiagnostic[];
}
