import { diagnosticCatalogue } from './constants/diagnostic-catalogue.constant.js';
import type { IDiagnosticsModule } from './interfaces/i-diagnostics-module.js';
import { DiagnosticCollector } from './services/diagnostic-collector.service.js';
import { DiagnosticJsonService } from './services/diagnostic-json.service.js';
import { DiagnosticSuppressionService } from './services/diagnostic-suppression.service.js';
import { FailOnPolicyService } from './services/fail-on-policy.service.js';

/**
 * Wires the diagnostics package: constructs its services and hands them to the composition root.
 *
 * @returns the collector factory and the stateless services.
 * @remarks
 * There is no dependency-injection framework. The composition root in `packages/core` calls this
 * once and passes the pieces to the stages that need them.
 */
export function createDiagnosticsModule(): IDiagnosticsModule {
  return {
    createCollector: () => new DiagnosticCollector(diagnosticCatalogue),
    failOnPolicyService: new FailOnPolicyService(),
    diagnosticJsonService: new DiagnosticJsonService(),
    diagnosticSuppressionService: new DiagnosticSuppressionService(diagnosticCatalogue),
  };
}
