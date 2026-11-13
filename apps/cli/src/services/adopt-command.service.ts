import { resolve } from 'node:path';

import type { IAdoptOutcome } from '@stainlex/core';
import type { Command } from 'commander';

import { ExitCode } from '../enums/exit-code.enum.js';
import { OutputFormat } from '../enums/output-format.enum.js';
import type { IAdoptCommandOptions } from '../interfaces/i-adopt-command-options.js';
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
   * Adds `adopt <repo> --frozen-at <time>`: reads the Stainless-generated repository, prints its
   * layout variant or the refusal, then the findings of its preconditions and the steps to verify by
   * hand. Exits `1` on any unsuppressed Error or Fatal, and `2` for a missing or invalid
   * `--frozen-at` or a repository that is dirty or lost commits. It writes nothing.
   *
   * @param program - the program with its global flags.
   * @param commandRun - the run the command calls the pipeline for and records its exit code on.
   * @remarks
   * Only steps 0 and 1 (layout, preconditions 1, 2 and 4) exist so far. Their JSON report lands
   * with the adoption report, so `--format json` is a usage error (exit `2`) rather than a silently
   * different output.
   */
  register(program: Command, commandRun: ICommandRun): void {
    program
      .command('adopt')
      .description(
        'Check a Stainless-generated SDK repository for adoption: its layout and preconditions (F46).',
      )
      .argument('<repo>', 'the Stainless-generated repository: a clone or a git clone --mirror')
      .option('--frozen-at <time>', 'when Stainless was frozen, as an ISO 8601 time (required)')
      .action(async (repo: string, options: IAdoptCommandOptions, command: Command) => {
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
          frozenAt: this.parseFrozenAt(command, options.frozenAt),
        });
        commandRun.exitCode = outcome.isFailing ? ExitCode.failed : ExitCode.success;
        this.diagnosticsReporterService.reportAdopt(outcome, this.describeSteps(outcome.run));
        if (outcome.run.preconditions?.refusal) {
          throw outcome.run.preconditions.refusal;
        }
      });
  }

  /**
   * Words what each step found.
   *
   * @param run - the run's step results.
   * @returns the layout's variant and branch, the stlc cross-check line when there is one, and the
   *   preconditions' manual steps.
   */
  private describeSteps(run: IAdoptOutcome['run']): readonly string[] {
    const { layout, preconditions } = run;
    return [
      layout === null
        ? null
        : `Layout: ${layout.variant} (integrated branch ${layout.integratedBranch}).`,
      layout?.stlcCrossCheckLine ?? null,
      ...(preconditions?.manualSteps ?? []),
    ].filter((line) => line !== null);
  }

  /**
   * Reads `--frozen-at`.
   *
   * @param command - the command, which reports the usage error.
   * @param frozenAt - the flag's text, or `undefined` when it was not given.
   * @returns the time.
   * @throws CommanderError, a usage error (exit `2`), when the flag is missing or not a time.
   */
  private parseFrozenAt(command: Command, frozenAt: string | undefined): Date {
    const time = new Date(frozenAt ?? Number.NaN);
    if (Number.isNaN(time.getTime())) {
      command.error(
        'error: adopt needs --frozen-at <time>, an ISO 8601 time such as 2026-11-13T09:00:00Z.',
        {
          exitCode: ExitCode.usage,
          code: 'stainlex.adoptFrozenAt',
        },
      );
    }
    return time;
  }
}
