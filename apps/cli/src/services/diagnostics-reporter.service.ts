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

/**
 * The CLI's only writer to stdout and stderr (conventions §3, P6).
 *
 * @remarks
 * - `--format json` prints the diagnostic list and nothing else on stdout, exactly as F4 specifies,
 *   so a CI step can parse it; a successful run then prints nothing on stderr.
 * - `--format pretty` prints each diagnostic and a line per written target on stdout.
 * - Problems that are not diagnostics (a usage error, a missing input, an internal fault) go to
 *   stderr, in either format.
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
   * @param outcome - its diagnostics and written targets.
   * @param format - `--format`.
   */
  reportOutcome(outcome: IBuildOutcome, format: OutputFormat): void {
    if (format === OutputFormat.json) {
      this.writeOut(this.diagnosticJsonService.toJson(outcome.diagnostics));
      return;
    }
    const lines = [
      ...outcome.diagnostics.map((diagnostic) => this.renderDiagnostic(diagnostic)),
      ...outcome.writtenTargets.map((writtenTarget) => this.renderWrittenTarget(writtenTarget)),
      this.renderSummary(outcome),
    ];
    this.writeOut(`${lines.join('\n')}\n`);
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
   * One written target, and whether its checks passed.
   */
  private renderWrittenTarget(writtenTarget: IWrittenTarget): string {
    const checks = writtenTarget.checksPassed ? 'lint and tests passed' : 'its checks failed';
    return `Wrote ${writtenTarget.target} to ${writtenTarget.outputPath} (${writtenTarget.fileCount} files); ${checks}.`;
  }

  /**
   * The count of diagnostics and whether the run failed.
   */
  private renderSummary(outcome: IBuildOutcome): string {
    const result = outcome.isFailing ? 'failed' : 'succeeded';
    return `${outcome.diagnostics.length} diagnostic(s); the run ${result}.`;
  }
}
