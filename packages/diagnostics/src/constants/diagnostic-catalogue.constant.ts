import { DiagnosticSeverity } from '../enums/diagnostic-severity.enum.js';
import type { IDiagnosticDefinition } from '../interfaces/i-diagnostic-definition.js';

/**
 * Diagnostic severities from most to least severe.
 *
 * @remarks
 * The one place that says which severity is worse. Sorting and the `--fail-on` comparison both
 * read a severity's index here, so a severity's rank is never restated and the two can never
 * disagree. A lower index is more severe.
 */
export const severityRank: readonly DiagnosticSeverity[] = [
  DiagnosticSeverity.fatal,
  DiagnosticSeverity.error,
  DiagnosticSeverity.warning,
  DiagnosticSeverity.note,
];

/**
 * Every diagnostic code stainlex can raise, with the severities each may be raised at.
 *
 * @remarks
 * The collector refuses a code that is not listed here, or a listed code at a severity it does not
 * allow, so a stage cannot invent a code or quietly promote a note to an error (P6). This is the
 * M0 set. A code is added here as the feature that raises it ships, and once published a code is
 * never renamed or reused. `owner` is the feature that raises the code.
 */
export const diagnosticCatalogue: readonly IDiagnosticDefinition[] = [
  {
    code: 'Config/NotYetHonoured',
    allowedSeverities: [
      DiagnosticSeverity.note,
      DiagnosticSeverity.warning,
      DiagnosticSeverity.error,
    ],
    owner: 'F2',
  },
  {
    code: 'Config/UndocumentedKey',
    allowedSeverities: [DiagnosticSeverity.warning, DiagnosticSeverity.error],
    owner: 'F2',
  },
  { code: 'Config/UnknownEdition', allowedSeverities: [DiagnosticSeverity.error], owner: 'F3' },
  { code: 'Config/SchemaViolation', allowedSeverities: [DiagnosticSeverity.error], owner: 'F2' },
  { code: 'Config/DuplicateKey', allowedSeverities: [DiagnosticSeverity.error], owner: 'F2' },
  {
    code: 'Migration/AmbiguousConfigFile',
    allowedSeverities: [DiagnosticSeverity.fatal],
    owner: 'F2',
  },
  { code: 'OpenAPISpecFatalError', allowedSeverities: [DiagnosticSeverity.fatal], owner: 'F1' },
  { code: 'OAS/ReferenceNotFound', allowedSeverities: [DiagnosticSeverity.error], owner: 'F1' },
  // A Warning only for a missing `info.version` (D28); every other shape problem is an Error.
  {
    code: 'OAS/NotValid',
    allowedSeverities: [DiagnosticSeverity.warning, DiagnosticSeverity.error],
    owner: 'F1',
  },
  { code: 'OAS/DuplicateKey', allowedSeverities: [DiagnosticSeverity.error], owner: 'F1' },
  { code: 'Endpoint/NotConfigured', allowedSeverities: [DiagnosticSeverity.note], owner: 'F6' },
  { code: 'Endpoint/IsIgnored', allowedSeverities: [DiagnosticSeverity.note], owner: 'F6' },
  { code: 'Endpoint/NotFound', allowedSeverities: [DiagnosticSeverity.error], owner: 'F6' },
  {
    code: 'Endpoint/BothSpecifiedAndUnspecified',
    allowedSeverities: [DiagnosticSeverity.error],
    owner: 'F6',
  },
  { code: 'Method/NameNotValid', allowedSeverities: [DiagnosticSeverity.error], owner: 'F6' },
  { code: 'Parameter/NotFound', allowedSeverities: [DiagnosticSeverity.warning], owner: 'F6' },
  {
    code: 'Security/SchemeNotFound',
    allowedSeverities: [DiagnosticSeverity.error],
    owner: 'F11',
  },
  { code: 'FormatterCommandError', allowedSeverities: [DiagnosticSeverity.error], owner: 'F35' },
  { code: 'LinterCommandError', allowedSeverities: [DiagnosticSeverity.error], owner: 'F35' },
  { code: 'TestCommandError', allowedSeverities: [DiagnosticSeverity.error], owner: 'F35' },
];
