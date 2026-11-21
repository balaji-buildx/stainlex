import type { ITargetOutputPath } from '@stainlex/config';
import type { IBuildOutcome, IBuildRequest } from '@stainlex/core';
import { type Command, InvalidArgumentError, Option } from 'commander';

import { laterPhaseCommands } from '../constants/later-phase-commands.constant.js';
import { ExitCode } from '../enums/exit-code.enum.js';
import { OutputFormat } from '../enums/output-format.enum.js';
import { CommandNotYetAvailableException } from '../exceptions/command-not-yet-available.exception.js';
import type { IBuildCommandOptions } from '../interfaces/i-build-command-options.js';
import type { ICliOptions } from '../interfaces/i-cli-options.js';
import type { ICommandRun } from '../interfaces/i-command-run.js';
import type { IConformanceCommandOptions } from '../interfaces/i-conformance-command-options.js';
import type { IInitCommandOptions } from '../interfaces/i-init-command-options.js';
import type { ILintCommandOptions } from '../interfaces/i-lint-command-options.js';
import type { IPreviewCommandOptions } from '../interfaces/i-preview-command-options.js';
import type { ISchemaCommandOptions } from '../interfaces/i-schema-command-options.js';
import type { IWorkspaceInitCommandOptions } from '../interfaces/i-workspace-init-command-options.js';
import { resultSchema } from '../schemas/result.schema.js';
import { AdoptCommandService } from './adopt-command.service.js';
import { DiffCommandService } from './diff-command.service.js';
import { BuildCommandRegistrationService } from './build-command-registration.service.js';
import { MigrateCommandService } from './migrate-command.service.js';
import { PreviewCommandService } from './preview-command.service.js';
import { ReleaseCommandService } from './release-command.service.js';
import type { DiagnosticsReporterService } from './diagnostics-reporter.service.js';
import type { ExitCodeService } from './exit-code.service.js';

/**
 * Adds F42's commands to the `stainlex` program, each calling the pipeline and recording its exit
 * code on the run.
 *
 * @remarks
 * - `build` and `lint` run the pipeline and print the outcome (`build --skip-tests` skips each
 *   SDK's test step only; `build --integrate [--push]` commits onto the clone's `generated` branch instead); `lint --fix` applies F4's config patches first;
 *   `lint --watch` prints one outcome per run until interrupted; `spec --transformed` prints the spec after `openapi.transforms`;
 *   `schema` prints the config schema and `schema --result` the `--format json` result schema;
 *   `workspace init` writes the workspace file and `workspace status` prints the discovered
 *   workspace; `init [--org <name>]` writes a first config from the spec, never over a file, and
 *   lints it; `conformance --target <t> [--scenario <pattern>]...` runs the conformance
 *   scenarios (MB-14); `adopt <repo>` detects a Stainless repo's layout (F46 step 0); `release status` prints the next
 *   version, the changelog preview and the maturity-ladder position (F38); `preview [--base <rev>] [--watch]` prints the diagnostics delta, the SDK diff and the breaking changes of the working tree against a base (F40). Every other F42 command answers "lands in phase N".
 * - The working commands come first, so help lists them before the later-phase ones.
 * - Every command reads the global flags through `optsWithGlobals`, so they may come before or
 *   after it.
 */
