import type { DiagnosticCollector } from '../services/diagnostic-collector.service.js';
import type { DiagnosticJsonService } from '../services/diagnostic-json.service.js';
import type { DiagnosticSuppressionService } from '../services/diagnostic-suppression.service.js';
import type { FailOnPolicyService } from '../services/fail-on-policy.service.js';

/**
 * The services the diagnostics package wires up, handed to the composition root.
 */
export interface IDiagnosticsModule {
  /**
   * Creates an empty collector over the diagnostic catalogue.
   *
   * @remarks
   * A factory rather than an instance because a collector holds the findings of one run.
   */
  createCollector(): DiagnosticCollector;
  /** Decides whether a run fails, given its diagnostics and the `--fail-on` threshold. */
  failOnPolicyService: FailOnPolicyService;
  /** Renders diagnostics as the byte-stable JSON the CLI, Studio and language server consume. */
  diagnosticJsonService: DiagnosticJsonService;
  /** Removes the diagnostics `diagnostics.ignored` suppresses and notes the stale entries. */
  diagnosticSuppressionService: DiagnosticSuppressionService;
}
