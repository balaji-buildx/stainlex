import { DiagnosticSeverity } from '../enums/diagnostic-severity.enum.js';
import type { IDiagnosticDefinition } from '../interfaces/i-diagnostic-definition.js';
import { stainlessDiagnostics } from './stainless-diagnostics.constant.js';
import { stainlexDiagnostics } from './stainlex-diagnostics.constant.js';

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
 * allow, so a stage cannot invent a code or quietly promote a note to an error (P6). The list is
 * every code the Stainless catalogue documents followed by every stainlex-only code of F4, both
 * generated from the wiki by `tools/generate-diagnostic-catalogue.mjs`. A code is added by adding
 * its wiki row and re-running the generator, and once published a code is never renamed or reused.
 * `owner` is the feature that raises the code.
 */
export const diagnosticCatalogue: readonly IDiagnosticDefinition[] = [
  ...stainlessDiagnostics,
  ...stainlexDiagnostics,
];
