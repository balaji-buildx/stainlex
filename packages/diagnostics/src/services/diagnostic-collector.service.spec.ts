import { describe, expect, it } from 'vitest';

import { diagnosticCatalogue } from '../constants/diagnostic-catalogue.constant';
import { DiagnosticSeverity } from '../enums/diagnostic-severity.enum';
import { UnknownDiagnosticCodeException } from '../exceptions/unknown-diagnostic-code.exception';
import type { IDiagnostic } from '../interfaces/i-diagnostic';
import type { ISpecLocation } from '../interfaces/i-spec-location';
import { DiagnosticCollector } from './diagnostic-collector.service';

const noteCode = 'Config/NotYetHonoured';
const warningCode = 'Config/UndocumentedKey';
const fatalCode = 'OpenAPISpecFatalError';

/** Builds a diagnostic; every field a test does not care about is fixed. */
function diagnosticWith(
  code: string,
  severity: DiagnosticSeverity,
  spec: ISpecLocation | null = null,
): IDiagnostic {
  return {
    code,
    severity,
    message: 'A finding.',
    location: { spec, config: null },
    target: null,
    fix: null,
  };
}

function specAt(file: string, line: number, column: number): ISpecLocation {
  return { file, line, column, jsonPointer: '/' };
}

function createCollector(): DiagnosticCollector {
  return new DiagnosticCollector(diagnosticCatalogue);
}

describe('DiagnosticCollector', () => {
  it('sorts fatal before error before warning before note', () => {
    const collector = createCollector();
    collector.add(diagnosticWith(noteCode, DiagnosticSeverity.note));
    collector.add(diagnosticWith(noteCode, DiagnosticSeverity.warning));
    collector.add(diagnosticWith(fatalCode, DiagnosticSeverity.fatal));
    collector.add(diagnosticWith(noteCode, DiagnosticSeverity.error));

    expect(collector.list().map((diagnostic) => diagnostic.severity)).toEqual([
      DiagnosticSeverity.fatal,
      DiagnosticSeverity.error,
      DiagnosticSeverity.warning,
      DiagnosticSeverity.note,
    ]);
  });

  it('breaks severity ties by file, then line, then column, then code', () => {
    const collector = createCollector();
    const warning = DiagnosticSeverity.warning;
    collector.add(diagnosticWith(warningCode, warning, specAt('b.yml', 1, 1)));
    collector.add(diagnosticWith(warningCode, warning, specAt('a.yml', 2, 1)));
    collector.add(diagnosticWith(warningCode, warning, specAt('a.yml', 1, 5)));
    collector.add(diagnosticWith(warningCode, warning, specAt('a.yml', 1, 2)));
    collector.add(diagnosticWith(warningCode, warning, specAt('a.yml', 1, 1)));
    collector.add(diagnosticWith(noteCode, warning, specAt('a.yml', 1, 1)));
    collector.add(diagnosticWith(warningCode, warning));

    expect(
      collector
        .list()
        .map(({ code, location }) => [
          code,
          location.spec?.file,
          location.spec?.line,
          location.spec?.column,
        ]),
    ).toEqual([
      [warningCode, undefined, undefined, undefined],
      [noteCode, 'a.yml', 1, 1],
      [warningCode, 'a.yml', 1, 1],
      [warningCode, 'a.yml', 1, 2],
      [warningCode, 'a.yml', 1, 5],
      [warningCode, 'a.yml', 2, 1],
      [warningCode, 'b.yml', 1, 1],
    ]);
  });

  it('orders by the config location when a diagnostic has no spec location', () => {
    const collector = createCollector();
    const configDiagnostic: IDiagnostic = {
      ...diagnosticWith(warningCode, DiagnosticSeverity.warning),
      location: { spec: null, config: { file: 'a.yml', line: 1, column: 1, keyPath: 'x' } },
    };
    collector.add(diagnosticWith(warningCode, DiagnosticSeverity.warning, specAt('b.yml', 1, 1)));
    collector.add(configDiagnostic);

    expect(collector.list()[0]).toBe(configDiagnostic);
  });

  it('rejects an uncatalogued code with UnknownDiagnosticCodeException', () => {
    const collector = createCollector();

    expect(() => {
      collector.add(diagnosticWith('Made/Up', DiagnosticSeverity.error));
    }).toThrow(UnknownDiagnosticCodeException);
    expect(collector.list()).toEqual([]);
  });

  it('rejects Endpoint/NotConfigured raised as error', () => {
    const collector = createCollector();

    expect(() => {
      collector.add(diagnosticWith('Endpoint/NotConfigured', DiagnosticSeverity.error));
    }).toThrow(UnknownDiagnosticCodeException);
    expect(collector.list()).toEqual([]);
  });

  it('accepts Endpoint/NotConfigured raised as note', () => {
    const collector = createCollector();

    collector.add(diagnosticWith('Endpoint/NotConfigured', DiagnosticSeverity.note));

    expect(collector.list()).toHaveLength(1);
  });

  it('hasFatal is true after one fatal', () => {
    const collector = createCollector();
    collector.add(diagnosticWith(noteCode, DiagnosticSeverity.error));
    expect(collector.hasFatal()).toBe(false);

    collector.add(diagnosticWith(fatalCode, DiagnosticSeverity.fatal));

    expect(collector.hasFatal()).toBe(true);
  });

  it('returns a fresh list each time, so a caller cannot reorder the collector', () => {
    const collector = createCollector();
    collector.add(diagnosticWith(noteCode, DiagnosticSeverity.note));
    collector.add(diagnosticWith(fatalCode, DiagnosticSeverity.fatal));

    const firstList = collector.list();
    const secondList = collector.list();

    expect(firstList).not.toBe(secondList);
    expect(firstList).toEqual(secondList);
  });
});
