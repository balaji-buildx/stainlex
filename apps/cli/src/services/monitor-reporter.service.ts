import type {
  IDenoSetupOutcome,
  IMonitorBundleOutcome,
  IMonitorBundleSummary,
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
   * Prints what `monitor bundle` did: the paths written and the diagnostics as {@link reportWrite} prints them, then,
   * under `pretty`, one summary line ending in the worst-case number of outbound requests one run can make, and when
   * the bundle has scripts (Lambda only) a line saying their fetches are not bounded and not counted. Under
   * `json` the outcome's `summary` is part of the one document.
   *
   * @param outcome - the write outcome and the bundle's summary (`null` when refused).
   * @param format - `--format`.
   */
  reportBundle(outcome: IMonitorBundleOutcome, format: OutputFormat): void {
    this.reportWrite(outcome, format, false);
    if (format !== OutputFormat.json && outcome.summary !== null) {
      const scriptNote =
        outcome.summary.scripts > 0
          ? ['Script fetches are not bounded and are not included in that count.']
          : [];
      this.writeLines([this.renderBundleSummary(outcome.summary), ...scriptNote]);
    }
  }

  /**
   * Prints a URL `monitor setup` is about to fetch, before it is fetched (P8), so a user sees every host it reaches.
   * Under `json` nothing is printed: the outcome's `fetchedUrls` lists them.
   *
   * @param url - the URL, announced by the setup service before anything is sent to it.
   * @param format - `--format`.
   */
  reportSetupFetch(url: string, format: OutputFormat): void {
    if (format !== OutputFormat.json) {
      this.writeLines([`fetching ${url}`]);
    }
  }

  /**
   * Prints what `monitor setup` did: where Deno and its script libraries are, or that it was already set up, and any
   * refusal.
   *
   * @param outcome - the setup's outcome.
   * @param format - `--format`: lines under `pretty`, the outcome as one JSON document with its diagnostics in F4's
   *   shape under `json`. The JSON's `fetchedUrls` drop each URL's query and fragment, because a redirect's signed
   *   URL carries a token that must not reach a file or a log; the terminal line keeps the full URL (P8).
   */
  reportSetup(outcome: IDenoSetupOutcome, format: OutputFormat): void {
    if (format === OutputFormat.json) {
      this.writeJson({
        ...outcome,
        fetchedUrls: outcome.fetchedUrls.map((url) => this.stripQuery(url)),
        diagnostics: this.diagnosticJsonService.toOrderedDiagnostics(outcome.diagnostics),
      });
      return;
    }
    const diagnosticLines = outcome.diagnostics.map((diagnostic) =>
      this.diagnosticsReporterService.renderDiagnostic(diagnostic),
    );
    if (outcome.diagnostics.length > 0 || outcome.denoPath === null) {
      this.writeLines(diagnosticLines);
      return;
    }
    if (outcome.isAlreadySetUp) {
      this.writeLines([`already set up at ${outcome.denoPath}`]);
      return;
    }
    this.writeLines([
      `Deno: ${outcome.denoPath}`,
      ...(outcome.denoDirectory === null ? [] : [`Script libraries: ${outcome.denoDirectory}`]),
    ]);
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
   * One line summing up a bundle (M16 design §6 step 7).
   *
   * @param summary - what the bundle holds.
   * @returns such as `Bundled 2 checks (5 steps, 1 script, 4 validators) for aws-lambda: 3 files, 199.3 MiB unzipped;
   *   one run makes at most 12 outbound requests.`
   */
  private renderBundleSummary(summary: IMonitorBundleSummary): string {
    const size = (summary.unzippedBytes / (1024 * 1024)).toFixed(1);
    const count = (value: number, noun: string): string =>
      `${value} ${noun}${value === 1 ? '' : 's'}`;
    return `Bundled ${count(summary.checks, 'check')} (${count(summary.steps, 'step')}, ${count(summary.scripts, 'script')}, ${count(summary.validators, 'validator')}) for ${summary.target}: ${count(summary.files, 'file')}, ${size} MiB unzipped; one run makes at most ${count(summary.worstCaseRequests, 'outbound request')}.`;
  }

  /**
   * Drops a URL's query and fragment, which hold a signed redirect's token.
   */
  private stripQuery(url: string): string {
    const { origin, pathname } = new URL(url);
    return `${origin}${pathname}`;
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
  private writeJson(
    document: IMonitorWriteOutcome | IMonitorExplanation | IDenoSetupOutcome | SchemaObject,
  ): void {
    this.diagnosticsReporterService.writeOut(`${JSON.stringify(document, null, 2)}\n`);
  }
}