export class CommandRegistrationService {
  private readonly buildCommandRegistrationService = new BuildCommandRegistrationService();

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
    program.hook('preAction', (_program, actionCommand) => {
      const isWatchingLint =
        actionCommand.name() === 'lint' && actionCommand.opts<ILintCommandOptions>().watch;
      const isWatchingPreview =
        actionCommand.name() === 'preview' && actionCommand.opts<IPreviewCommandOptions>().watch;
      if (
        actionCommand.optsWithGlobals<ICliOptions>().format === OutputFormat.jsonl &&
        !isWatchingLint &&
        !isWatchingPreview
      ) {
        actionCommand.error('error: --format jsonl is for lint --watch and preview --watch only.', {
          exitCode: ExitCode.usage,
          code: 'stainlex.jsonlFormat',
        });
      }
    });
    this.buildCommandRegistrationService.register(program, commandRun, (command, runCommand) =>
      this.runPipeline(commandRun, command, runCommand),
    );
    program
      .command('lint')
      .description('Load the config and spec and print diagnostics only.')
      .option('--watch', 'lint again after every change to the files the last run read', false)
      .option(
        '--fix',
        'apply the machine-applicable patches to the config file (never a spec file), then lint again',
        false,
      )
      .action((options: ILintCommandOptions, command: Command) =>
        this.runLint(commandRun, command, options),
      );
    program
      .command('schema')
      .description('Print the bundled config JSON schema.')
      .option('--result', 'print the --format json result schema instead', false)
      .action((options: ISchemaCommandOptions) => {
        this.diagnosticsReporterService.reportSchema(
          options.result ? resultSchema : stainlexCore.configSchema,
        );
      });
    program
      .command('spec')
      .description('Print the spec after openapi.transforms.')
      .requiredOption('--transformed', 'print the spec after openapi.transforms')
      .action((_options, command: Command) => this.runSpecTransform(commandRun, command));
    this.addInitCommand(program, commandRun);
    this.addServiceCommands(program, commandRun);
    this.addConformanceCommand(program, commandRun);
    this.addWorkspaceCommands(program, commandRun);
    this.addLaterPhaseCommands(program);
  }

  /**
   * Adds `diff` (F41, F42), `preview` (F40, F42), `migrate` and `adopt` (F46, F42) and
   * `release status` (F38, F42), which `DiffCommandService`, `PreviewCommandService`,
   * `MigrateCommandService`, `AdoptCommandService` and `ReleaseCommandService` register.
   */
  private addServiceCommands(program: Command, commandRun: ICommandRun): void {
    const toBuildRequest = (globals: ICliOptions): IBuildRequest =>
      this.toBuildRequest(globals, commandRun.startDirectory);
    [
      new DiffCommandService(this.diagnosticsReporterService, this.exitCodeService),
      new MigrateCommandService(this.diagnosticsReporterService, this.exitCodeService),
      new PreviewCommandService(this.diagnosticsReporterService, this.exitCodeService),
    ].forEach((commandService) => {
      commandService.register(program, commandRun, toBuildRequest);
    });
    new AdoptCommandService(this.diagnosticsReporterService).register(program, commandRun);
    new ReleaseCommandService(this.diagnosticsReporterService, this.exitCodeService).register(
      program,
      commandRun,
      toBuildRequest,
    );
  }

  /**
   * Adds `init [--org <name>]` (F9): writes `stainlex.yml` and the workspace file, or
   * `stainlex.init.yml` beside an existing config, then prints the diagnostic pass over it.
   */
  private addInitCommand(program: Command, commandRun: ICommandRun): void {
    program
      .command('init')
      .description('Write a first config guessed from the spec, never over a file, and lint it.')
      .option(
        '--org <name>',
        "the name organization.name and the read_env prefix take (default: the spec's title)",
      )
      .action(async (options: IInitCommandOptions, command: Command) => {
        const globals = command.optsWithGlobals<ICliOptions>();
        if (globals.config !== undefined) {
          command.error(
            'error: init writes a config and does not read one, so it takes no --config; name the spec with --spec.',
            { exitCode: ExitCode.usage, code: 'stainlex.initConfigFlag' },
          );
        }
        const outcome = await commandRun.stainlexCore.init({
          ...this.toBuildRequest(globals, commandRun.startDirectory),
          org: options.org ?? null,
        });
        commandRun.exitCode = this.exitCodeService.resolveOutcomeExitCode(outcome);
        this.diagnosticsReporterService.reportInit(outcome, globals.format, commandRun.exitCode);
      });
  }

  /**
   * Adds `conformance --target <t> [--scenario <pattern>]...` (F42, MB-14): runs the scenarios that
   * match, or every scenario with the row audit when no `--scenario` is given, prints the report and
   * records its exit code.
   */
  private addConformanceCommand(program: Command, commandRun: ICommandRun): void {
    program
      .command('conformance')
      .description('Run the conformance scenarios against a target.')
      .requiredOption('--target <target>', 'the target whose conformance driver runs')
      .addOption(
        new Option(
          '--scenario <pattern>',
          'run only the scenarios matching <row>/<id> or <id>; * matches any run of characters except /; repeatable',
        )
          .argParser((pattern: string, patterns: string[]) => [...patterns, pattern])
          .default([], 'every scenario, with the row audit'),
      )
      .option(
        '--runtime <executable>',
        "path to the JS runtime executable file that runs the drivers, not a command name (default: stainlex's own Node)",
      )
      .option(
        '--isolated',
        'build the fixtures in a fresh directory removed after the run, so runs in one checkout never share them',
        false,
      )
      .action(async (options: IConformanceCommandOptions, command: Command) => {
        const { format } = command.optsWithGlobals<ICliOptions>();
        const report = await commandRun.stainlexCore.runConformance({
          target: options.target,
          scenarioPatterns: options.scenario.length === 0 ? null : options.scenario,
          runtime: options.runtime ?? null,
          isIsolated: options.isolated,
        });
        commandRun.exitCode = this.exitCodeService.resolveConformanceExitCode(report);
        this.diagnosticsReporterService.reportConformance(report, format, commandRun.exitCode);
      });
  }

  /**
   * Adds `workspace init` and `workspace status`. `--spec` and `--config` are the global flags.
   */
  private addWorkspaceCommands(program: Command, commandRun: ICommandRun): void {
    const workspace = program
      .command('workspace')
      .description('Create or show the workspace file.');
    workspace
      .command('init')
      .description('Write .stainless/workspace.json in the current directory; never overwrites.')
      .addOption(
        new Option('--output-path <target=dir>', "a target's output directory; repeatable")
          .argParser((value: string, previous: ITargetOutputPath[]) =>
            this.parseOutputPath(value, previous),
          )
          .default([]),
      )
      .action((options: IWorkspaceInitCommandOptions, command: Command) => {
        const globals = command.optsWithGlobals<ICliOptions>();
        const written = commandRun.stainlexCore.initWorkspace({
          directory: commandRun.startDirectory,
          specPaths: globals.spec,
          configPath: globals.config ?? null,
          targetOutputPaths: options.outputPath,
        });
        this.diagnosticsReporterService.reportWorkspace(
          { workspace: written, rootDirectory: commandRun.startDirectory, diagnostics: [] },
          globals.format,
          true,
        );
      });
    workspace
      .command('status')
      .description('Print the workspace a run here would use.')
      .action((_options, command: Command) => {
        const globals = command.optsWithGlobals<ICliOptions>();
        const discovered = commandRun.stainlexCore.describeWorkspace(
          this.toBuildRequest(globals, commandRun.startDirectory),
        );
        this.diagnosticsReporterService.reportWorkspace(discovered, globals.format, false);
      });
  }

  /**
   * Parses one `--output-path <target>=<dir>`.
   *
   * @param value - the flag's value.
   * @param previous - the entries parsed so far.
   * @returns them with this one appended.
   * @throws InvalidArgumentError, a usage error (exit `2`), when the value has no target or no
   *   directory, or names a target already given.
   */
  private parseOutputPath(value: string, previous: ITargetOutputPath[]): ITargetOutputPath[] {
    const separatorIndex = value.indexOf('=');
    const target = value.slice(0, separatorIndex);
    const outputPath = value.slice(separatorIndex + 1);
    if (separatorIndex <= 0 || outputPath === '') {
      throw new InvalidArgumentError('Expected <target>=<dir>, for example typescript=sdks/ts.');
    }
    if (previous.some((entry) => entry.target === target)) {
      throw new InvalidArgumentError(`The target ${target} is given more than once.`);
    }
    return [...previous, { target, outputPath }];
  }

  /**
   * Runs `lint`, `lint --fix`, `lint --watch` or `lint --watch --fix`. `--fix` applies F4's config
   * patches (never to a spec file) and reports the re-lint; with `--watch` every run does, and
   * `--format jsonl` prints each run's re-lint as usual.
   */
  private runLint(
    commandRun: ICommandRun,
    command: Command,
    options: ILintCommandOptions,
  ): Promise<void> {
    const { stainlexCore } = commandRun;
    if (options.watch) {
      return this.runLintWatch(commandRun, command, options.fix);
    }
    return this.runPipeline(commandRun, command, (request) =>
      options.fix ? stainlexCore.fixLint(request) : stainlexCore.lint(request),
    );
  }

  /**
   * Runs `lint --watch`: prints each run's outcome and each fault until the first SIGINT or
   * SIGTERM, whose exit code (`130`, `143`) the run then ends with.
   *
   * @param isFixing - `--fix`: every run fixes the config and reports the re-lint.
   * @throws CommanderError, a usage error (exit `2`), under `--format json`: one JSON document
   *   cannot hold several runs, so the stream format is `jsonl`.
   */
  private async runLintWatch(
    commandRun: ICommandRun,
    command: Command,
    isFixing: boolean,
  ): Promise<void> {
    const options = command.optsWithGlobals<ICliOptions>();
    if (options.format === OutputFormat.json) {
      command.error(
        'error: lint --watch cannot print --format json, one document for several runs; use --format jsonl.',
        { exitCode: ExitCode.usage, code: 'stainlex.watchFormat' },
      );
    }
    const { stainlexCore } = commandRun;
    const watch = isFixing
      ? stainlexCore.watchFixLint.bind(stainlexCore)
      : stainlexCore.watchLint.bind(stainlexCore);
    await watch(
      this.toBuildRequest(options, commandRun.startDirectory),
      (outcome) => {
        const exitCode = this.exitCodeService.resolveOutcomeExitCode(outcome);
        this.diagnosticsReporterService.reportOutcome(outcome, options.format, exitCode);
      },
      (error) => this.diagnosticsReporterService.reportError(error, options.debug),
      commandRun.interruptSignal,
    );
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
    this.diagnosticsReporterService.reportOutcome(
      outcome,
      options.format,
      commandRun.exitCode,
      command.opts<Partial<IBuildCommandOptions>>().integrate === true,
    );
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
      isTestStepSkipped: false,
      isIntegrating: false,
      isPushing: false,
      isResuming: false,
    };
  }
}
