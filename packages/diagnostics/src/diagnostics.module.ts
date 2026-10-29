import { diagnosticCatalogue } from './constants/diagnostic-catalogue.constant';
import type { IDiagnosticsModule } from './interfaces/i-diagnostics-module';
import { DiagnosticCollector } from './services/diagnostic-collector.service';
import { DiagnosticJsonService } from './services/diagnostic-json.service';
import { FailOnPolicyService } from './services/fail-on-policy.service';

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
  };
}
