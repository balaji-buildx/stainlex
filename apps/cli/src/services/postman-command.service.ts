import type { IPostmanConverterSetupOutcome } from '@stainlex/postman';
import type { Command } from 'commander';

import { OutputFormat } from '../enums/output-format.enum.js';
import type { ICliOptions } from '../interfaces/i-cli-options.js';
import type { ICommandRun } from '../interfaces/i-command-run.js';
import type { DiagnosticsReporterService } from './diagnostics-reporter.service.js';
import { PostmanPushCommandService } from './postman-push-command.service.js';

/**
 * Adds the `stainlex postman` command group to the program (F49, design §2.4): `setup` so far.
 *
 * @remarks
 * Every subcommand calls `IStainlexCore.postman`. A refusal is a `DomainException` (`Postman/ConverterSetupFailed`,
 * exit `1`) that reaches `ExitCodeService`, which prints it and maps its exit code; a fault in stainlex itself exits
 * `3`.
 */
export class PostmanCommandService {
  /**
   * @param diagnosticsReporterService - the only writer to stdout and stderr.
   */
  constructor(private readonly diagnosticsReporterService: DiagnosticsReporterService) {}

  /**
   * Adds `postman` and its subcommands to the program.
   *
   * @param program - the program with its global flags.
   * @param commandRun - the run the subcommands call the Postman module for.
   */
  register(program: Command, commandRun: ICommandRun): void {
    const postman = program
      .command('postman')
      .description('Generate a Postman collection from your SDK and push it to Postman.');
    postman
      .command('setup')
      .description(
        'Install the pinned Postman converter into the stainlex cache, so postman generate works offline.',
      )
      .action(async (_options, command: Command) => {
        const { format } = command.optsWithGlobals<ICliOptions>();
        const outcome = await commandRun.stainlexCore.postman.setUpConverter({
          onFetch: (url) => this.reportSetupFetch(url, format),
        });
        this.reportSetup(outcome, format);
      });
    new PostmanPushCommandService(this.diagnosticsReporterService).register(postman, commandRun);
  }

  /**
   * Prints the registry `postman setup` is about to fetch from, before `npm ci` starts (P8). The setup service has
   * already stripped its credentials.
   *
   * @param url - the registry.
   * @param format - `--format`: stdout under `pretty`; stderr under `json`, so stdout stays one JSON document.
   */
  private reportSetupFetch(url: string, format: OutputFormat): void {
    const line = `fetching from ${url}\n`;
    if (format === OutputFormat.json) {
      this.diagnosticsReporterService.writeErr(line);
      return;
    }
    this.diagnosticsReporterService.writeOut(line);
  }

  /**
   * Prints where the converter is, or that it already was set up.
   *
   * @param outcome - the setup's outcome.
   * @param format - `--format`: one line under `pretty`, the outcome as one JSON document under `json`.
   */
  private reportSetup(outcome: IPostmanConverterSetupOutcome, format: OutputFormat): void {
    if (format === OutputFormat.json) {
      this.diagnosticsReporterService.writeOut(`${JSON.stringify(outcome, null, 2)}\n`);
      return;
    }
    const line = outcome.isAlreadySetUp
      ? `already set up at ${outcome.converterDirectory}`
      : `Postman converter: ${outcome.converterDirectory}`;
    this.diagnosticsReporterService.writeOut(`${line}\n`);
  }
}
