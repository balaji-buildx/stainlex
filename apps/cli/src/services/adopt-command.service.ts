import { resolve } from 'node:path';

import type { Command } from 'commander';

import { ExitCode } from '../enums/exit-code.enum.js';
import { OutputFormat } from '../enums/output-format.enum.js';
import type { ICliOptions } from '../interfaces/i-cli-options.js';
import type { ICommandRun } from '../interfaces/i-command-run.js';
import type { DiagnosticsReporterService } from './diagnostics-reporter.service.js';

/**
 * Adds `stainlex adopt` to the program (F46, F42), calling the pipeline, printing what it found and
 * recording its exit code on the run.
 */
export class AdoptCommandService {
  /**
   * @param diagnosticsReporterService - the only writer to stdout and stderr.
   */
  constructor(private readonly diagnosticsReporterService: DiagnosticsReporterService) {}

  /**
   * Adds `adopt <repo>`: reads the Stainless-generated repository, prints its layout variant or the
   * refusal, and exits `1` on any unsuppressed Error or Fatal. It writes nothing.
   *
   * @param program - the program with its global flags.
   * @param commandRun - the run the command calls the pipeline for and records its exit code on.
   * @remarks
   * Only step 0 (the layout) exists so far. Its JSON report lands with the adoption report, so
   * `--format json` is a usage error (exit `2`) rather than a silently different output.
   */
  register(program: Command, commandRun: ICommandRun): void {
    program
      .command('adopt')
      .description('Detect the layout of a Stainless-generated SDK repository (F46, step 0).')
      .argument('<repo>', 'the Stainless-generated repository: a clone or a git clone --mirror')
      .action(async (repo: string, _options: ICliOptions, command: Command) => {
        const { format } = command.optsWithGlobals<ICliOptions>();
        if (format !== OutputFormat.pretty) {
          command.error(
            'error: adopt prints --format pretty only; its JSON report is not built yet.',
            {
              exitCode: ExitCode.usage,
              code: 'stainlex.adoptFormat',
            },
          );
        }
        const outcome = await commandRun.stainlexCore.adopt({
          repositoryPath: resolve(commandRun.startDirectory, repo),
        });
        commandRun.exitCode = outcome.isFailing ? ExitCode.failed : ExitCode.success;
        this.diagnosticsReporterService.reportAdopt(outcome);
      });
  }
}
