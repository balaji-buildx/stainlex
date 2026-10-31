import { describe, expect, it } from 'vitest';

import { DiagnosticSeverity } from '../enums/diagnostic-severity.enum.js';
import { diagnosticCatalogue, severityRank } from './diagnostic-catalogue.constant.js';

describe('diagnosticCatalogue', () => {
  it('lists each code once', () => {
    const codes = diagnosticCatalogue.map((definition) => definition.code);

    expect(new Set(codes).size).toBe(codes.length);
  });

  it('allows at least one severity for every code', () => {
    for (const definition of diagnosticCatalogue) {
      expect(definition.allowedSeverities.length).toBeGreaterThan(0);
    }
  });

  it('catalogues OAS/DuplicateKey as an F1 error', () => {
    expect(diagnosticCatalogue).toContainEqual({
      code: 'OAS/DuplicateKey',
      allowedSeverities: [DiagnosticSeverity.error],
      owner: 'F1',
    });
  });

  it('catalogues OAS/NotValid as an F1 error that may also be a warning (D28: no info.version)', () => {
    expect(diagnosticCatalogue).toContainEqual({
      code: 'OAS/NotValid',
      allowedSeverities: [DiagnosticSeverity.warning, DiagnosticSeverity.error],
      owner: 'F1',
    });
  });
});

describe('severityRank', () => {
  it('lists severities from most to least severe', () => {
    expect(severityRank).toEqual([
      DiagnosticSeverity.fatal,
      DiagnosticSeverity.error,
      DiagnosticSeverity.warning,
      DiagnosticSeverity.note,
    ]);
  });
});
