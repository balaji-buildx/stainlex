import { DiagnosticJsonService } from '@stainlex/diagnostics';
import type { IMonitorRunReport } from '@stainlex/monitor';

import { OutputFormat } from '../enums/output-format.enum.js';
import type { DiagnosticsReporterService } from './diagnostics-reporter.service.js';

/**
 * Prints a `monitor run` report (F48, design §3.4), through the one reporter that writes to stdout and stderr.
 *
 * @remarks
 * Only `--format json` is built: the report as one JSON document, the one `monitor explain` reads. `pretty` and
 * `junit` print nothing until task 941 adds them.
 */
export class MonitorRunReporterService {
  private readonly diagnosticJsonService = new DiagnosticJsonService();

  /**
   * @param diagnosticsReporterService - the only writer to stdout and stderr.
   */
  constructor(private readonly diagnosticsReporterService: DiagnosticsReporterService) {}

  /**
   * Prints one run's report.
   *
   * @param report - what the run found.
   * @param format - `--format`.
   */
  reportRun(report: IMonitorRunReport, format: OutputFormat): void {
    if (format !== OutputFormat.json) {
      return;
    }
    const document: IMonitorRunReport = {
      ...report,
      diagnostics: this.diagnosticJsonService.toOrderedDiagnostics(report.diagnostics),
    };
    this.diagnosticsReporterService.writeOut(`${JSON.stringify(document, null, 2)}\n`);
  }
}
