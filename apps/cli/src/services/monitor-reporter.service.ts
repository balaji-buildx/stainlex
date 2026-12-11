import type {
  IMonitorExplanation,
  IMonitorWriteOutcome,
  IRunscopeImportOutcome,
} from '@stainlex/monitor';
import { DiagnosticJsonService } from '@stainlex/diagnostics';
import type { SchemaObject } from 'ajv';

import { OutputFormat } from '../enums/output-format.enum.js';
import type { DiagnosticsReporterService } from './diagnostics-reporter.service.js';

/**
 * Prints what the `monitor` commands that do not run checks found (F48, design §3.4), through the one reporter that
 * writes to stdout and stderr.
 *
 * @remarks
 * A reporter of its own, like `PreviewReporterService`: it writes only through `DiagnosticsReporterService.writeOut`.
 * `monitor run` and `monitor daemon` print through `MonitorRunReporterService`.
 */
export class MonitorReporterService {
  private readonly diagnosticJsonService = new DiagnosticJsonService();

  /**
   * @param diagnosticsReporterService - the only writer to stdout and stderr.
   */
  constructor(private readonly diagnosticsReporterService: DiagnosticsReporterService) {}

  /**
   * Prints what a command that writes files did: `monitor init`, `monitor import runscope` and `monitor generate`.
   *
   * @param outcome - the paths planned and written, and the diagnostics; for `import runscope`, also the report text.
   * @param isDryRun - whether the command ran under `--dry-run`: `pretty` then lists the planned paths as ones it
   *   would write, then prints the import report when the outcome has one, since no file holds it; otherwise it lists
   *   the paths written, so a refused write lists none.
   * @param format - `--format`: a line per path and per diagnostic under `pretty`, the outcome as one JSON document
   *   with its diagnostics in F4's shape under `json`.
   */
  reportWrite(
    outcome: IMonitorWriteOutcome | IRunscopeImportOutcome,
    format: OutputFormat,
    isDryRun: boolean,
  ): void {
    if (format === OutputFormat.json) {
      this.writeJson({
        ...outcome,
        diagnostics: this.diagnosticJsonService.toOrderedDiagnostics(outcome.diagnostics),
      });
      return;
    }
    const paths = isDryRun ? outcome.plannedPaths : outcome.writtenPaths;
    const verb = isDryRun ? 'Would write' : 'Wrote';
    const lines = [
      ...paths.map((path) => `${verb} ${path}`),
      ...outcome.diagnostics.map((diagnostic) =>
        this.diagnosticsReporterService.renderDiagnostic(diagnostic),
      ),
    ];
    this.writeLines(lines);
    if (isDryRun && 'reportText' in outcome) {
      this.diagnosticsReporterService.writeOut(outcome.reportText);
    }
  }

  /**
   * Prints a check-file or run-report schema, indented, on stdout.
   *
   * @param schema - the schema.
   */
  reportSchema(schema: SchemaObject): void {
    this.writeJson(schema);
  }

  /**
   * Prints why each failed check failed and what to run next.
   *
   * @param explanation - one entry per failed check.
   * @param format - `--format`: lines under `pretty`, the explanation as one JSON document under `json`.
   */
  reportExplanation(explanation: IMonitorExplanation, format: OutputFormat): void {
    if (format === OutputFormat.json) {
      this.writeJson(explanation);
      return;
    }
    this.writeLines(
      explanation.checks.flatMap((check) => [
        `${check.check}: ${check.failureClass}, ${check.summary}`,
        ...check.evidence.map((line) => `  ${line}`),
        `  next: ${check.nextCommand}`,
      ]),
    );
  }

  /**
   * Writes lines on stdout, each ending in a line feed; nothing when there are none.
   */
  private writeLines(lines: readonly string[]): void {
    if (lines.length > 0) {
      this.diagnosticsReporterService.writeOut(`${lines.join('\n')}\n`);
    }
  }

  /**
   * Writes one JSON document on stdout: two-space indented, ending in a line feed.
   */
  private writeJson(document: IMonitorWriteOutcome | IMonitorExplanation | SchemaObject): void {
    this.diagnosticsReporterService.writeOut(`${JSON.stringify(document, null, 2)}\n`);
  }
}
