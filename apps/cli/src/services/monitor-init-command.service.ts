import { MonitorCiProvider } from '@stainlex/monitor';
import { type Command, Option } from 'commander';

import { monitorDefaultCheckDirectory } from '../constants/monitor-command-defaults.constant.js';
import type { ICliOptions } from '../interfaces/i-cli-options.js';
import type { ICommandRun } from '../interfaces/i-command-run.js';
import type { IMonitorInitCommandOptions } from '../interfaces/i-monitor-init-command-options.js';
import type { ExitCodeService } from './exit-code.service.js';
import type { MonitorReporterService } from './monitor-reporter.service.js';

/**
 * Adds `stainlex monitor init` to the `monitor` group (F48, design §3.4, appendix §G).
 */
export class MonitorInitCommandService {
  /**
   * @param monitorReporterService - prints what was written.
   * @param exitCodeService - maps the outcome to an exit code.
   */
  constructor(
    private readonly monitorReporterService: MonitorReporterService,
    private readonly exitCodeService: ExitCodeService,
  ) {}

  /**
   * Adds `init --ci github|gitlab [--dir <dir>] [--output <file>]`: writes the scheduled CI workflow, never over a
   * file.
   *
   * @param monitor - the `monitor` command.
   * @param commandRun - the run the command calls the monitor for and records its exit code on.
   */
  register(monitor: Command, commandRun: ICommandRun): void {
    monitor
      .command('init')
      .description('Write the scheduled CI workflow that runs the checks, never over a file.')
      .addOption(
        new Option('--ci <provider>', 'the CI system to write the workflow for')
          .choices(Object.values(MonitorCiProvider))
          .makeOptionMandatory(),
      )
      .option('--dir <dir>', 'the directory of the check files', monitorDefaultCheckDirectory)
      .option('--output <file>', "where to write the workflow (default: the provider's path)")
      .action((options: IMonitorInitCommandOptions, command: Command) => {
        const { format } = command.optsWithGlobals<ICliOptions>();
        const outcome = commandRun.stainlexCore.monitor.init({
          ci: options.ci,
          checkDirectory: options.dir,
          outputPath: options.output ?? null,
        });
        commandRun.exitCode = this.exitCodeService.resolveMonitorWriteExitCode(outcome);
        this.monitorReporterService.reportWrite(outcome, format, false);
      });
  }
}
