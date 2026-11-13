import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import type { IAdoptOutcome, IAdoptRequest } from '@stainlex/core';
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
   * layout variant or the refusal, then the findings of its preconditions, the steps to verify by
   * hand and the input-pinning ladder's trace (candidate from `--spec` and `--config`, rung 4 from
   * `--config-repo`, rung 5 from `--transformed-spec`). Exits `1` on any unsuppressed Error or
   * Fatal, so an unpinned run fails unless a reasoned `diagnostics.ignored` entry for
   * `Adoption/InputsUnpinned` confirms it, and `2` for a missing or invalid `--frozen-at`, only one
   * of `--spec` and `--config`, a repository that is dirty or lost commits, or a scratch clone
   * that exists or would lie inside the repository. It writes only its scratch clone,
   * `.stainlex/adopt/<repo-name>/` under where stainlex was run, which holds T1 and is kept only
   * when T1 was written; the repository itself is never written.
   *
   * @param program - the program with its global flags.
   * @param commandRun - the run the command calls the pipeline for and records its exit code on.
   * @remarks
   * Only steps 0 to 3 (layout, preconditions 1 to 4, the regeneration of T1) exist so far. Their JSON report lands
   * with the adoption report, so `--format json` is a usage error (exit `2`) rather than a silently
   * different output.
   */
  register(program: Command, commandRun: ICommandRun): void {
    program
      .command('adopt')
      .description(
        'Check a Stainless-generated SDK repository for adoption and regenerate its baseline in a scratch clone (F46).',
      )
      .argument('<repo>', 'the Stainless-generated repository: a clone or a git clone --mirror')
      .option('--frozen-at <time>', 'when Stainless was frozen, as an ISO 8601 time (required)')
      .option(
        '--config-repo <path>',
        "the config's repository, to date-pair the inputs of a repo whose .stats.yml has no hashes",
      )
      .option(
        '--transformed-spec <path>',
        "the exported transformed spec, compared with stainlex's (location UNCONFIRMED)",
      )
      .action(async (repo: string, options: IAdoptCommandOptions, command: Command) => {
        const globals = command.optsWithGlobals<ICliOptions>();
        const { format } = globals;
        if (format !== OutputFormat.pretty) {
          command.error(
            'error: adopt prints --format pretty only; its JSON report is not built yet.',
            {
              exitCode: ExitCode.usage,
              code: 'stainlex.adoptFormat',
            },
          );
        }
        const { startDirectory } = commandRun;
        const outcome = await commandRun.stainlexCore.adopt({
          repositoryPath: resolve(startDirectory, repo),
          startDirectory,
          frozenAt: this.parseFrozenAt(command, options.frozenAt),
          candidateSources: this.toCandidateSources(command, globals, startDirectory),
          configRepositoryPath: this.resolveInputPath(command, startDirectory, [
            '--config-repo',
            options.configRepo,
          ]),
          transformedSpecPath: this.resolveInputPath(command, startDirectory, [
            '--transformed-spec',
            options.transformedSpec,
          ]),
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
   * @returns the layout's variant and branch, the stlc cross-check line when there is one, the
   *   preconditions' manual steps, the input-pinning ladder's trace, one line per rung, and the
   *   regeneration's line when it was attempted.
   */
  private describeSteps(run: IAdoptOutcome['run']): readonly string[] {
    const { layout, preconditions } = run;
    return [
      layout === null
        ? null
        : `Layout: ${layout.variant} (integrated branch ${layout.integratedBranch}).`,
      layout?.stlcCrossCheckLine ?? null,
      ...(preconditions?.manualSteps ?? []),
      ...this.describeInputs(run),
    ].filter((line) => line !== null);
  }

  /**
   * Words the input-pinning ladder's trace and the regeneration.
   *
   * @param run - the run's step results.
   * @returns one line per rung, then the regeneration's line when it was attempted.
   */
  private describeInputs(run: IAdoptOutcome['run']): readonly string[] {
    const { inputPinning, regeneration } = run;
    return [
      ...(inputPinning?.rungs ?? []).map(
        ({ rung, outcome, detail }) => `Inputs, rung ${String(rung)}: ${outcome}. ${detail}.`,
      ),
      ...(regeneration === null ? [] : [`Regeneration: ${regeneration.detail}.`]),
    ];
  }

  /**
   * Resolves an input path flag against where stainlex was run, refusing one that names nothing,
   * so a mistyped path never reads as a flag left out (P1).
   *
   * @param command - the command, which reports the usage error.
   * @param startDirectory - where stainlex was run.
   * @param flagAndPath - the flag's name, for the message, and its text (`undefined` when not given).
   * @returns the absolute path, or `null` when the flag was not given.
   * @throws CommanderError, a usage error (exit `2`) naming the path, when nothing is there.
   */
  private resolveInputPath(
    command: Command,
    startDirectory: string,
    [flag, path]: readonly [string, string | undefined],
  ): string | null {
    if (path === undefined) {
      return null;
    }
    const absolutePath = resolve(startDirectory, path);
    if (!existsSync(absolutePath)) {
      command.error(`error: adopt ${flag} names ${path}, which does not exist.`, {
        exitCode: ExitCode.usage,
        code: 'stainlex.adoptInputPath',
      });
    }
    return absolutePath;
  }

  /**
   * Reads the ladder's candidate from the global `--spec` and `--config`.
   *
   * @param command - the command, which reports the usage error.
   * @param globals - the global flags.
   * @param startDirectory - where stainlex was run, which the flags' paths are relative to.
   * @returns the sources, or `null` when neither flag was given.
   * @throws CommanderError, a usage error (exit `2`), when only one of them was given: rung 1 takes
   *   both from the export, and a discovered half would pair an exported file with a local one.
   */
  private toCandidateSources(
    command: Command,
    globals: ICliOptions,
    startDirectory: string,
  ): IAdoptRequest['candidateSources'] {
    const hasSpec = globals.spec.length > 0;
    const hasConfig = globals.config !== undefined;
    if (!hasSpec && !hasConfig) {
      return null;
    }
    if (!hasSpec || !hasConfig) {
      command.error('error: adopt takes --spec and --config together, both from the export.', {
        exitCode: ExitCode.usage,
        code: 'stainlex.adoptCandidate',
      });
    }
    return {
      startDirectory,
      configOverride: globals.config ?? null,
      specOverrides: globals.spec,
      isVerbose: globals.verbose,
      allowRemoteRefs: globals.allowRemoteRefs,
    };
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
