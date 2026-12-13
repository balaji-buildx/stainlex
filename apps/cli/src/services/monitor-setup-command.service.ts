import type { IDenoSetupRequest } from '@stainlex/monitor';
import type { Command } from 'commander';

import type { ICliOptions } from '../interfaces/i-cli-options.js';
import type { ICommandRun } from '../interfaces/i-command-run.js';
import type { ExitCodeService } from './exit-code.service.js';
import type { MonitorReporterService } from './monitor-reporter.service.js';

/**
 * Adds `stainlex monitor setup` to the `monitor` group (R2): downloads the pinned Deno and caches the script
 * libraries, the only stainlex command that uses the network on purpose (P8).
 *
 * @remarks
 * Where it downloads from and writes to (the cache directory, `STAINLEX_DENO_DIR`, `STAINLEX_DENO_RELEASE_URL` and
 * `NPM_CONFIG_REGISTRY`) is core's to resolve; the request carries only this machine's platform. A refusal comes
 * back as a diagnostic and exits `1`; a fault in stainlex itself throws and exits `3`.
 */
export class MonitorSetupCommandService {
  /**
   * @param monitorReporterService - prints each URL before it is fetched, then what was set up.
   * @param exitCodeService - maps the outcome to an exit code.
   */
  constructor(
    private readonly monitorReporterService: MonitorReporterService,
    private readonly exitCodeService: ExitCodeService,
  ) {}

  /**
   * Adds `setup`: sets up Deno for this machine, printing `fetching <url>` before each download.
   *
   * @param monitor - the `monitor` command.
   * @param commandRun - the run the command calls the monitor for and records its exit code on; its interrupt signal
   *   stops the download.
   */
  register(monitor: Command, commandRun: ICommandRun): void {
    monitor
      .command('setup')
      .description(
        'Download the pinned Deno and cache the script libraries, so monitor run works offline.',
      )
      .action(async (_options: ICliOptions, command: Command) => {
        const { format } = command.optsWithGlobals<ICliOptions>();
        const request: IDenoSetupRequest = {
          platform: process.platform,
          arch: process.arch,
          isBinaryOnly: false,
        };
        const outcome = await commandRun.stainlexCore.monitor.setUpDeno(
          request,
          { onFetch: (url) => this.monitorReporterService.reportSetupFetch(url, format) },
          commandRun.interruptSignal,
        );
        commandRun.exitCode = this.exitCodeService.resolveMonitorSetupExitCode(outcome);
        this.monitorReporterService.reportSetup(outcome, format);
      });
  }
}
