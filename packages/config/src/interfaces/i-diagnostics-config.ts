import type { DiagnosticIgnoreEntryConfig } from './i-diagnostic-ignore-entry-config.js';

/**
 * The `diagnostics` section of `stainless.yml`: suppression of individual diagnostic codes (F4).
 *
 * @remarks
 * Typed here but not yet honoured: F4 reads it when it applies suppression. The schema already
 * validates the shape, so a later task can consume it without changing the schema.
 */
export interface IDiagnosticsConfig {
  /**
   * The suppressed codes, such as `Model/NotFound`. `true` suppresses a code everywhere; a list
   * suppresses it only at the places it names.
   */
  readonly ignored?: Record<string, true | readonly DiagnosticIgnoreEntryConfig[]>;
}
