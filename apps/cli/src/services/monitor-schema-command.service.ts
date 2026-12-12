import type { Command } from 'commander';

import type { ICommandRun } from '../interfaces/i-command-run.js';
import type { IMonitorSchemaCommandOptions } from '../interfaces/i-monitor-schema-command-options.js';
import type { MonitorReporterService } from './monitor-reporter.service.js';

/**
 * Adds `stainlex monitor schema` to the `monitor` group (F48, design §3.4).
 */
export class MonitorSchemaCommandService {
  /**
   * @param monitorReporterService - prints the schema.
   */
  constructor(private readonly monitorReporterService: MonitorReporterService) {}

  /**
   * Adds `schema [--report]`: prints the bundled check-file JSON schema, or the run report's.
   *
   * @param monitor - the `monitor` command.
   * @param commandRun - the run whose pipeline holds the schemas.
   */
  register(monitor: Command, commandRun: ICommandRun): void {
    monitor
      .command('schema')
      .description('Print the bundled check-file JSON schema.')
      .option('--report', "print the run report's schema instead", false)
      .action((options: IMonitorSchemaCommandOptions) => {
        const { checkFileSchema, runReportSchema } = commandRun.stainlexCore.monitor;
        this.monitorReporterService.reportSchema(
          options.report ? runReportSchema : checkFileSchema,
        );
      });
  }
}
