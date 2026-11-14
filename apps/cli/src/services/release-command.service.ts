import type { IBuildRequest } from '@stainlex/core';
import type { Command } from 'commander';

import type { ICliOptions } from '../interfaces/i-cli-options.js';
import type { ICommandRun } from '../interfaces/i-command-run.js';
import type { ReleaseStatusReporterService } from './release-status-reporter.service.js';

/**
 * Adds `stainlex release` to the program (F38, F42), whose one subcommand is `status`.
 */
export class ReleaseCommandService {
  /**
   * @param releaseStatusReporterService - prints the status through the one reporter.
   */
  constructor(private readonly releaseStatusReporterService: ReleaseStatusReporterService) {}

  /**
   * Adds `release status`: prints the next version, the changelog preview and the maturity-ladder
   * position of the repository stainlex was run in, offline. It is informational, so it exits `0`
   * whatever the findings; a deliberate failure (a missing release file, a missing tag) exits with
   * its own code.
   *
   * @param program - the program with its global flags.
   * @param commandRun - the run the command calls the pipeline for.
   * @param toBuildRequest - turns the global flags into the pipeline's request.
   */
  register(
    program: Command,
    commandRun: ICommandRun,
    toBuildRequest: (globals: ICliOptions) => IBuildRequest,
  ): void {
    program
      .command('release')
      .description('Show the release state of this repository.')
      .command('status')
      .description(
        'Print the next version, the changelog preview and the maturity-ladder position.',
      )
      .action(async (_options, command: Command) => {
        const globals = command.optsWithGlobals<ICliOptions>();
        const outcome = await commandRun.stainlexCore.releaseStatus(toBuildRequest(globals));
        this.releaseStatusReporterService.reportReleaseStatus(outcome, globals.format);
      });
  }
}
