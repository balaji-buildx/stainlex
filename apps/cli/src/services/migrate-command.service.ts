import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import type { IBuildRequest, IMigrateOutcome } from '@stainlex/core';
import type { Command } from 'commander';

import { cliResultSchemaVersion } from '../constants/cli-result-schema-version.constant.js';
import { OutputFormat } from '../enums/output-format.enum.js';
import type { ICliOptions } from '../interfaces/i-cli-options.js';
import type { ICommandRun } from '../interfaces/i-command-run.js';
import type { IMigrateCommandOptions } from '../interfaces/i-migrate-command-options.js';
import type { IMigrateJsonReport } from '../interfaces/i-migrate-json-report.js';
import type { DiagnosticsReporterService } from './diagnostics-reporter.service.js';
import type { ExitCodeService } from './exit-code.service.js';

/** The file names `--out` writes into its directory. */
const markdownReportFileName = 'migration-report.md';
const jsonReportFileName = 'migration-report.json';

/**
 * Adds `stainlex migrate` to the program (F46, F42), calling the pipeline, printing its report and
 * recording its exit code on the run.
 */
export class MigrateCommandService {
  /**
   * @param diagnosticsReporterService - the only writer to stdout and stderr.
   * @param exitCodeService - maps the outcome to an exit code.
   */
  constructor(
    private readonly diagnosticsReporterService: DiagnosticsReporterService,
    private readonly exitCodeService: ExitCodeService,
  ) {}

  /**
   * Adds `migrate [--out <dir>] [--write]`: reads the config and the spec, prints the migration report as
   * Markdown (or JSON under `--format json`), writes both files under `--out`, and exits `1` on any
   * unsuppressed Error or Fatal. It changes no other file, except the config under `--write`.
   *
   * @param program - the program with its global flags.
   * @param commandRun - the run the command calls the pipeline for and records its exit code on.
   * @param toBuildRequest - turns the global flags into the pipeline's request.
   */
  register(
    program: Command,
    commandRun: ICommandRun,
    toBuildRequest: (globals: ICliOptions) => IBuildRequest,
  ): void {
    program
      .command('migrate')
      .description(
        'Report how every key of an existing stainless.yml and every spec extension is handled.',
      )
      .option('--out <dir>', 'also write migration-report.md and migration-report.json to <dir>')
      .option(
        '--write',
        'also rewrite the config: rename targets.node to targets.typescript',
        false,
      )
      .action(async (options: IMigrateCommandOptions, command: Command) => {
        const globals = command.optsWithGlobals<ICliOptions>();
        const { startDirectory, configOverride, specOverrides, isVerbose, allowRemoteRefs } =
          toBuildRequest(globals);
        const outcome = await commandRun.stainlexCore.migrate({
          startDirectory,
          configOverride,
          specOverrides,
          isVerbose,
          allowRemoteRefs,
          isWrite: options.write,
        });
        const json = this.toJsonText(outcome);
        if (options.out !== undefined) {
          const directory = resolve(commandRun.startDirectory, options.out);
          this.writeReports(directory, outcome.markdown, json);
        }
        for (const rewrite of outcome.appliedRewrites) {
          const dropped =
            outcome.droppedNodeEdition === null
              ? ''
              : ` (dropped edition ${outcome.droppedNodeEdition})`;
          this.diagnosticsReporterService.writeErr(
            `migrate --write applied: ${rewrite}${dropped}\n`,
          );
        }
        commandRun.exitCode = this.exitCodeService.resolveMigrateExitCode(outcome);
        this.diagnosticsReporterService.writeOut(
          globals.format === OutputFormat.json ? json : outcome.markdown,
        );
      });
  }

  /** The JSON document: the report with the result schema's version in front, two-space indented. */
  private toJsonText(outcome: IMigrateOutcome): string {
    const document: IMigrateJsonReport = {
      schemaVersion: cliResultSchemaVersion,
      ...outcome.report,
    };
    return `${JSON.stringify(document, null, 2)}\n`;
  }

  /** Writes both reports into a directory, creating it, with the text exactly as printed (LF only). */
  private writeReports(directory: string, markdown: string, json: string): void {
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, markdownReportFileName), markdown);
    writeFileSync(join(directory, jsonReportFileName), json);
  }
}
