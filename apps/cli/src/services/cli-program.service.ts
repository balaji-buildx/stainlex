import type { IBuildOutcome, IBuildRequest, IStainlexCore } from '@stainlex/core';
import { FailOnThreshold } from '@stainlex/diagnostics';
import { Command, Option } from 'commander';

import { laterPhaseCommands } from '../constants/later-phase-commands.constant.js';
import { ExitCode } from '../enums/exit-code.enum.js';
import { OutputFormat } from '../enums/output-format.enum.js';
import { CommandNotYetAvailableException } from '../exceptions/command-not-yet-available.exception.js';
import type { ICliOptions } from '../interfaces/i-cli-options.js';
import type { IHostProcess } from '../interfaces/i-host-process.js';
import type { DiagnosticsReporterService } from './diagnostics-reporter.service.js';
import type { ExitCodeService } from './exit-code.service.js';

/**
 * The `stainlex` command line (F42): parses it, runs the pipeline, and returns the exit code.
 *
 * @remarks
 * - A thin front end. `build` and `lint` call `@stainlex/core`, which does all the work
 *   (architecture v2, goal 1), and every other F42 command answers "lands in phase N".
 * - The global flags (`--spec`, `--config`, `--format`, `--fail-on`, `--debug`, `--version`) may
 *   come before or after the command. `--format` and `--fail-on` are checked against their choices
 *   by commander, so an invalid threshold is a usage error (exit `2`) and never reaches the fail-on
 *   policy (ruling G5).
 * - Commander never exits the process or writes to a stream itself: `exitOverride` turns its exits
 *   into errors this service maps to exit codes, and its output goes through the reporter.
 * - The pipeline is created inside the run, so even a failure while wiring it is reported and exits
 *   `3`, rather than escaping as Node's own uncaught error.
 * - No process stainlex started may outlive it. A check command runs in its own process group,
 *   which a terminal's Ctrl+C does not reach, and a mock server is not signalled at all when the
 *   signal comes from `kill` or a supervisor. So:
 *   - on the first SIGINT or SIGTERM the pipeline is stopped gracefully: every child is killed with
 *     its tree, the run finishes with those steps failed, and the exit code is `130` or `143`;
 *   - on a repeat signal, which may arrive during that grace period, every process the pipeline
 *     started is killed at once and synchronously, and stainlex exits `130` or `143` straight away;
 *   - on every exit path the pipeline is stopped again as a safety net, and the handlers stay in
 *     place until that stop has finished, so a signal during it is still handled.
 */
export class CliProgramService {
  /**
   * @param createStainlexCore - creates the pipeline; called once per run.
   * @param diagnosticsReporterService - the only writer to stdout and stderr.
   * @param exitCodeService - maps outcomes and errors to exit codes.
   * @param hostProcess - where SIGINT and SIGTERM arrive and how to exit: the Node process in
   *   production.
   */
  constructor(
    private readonly createStainlexCore: () => IStainlexCore,
    private readonly diagnosticsReporterService: DiagnosticsReporterService,
    private readonly exitCodeService: ExitCodeService,
    private readonly hostProcess: IHostProcess,
  ) {}

  /**
   * Runs one command line.
   *
   * @param argv - the process arguments, starting with the Node executable and the script.
   * @param startDirectory - where stainlex was run.
   * @returns the exit code.
   */
  async run(argv: readonly string[], startDirectory: string): Promise<ExitCode> {
    let stainlexCore: IStainlexCore;
    try {
      stainlexCore = this.createStainlexCore();
    } catch (error) {
      // No program exists yet to parse `--debug`, so the raw arguments are read for it.
      this.diagnosticsReporterService.reportError(error, argv.includes('--debug'));
      return this.exitCodeService.resolveErrorExitCode(error);
    }
    return this.runStoppingOnSignals(stainlexCore, () =>
      this.runProgram(stainlexCore, argv, startDirectory),
    );
  }

