import { describe, expect, it } from 'vitest';

import { createDiagnosticsModule } from './diagnostics.module.js';
import { DiagnosticSeverity } from './enums/diagnostic-severity.enum.js';

describe('createDiagnosticsModule', () => {
  it('creates an independent collector on every call', () => {
    const diagnosticsModule = createDiagnosticsModule();
    const first = diagnosticsModule.createCollector();
    const second = diagnosticsModule.createCollector();

    first.add({
      code: 'OpenAPISpecFatalError',
      severity: DiagnosticSeverity.fatal,
      message: 'The spec cannot be parsed.',
      location: { spec: null, config: null, surface: null },
      target: null,
      fix: null,
    });

    expect(first.hasFatal()).toBe(true);
    expect(second.hasFatal()).toBe(false);
  });
});
