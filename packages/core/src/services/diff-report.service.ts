import type { DiagnosticJsonService } from '@stainlex/diagnostics';

import { cliResultSchemaVersion } from '../constants/cli-result-schema-version.constant.js';
import type { IDiffJsonReport } from '../interfaces/i-diff-json-report.js';
import type { IDiffOutcome } from '../interfaces/i-diff-outcome.js';

/**
 * Writes the `stainlex diff --format json` document from a diff's outcome (F41, F42): the one owner
 * of that document, so the CLI and the action's `preview` mode print the same bytes (F41
 * acceptance 4, M6 task 587).
 *
 * @remarks
 * Every key is placed explicitly in a fixed order, and the diagnostics go through
 * `DiagnosticJsonService.toOrderedDiagnostics`, so the same outcome always gives the same bytes
 * (P3). A field added to `IDiffOutcome` reaches the document only when it is placed here on purpose.
 */
export class DiffReportService {
  /**
   * @param diagnosticJsonService - orders each diagnostic's keys as F4's JSON shape does.
   */
  constructor(private readonly diagnosticJsonService: DiagnosticJsonService) {}

  /**
   * Builds the document, for a caller that embeds it in a larger JSON document.
   *
   * @param outcome - the diff's changes, findings and verdict.
   * @returns the document, its `isFailing` the outcome's verdict: the run exits `1` exactly when a
   *   kept diagnostic is at or above `--fail-on`.
   */
  toJsonReport(outcome: IDiffOutcome): IDiffJsonReport {
    return {
      schemaVersion: cliResultSchemaVersion,
      isFailing: outcome.isFailing,
      base: outcome.base,
      head: outcome.head,
      targets: outcome.targets,
      modelDiff: outcome.modelDiff,
      baselines: outcome.baselines,
      diagnostics: this.diagnosticJsonService.toOrderedDiagnostics(outcome.diagnostics),
      acknowledged: outcome.acknowledged,
    };
  }

  /**
   * Serialises the document.
   *
   * @param outcome - the diff's changes, findings and verdict.
   * @returns the document as two-space-indented JSON ending in one line feed.
   */
  renderJson(outcome: IDiffOutcome): string {
    return `${JSON.stringify(this.toJsonReport(outcome), null, 2)}\n`;
  }
}
