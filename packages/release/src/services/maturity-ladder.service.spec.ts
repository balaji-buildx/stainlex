import { type IDiagnostic, DiagnosticSeverity } from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import { MaturityRung } from '../enums/maturity-rung.enum.js';
import { MaturityLadderService } from './maturity-ladder.service.js';

/** A finding of one severity; only the severity matters to the ladder. */
const finding = (severity: DiagnosticSeverity): IDiagnostic => ({
  code: 'Spec/Example',
  severity,
  message: 'an example',
  location: { spec: null, config: null, surface: null },
  target: null,
  fix: null,
});

describe('MaturityLadderService', () => {
  const service = new MaturityLadderService();

  it.each([
    ['an Error', [DiagnosticSeverity.error, DiagnosticSeverity.warning], MaturityRung.alpha],
    ['a Fatal', [DiagnosticSeverity.fatal], MaturityRung.alpha],
    ['a Warning', [DiagnosticSeverity.warning, DiagnosticSeverity.note], MaturityRung.zeroZero],
    ['a Note', [DiagnosticSeverity.note], MaturityRung.zeroMinor],
    ['nothing', [], MaturityRung.stable],
  ])(
    'puts an SDK with %s remaining on the rung that finding holds it on',
    (_name, severities, rung) => {
      const position = service.placeOnLadder(severities.map(finding));

      expect(position.rung).toBe(rung);
    },
  );

  it('counts what remains by severity, a Fatal as an Error', () => {
    const position = service.placeOnLadder(
      [
        DiagnosticSeverity.fatal,
        DiagnosticSeverity.error,
        DiagnosticSeverity.warning,
        DiagnosticSeverity.note,
        DiagnosticSeverity.note,
      ].map(finding),
    );

    expect(position).toEqual({
      rung: MaturityRung.alpha,
      errorCount: 2,
      warningCount: 1,
      noteCount: 2,
    });
  });
});
