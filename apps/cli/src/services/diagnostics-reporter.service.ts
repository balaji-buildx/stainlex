import type { IBuildOutcome, IWrittenTarget } from '@stainlex/core';
import {
  DomainException,
  type DiagnosticJsonService,
  type IConfigLocation,
  type IDiagnostic,
  type ISpecLocation,
} from '@stainlex/diagnostics';
import { CommanderError } from 'commander';

import { OutputFormat } from '../enums/output-format.enum.js';
import type { IJsonReport } from '../interfaces/i-json-report.js';

/**
 * The CLI's only writer to stdout and stderr (conventions §3, P6).
 *
 * @remarks
 * - `--format json` prints one JSON document on stdout and nothing on stderr: the diagnostics in
 *   F4's shape, the targets written and not written, and the deliberate failure that ended the run,
 *   if any ({@link IJsonReport}), so a CI step can parse every finished run.
 * - `--format pretty` prints each diagnostic, a line per target and a summary on stdout, and a
 *   deliberate failure that ended the run on stderr.
 * - A run that never produced an outcome (a usage error, an internal fault) is reported on stderr,
 *   in either format.
 * - Every write is one string with LF line endings, so output is the same on every platform (P3).
 */
export class DiagnosticsReporterService {
  /**
   * @param diagnosticJsonService - renders diagnostics in F4's JSON shape.
   */
  constructor(private readonly diagnosticJsonService: DiagnosticJsonService) {}

  /**
   * Prints a finished run.
   *
   * @param outcome - its diagnostics, its targets and the failure that ended it, if any.
   * @param format - `--format`.
   */
  reportOutcome(outcome: IBuildOutcome, format: OutputFormat): void {
    if (format === OutputFormat.json) {
      this.writeOut(`${JSON.stringify(this.toJsonReport(outcome), null, 2)}\n`);
      return;
    }
    const lines = [
      ...outcome.diagnostics.map((diagnostic) => this.renderDiagnostic(diagnostic)),
      ...outcome.writtenTargets.map((writtenTarget) => this.renderWrittenTarget(writtenTarget)),
      ...outcome.failedTargets.map(
        (target) =>
          `Did not write ${target}: its lint or test step failed, so its output path is unchanged.`,
      ),
      this.renderSummary(outcome),
    ];
    this.writeOut(`${lines.join('\n')}\n`);
    if (outcome.error !== null) {
      this.writeErr(`error: ${outcome.error.message}\n`);
    }
  }

  /**
   * Prints a run that threw.
   *
   * @param error - what was thrown.
   * @param debug - `--debug`: print the stack trace of an internal fault.
   * @remarks
   * Commander has already printed its own usage errors through {@link writeErr}, so they are not
   * printed twice.
   */
  reportError(error: unknown, debug: boolean): void {
    if (error instanceof CommanderError) {
      return;
    }
    if (error instanceof DomainException) {
      this.writeErr(`error: ${error.message}\n`);
      return;
    }
    const message = error instanceof Error ? error.message : String(error);
    const detail =
      debug && error instanceof Error
        ? (error.stack ?? message)
        : 'Run again with --debug for the stack trace.';
    this.writeErr(`internal error: ${message}\n${detail}\n`);
  }

  /**
   * Writes text to stdout, for commander's help and version output and for results.
   *
   * @param text - the text, already ending in a newline.
   */
  writeOut(text: string): void {
    process.stdout.write(text);
  }

  /**
   * Writes text to stderr, for commander's usage errors.
   *
   * @param text - the text, already ending in a newline.
   */
  writeErr(text: string): void {
    process.stderr.write(text);
  }

  /**
   * The `--format json` document, with every key in a fixed order (P3).
   */
  private toJsonReport(outcome: IBuildOutcome): IJsonReport {
    return {
      diagnostics: this.diagnosticJsonService.toOrderedDiagnostics(outcome.diagnostics),
      writtenTargets: outcome.writtenTargets.map((writtenTarget) => ({
        target: writtenTarget.target,
        outputPath: writtenTarget.outputPath,
        fileCount: writtenTarget.fileCount,
      })),
      failedTargets: outcome.failedTargets,
      error:
        outcome.error === null
          ? null
          : {
              code: outcome.error.code,
              message: outcome.error.message,
              exitCode: outcome.error.exitCode,
            },
    };
  }

  /**
   * One diagnostic: severity, code and location, then the message and the fix, indented.
   */
  private renderDiagnostic(diagnostic: IDiagnostic): string {
    const location = diagnostic.location.spec ?? diagnostic.location.config;
    const header = [
      diagnostic.severity,
      diagnostic.code,
      location === null ? null : this.renderLocation(location),
      diagnostic.target === null ? null : `[${diagnostic.target}]`,
    ]
      .filter((part) => part !== null)
      .join(' ');
    const fix = diagnostic.fix === null ? [] : [`  fix: ${diagnostic.fix}`];
    return [header, `  ${diagnostic.message.replaceAll('\n', '\n  ')}`, ...fix].join('\n');
  }

  /**
   * `file:line:column`, then the key path or JSON pointer that names the place.
   */
  private renderLocation(location: ISpecLocation | IConfigLocation): string {
    const place = 'keyPath' in location ? location.keyPath : location.jsonPointer;
    return `${location.file}:${location.line}:${location.column} ${place}`;
  }

  /**
   * One written target. Only a target whose lint and test steps passed is written.
   */
  private renderWrittenTarget(writtenTarget: IWrittenTarget): string {
    return `Wrote ${writtenTarget.target} to ${writtenTarget.outputPath} (${writtenTarget.fileCount} files); lint and tests passed.`;
  }

  /**
   * The count of diagnostics and whether the run failed.
   */
  private renderSummary(outcome: IBuildOutcome): string {
    const result = outcome.isFailing ? 'failed' : 'succeeded';
    return `${outcome.diagnostics.length} diagnostic(s); the run ${result}.`;
  }
}
