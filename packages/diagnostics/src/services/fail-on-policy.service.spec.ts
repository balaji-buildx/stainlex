import { describe, expect, it } from 'vitest';

import { DiagnosticSeverity } from '../enums/diagnostic-severity.enum.js';
import { FailOnThreshold } from '../enums/fail-on-threshold.enum.js';
import type { IDiagnostic } from '../interfaces/i-diagnostic.js';
import { FailOnPolicyService } from './fail-on-policy.service.js';

function diagnosticOf(severity: DiagnosticSeverity): IDiagnostic {
  return {
    code: 'Config/NotYetHonoured',
    severity,
    message: 'A finding.',
    location: { spec: null, config: null },
    target: null,
    fix: null,
  };
}

describe('FailOnPolicyService', () => {
  const policy = new FailOnPolicyService();
  const oneWarning = [diagnosticOf(DiagnosticSeverity.warning)];

  it('isFailing: warning threshold with one warning is true', () => {
    expect(policy.isFailing(oneWarning, FailOnThreshold.warning)).toBe(true);
  });

  it('isFailing: error threshold with one warning is false', () => {
    expect(policy.isFailing(oneWarning, FailOnThreshold.error)).toBe(false);
  });

  it('isFailing: never is always false', () => {
    const everySeverity = [
      DiagnosticSeverity.note,
      DiagnosticSeverity.warning,
      DiagnosticSeverity.error,
      DiagnosticSeverity.fatal,
    ].map(diagnosticOf);

    expect(policy.isFailing(everySeverity, FailOnThreshold.never)).toBe(false);
  });

  it('isFailing: a more severe diagnostic fails a lower threshold', () => {
    expect(policy.isFailing([diagnosticOf(DiagnosticSeverity.fatal)], FailOnThreshold.note)).toBe(
      true,
    );
  });

  it('isFailing: no diagnostics never fails', () => {
    expect(policy.isFailing([], FailOnThreshold.note)).toBe(false);
  });
});
