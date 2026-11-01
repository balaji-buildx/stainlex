import type { IBuildOutcome, IBuildRequest } from '@stainlex/core';
import type { Command } from 'commander';

import { laterPhaseCommands } from '../constants/later-phase-commands.constant.js';
import { ExitCode } from '../enums/exit-code.enum.js';
import { CommandNotYetAvailableException } from '../exceptions/command-not-yet-available.exception.js';
import type { ICliOptions } from '../interfaces/i-cli-options.js';
import type { ICommandRun } from '../interfaces/i-command-run.js';
import type { ISchemaCommandOptions } from '../interfaces/i-schema-command-options.js';
import { cliResultSchema } from '../schemas/cli-result.schema.js';
import type { DiagnosticsReporterService } from './diagnostics-reporter.service.js';
import type { ExitCodeService } from './exit-code.service.js';

/**
 * Adds F42's commands to the `stainlex` program, each calling the pipeline and recording its exit
 * code on the run.
 *
 * @remarks
 * - `build` and `lint` run the pipeline and print the outcome; `spec --transformed` prints the spec
 *   after `openapi.transforms`; `schema` prints the config schema and `schema --result` the
 *   `--format json` result schema. Every other F42 command answers "lands in phase N".
 * - The working commands come first, so help lists them before the later-phase ones.
 * - Every command reads the global flags through `optsWithGlobals`, so they may come before or
 *   after it.
 */
export class CommandRegistrationService {
  /**
   * @param diagnosticsReporterService - the only writer to stdout and stderr.
   * @param exitCodeService - maps outcomes to exit codes.
   */
  constructor(
    private readonly diagnosticsReporterService: DiagnosticsReporterService,
    private readonly exitCodeService: ExitCodeService,
  ) {}

  /**
   * Adds every F42 command to the program.
   *
   * @param program - the program with its global flags.
   * @param commandRun - the run the commands call the pipeline for and record their exit code on.
   */
  register(program: Command, commandRun: ICommandRun): void {
    const { stainlexCore } = commandRun;
    program
      .command('build')
      .description('Build every enabled target and run its checks.')
      .action((_options, command: Command) =>
        this.runPipeline(commandRun, command, (request) => stainlexCore.build(request)),
      );
    program
      .command('lint')
      .description('Load the config and spec and print diagnostics only.')
      .action((_options, command: Command) =>
        this.runPipeline(commandRun, command, (request) => stainlexCore.lint(request)),
      );
    program
      .command('schema')
      .description('Print the bundled config JSON schema.')
      .option('--result', 'print the --format json result schema instead', false)
      .action((options: ISchemaCommandOptions) => {
        this.diagnosticsReporterService.reportSchema(
          options.result ? cliResultSchema : stainlexCore.configSchema,
        );
      });
    program
      .command('spec')
      .description('Print the spec after openapi.transforms.')
      .requiredOption('--transformed', 'print the spec after openapi.transforms')
      .action((_options, command: Command) => this.runSpecTransform(commandRun, command));
    this.addLaterPhaseCommands(program);
  }

  /**
   * Runs `build` or `lint`, prints the outcome and records its exit code.
   */
  private async runPipeline(
    commandRun: ICommandRun,
    command: Command,
    runCommand: (request: IBuildRequest) => Promise<IBuildOutcome>,
  ): Promise<void> {
    const options = command.optsWithGlobals<ICliOptions>();
    const outcome = await runCommand(this.toBuildRequest(options, commandRun.startDirectory));
    commandRun.exitCode = this.exitCodeService.resolveOutcomeExitCode(outcome);
    this.diagnosticsReporterService.reportOutcome(outcome, options.format, commandRun.exitCode);
  }

  /**
   * Runs `spec --transformed`, prints the document and the diagnostics, and exits `1` when the run
   * failed at `--fail-on` or produced no document.
   */
  private async runSpecTransform(commandRun: ICommandRun, command: Command): Promise<void> {
    const options = command.optsWithGlobals<ICliOptions>();
    const outcome = await commandRun.stainlexCore.transformSpec(
      this.toBuildRequest(options, commandRun.startDirectory),
    );
    this.diagnosticsReporterService.reportSpecOutcome(outcome, options.format);
    commandRun.exitCode = outcome.isFailing ? ExitCode.failed : ExitCode.success;
  }

  /**
   * Adds every F42 command whose feature has not landed; each one fails with "lands in phase N".
   */
  private addLaterPhaseCommands(program: Command): void {
    for (const laterPhaseCommand of laterPhaseCommands) {
      program
        .command(laterPhaseCommand.name)
        .description(`lands in phase ${laterPhaseCommand.phase} (${laterPhaseCommand.feature})`)
        .allowUnknownOption()
        .allowExcessArguments()
        .action(() => {
          throw new CommandNotYetAvailableException(laterPhaseCommand);
        });
    }
  }

  /**
   * Turns the parsed flags into the pipeline's request.
   */
  private toBuildRequest(options: ICliOptions, startDirectory: string): IBuildRequest {
    return {
      startDirectory,
      configOverride: options.config ?? null,
      specOverrides: options.spec,
      isVerbose: options.verbose,
      allowRemoteRefs: options.allowRemoteRefs,
      failOn: options.failOn,
    };
  }
}