  /**
   * Runs the command, stopping the pipeline on SIGINT or SIGTERM, killing it outright on a repeat
   * signal, and always stopping it on the way out.
   *
   * @returns the command's exit code, or `130` or `143` when a signal interrupted it.
   */
  private async runStoppingOnSignals(
    stainlexCore: IStainlexCore,
    runCommand: () => Promise<ExitCode>,
  ): Promise<ExitCode> {
    const interruptions: ExitCode[] = [];
    const handleSignal = (exitCode: ExitCode): void => {
      interruptions.push(exitCode);
      if (interruptions.length === 1) {
        void stainlexCore.stop();
        return;
      }
      stainlexCore.kill();
      this.hostProcess.exit(exitCode);
    };
    const onInterrupt = (): void => handleSignal(ExitCode.interrupted);
    const onTerminate = (): void => handleSignal(ExitCode.terminated);
    this.hostProcess.on('SIGINT', onInterrupt);
    this.hostProcess.on('SIGTERM', onTerminate);
    try {
      const exitCode = await runCommand();
      return interruptions[0] ?? exitCode;
    } finally {
      await stainlexCore.stop();
      this.hostProcess.off('SIGINT', onInterrupt);
      this.hostProcess.off('SIGTERM', onTerminate);
    }
  }

  /**
   * Parses the command line and runs the command it names.
   */
  private async runProgram(
    stainlexCore: IStainlexCore,
    argv: readonly string[],
    startDirectory: string,
  ): Promise<ExitCode> {
    let exitCode = ExitCode.success;
    const program = this.createProgram(stainlexCore.version);
    const runPipeline = async (
      runCommand: (request: IBuildRequest) => Promise<IBuildOutcome>,
      options: ICliOptions,
    ): Promise<void> => {
      const outcome = await runCommand(this.toBuildRequest(options, startDirectory));
      this.diagnosticsReporterService.reportOutcome(outcome, options.format);
      exitCode = this.exitCodeService.resolveOutcomeExitCode(outcome);
    };
    program
      .command('build')
      .description('Build every enabled target and run its checks.')
      .action((_options, command: Command) =>
        runPipeline((request) => stainlexCore.build(request), command.optsWithGlobals()),
      );
    program
      .command('lint')
      .description('Load the config and spec and print diagnostics only.')
      .action((_options, command: Command) =>
        runPipeline((request) => stainlexCore.lint(request), command.optsWithGlobals()),
      );
    this.addLaterPhaseCommands(program);
    try {
      await program.parseAsync([...argv]);
    } catch (error) {
      this.diagnosticsReporterService.reportError(error, program.opts<ICliOptions>().debug);
      exitCode = this.exitCodeService.resolveErrorExitCode(error);
    }
    return exitCode;
  }

  /**
   * The program with its global flags.
   *
   * @param version - what `--version` prints.
   */
  private createProgram(version: string): Command {
    return new Command('stainlex')
      .description('Generate SDKs from an OpenAPI spec and an unchanged stainless.yml.')
      .version(version)
      .addOption(
        new Option('--spec <path>', 'an OpenAPI spec; repeatable')
          .argParser((path: string, paths: string[]) => [...paths, path])
          .default([]),
      )
      .option('--config <path>', 'the stainless.yml to read')
      .addOption(
        new Option('--format <format>', 'how results are printed')
          .choices(Object.values(OutputFormat))
          .default(OutputFormat.pretty),
      )
      .addOption(
        new Option('--fail-on <severity>', 'the lowest severity that fails the run')
          .choices(Object.values(FailOnThreshold))
          .default(FailOnThreshold.error),
      )
      .option('--debug', 'print the stack trace of an internal error', false)
      .exitOverride()
      .configureOutput({
        writeOut: (text) => this.diagnosticsReporterService.writeOut(text),
        writeErr: (text) => this.diagnosticsReporterService.writeErr(text),
      });
  }

  /**
   * Adds every F42 command whose feature has not landed; each one fails with "lands in phase N".
   * They come after `build` and `lint`, so help lists the working commands first.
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
      // The flags arrive with the CLI task of the M1a model plan; until then neither is on.
      isVerbose: false,
      allowRemoteRefs: false,
      failOn: options.failOn,
    };
  }
}
