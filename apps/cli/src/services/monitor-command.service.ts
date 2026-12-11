import type { IMonitorBuildSource } from '@stainlex/monitor';
import type { Command } from 'commander';

import { EnvService } from '@stainlex/core';

import type { ICliOptions } from '../interfaces/i-cli-options.js';
import type { ICommandRun } from '../interfaces/i-command-run.js';
import type { IMonitorCommandInputs } from '../interfaces/i-monitor-command-inputs.js';
import type { DiagnosticsReporterService } from './diagnostics-reporter.service.js';
import type { ExitCodeService } from './exit-code.service.js';
import { MonitorDaemonCommandService } from './monitor-daemon-command.service.js';
import { MonitorExplainCommandService } from './monitor-explain-command.service.js';
import { MonitorGenerateCommandService } from './monitor-generate-command.service.js';
import { MonitorImportCommandService } from './monitor-import-command.service.js';
import { MonitorInitCommandService } from './monitor-init-command.service.js';
import { MonitorReporterService } from './monitor-reporter.service.js';
import { MonitorRunReporterService } from './monitor-run-reporter.service.js';
import { MonitorRunCommandService } from './monitor-run-command.service.js';
import { MonitorSchemaCommandService } from './monitor-schema-command.service.js';

/**
 * Adds the `stainlex monitor` command group to the program (F48, design §3.4); each subcommand is its own service,
 * so no two of them share a file.
 *
 * @remarks
 * Every subcommand calls `IStainlexCore.monitor`. Until a method's task lands it rejects with
 * `MonitorCommandNotBuiltException`, a `DomainException` with exit code `2`, which `ExitCodeService` already maps.
 */
export class MonitorCommandService {
  private readonly envService = new EnvService();

  private readonly monitorReporterService: MonitorReporterService;

  private readonly monitorRunReporterService: MonitorRunReporterService;

  /**
   * @param diagnosticsReporterService - the only writer to stdout and stderr.
   * @param exitCodeService - maps outcomes to exit codes.
   */
  constructor(
    diagnosticsReporterService: DiagnosticsReporterService,
    private readonly exitCodeService: ExitCodeService,
  ) {
    this.monitorReporterService = new MonitorReporterService(diagnosticsReporterService);
    this.monitorRunReporterService = new MonitorRunReporterService(diagnosticsReporterService);
  }

  /**
   * Adds `monitor` and its seven subcommands to the program.
   *
   * @param program - the program with its global flags.
   * @param commandRun - the run the subcommands call the monitor for and record their exit code on.
   */
  register(program: Command, commandRun: ICommandRun): void {
    const monitor = program
      .command('monitor')
      .description('Run API checks against your SDK and its API.');
    const inputs: IMonitorCommandInputs = {
      toBuildSource: (globals) => this.toBuildSource(globals, commandRun.startDirectory),
      resolveEnvironment: () => this.resolveEnvironment(),
    };
    new MonitorRunCommandService(this.monitorRunReporterService, this.exitCodeService).register(
      monitor,
      commandRun,
      inputs,
    );
    new MonitorDaemonCommandService(this.monitorRunReporterService).register(
      monitor,
      commandRun,
      inputs,
    );
    new MonitorInitCommandService(this.monitorReporterService, this.exitCodeService).register(
      monitor,
      commandRun,
    );
    new MonitorImportCommandService(this.monitorReporterService, this.exitCodeService).register(
      monitor,
      commandRun,
      inputs,
    );
    new MonitorGenerateCommandService(this.monitorReporterService, this.exitCodeService).register(
      monitor,
      commandRun,
      inputs,
    );
    new MonitorExplainCommandService(this.monitorReporterService).register(monitor, commandRun);
    new MonitorSchemaCommandService(this.monitorReporterService).register(monitor, commandRun);
  }

  /**
   * Fills the build source from the global `--config` and `--spec` flags only (pre-flight C23).
   */
  private toBuildSource(globals: ICliOptions, startDirectory: string): IMonitorBuildSource {
    return {
      startDirectory,
      configOverride: globals.config ?? null,
      specOverrides: globals.spec,
      isVerbose: globals.verbose,
      allowRemoteRefs: globals.allowRemoteRefs,
    };
  }

  /**
   * Reads stainlex's own environment through core's `EnvService`, keeping the variables that are set.
   */
  private resolveEnvironment(): Readonly<Record<string, string>> {
    const variables = Object.entries(this.envService.resolveProcessEnvironment());
    return Object.fromEntries(
      variables.filter((variable): variable is [string, string] => variable[1] !== undefined),
    );
  }
}
