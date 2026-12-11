import type { IMonitorCore } from './interfaces/i-monitor-core.js';
import type { IMonitorExplanation } from './interfaces/i-monitor-explanation.js';
import type { IMonitorModuleParts } from './interfaces/i-monitor-module-parts.js';
import { MonitorCommandNotBuiltException } from './exceptions/monitor-command-not-built.exception.js';
import { createMonitorInitService } from './monitor-init.wiring.js';
import { monitorCheckFileSchema } from './schemas/monitor-check-file.schema.js';
import { monitorRunReportSchema } from './schemas/monitor-run-report.schema.js';

/**
 * Builds the monitor from its parts (F48, design §3.3, appendix D.2): the one entry core's `monitor.wiring.ts` calls.
 *
 * @param parts - the bound ports and shared services; read by each method as its task lands.
 * @returns the monitor `IStainlexCore.monitor` exposes.
 * @remarks
 * The two schemas are served now. Every command throws, or rejects with, {@link MonitorCommandNotBuiltException}
 * until its task replaces its binding here (pre-flight C3), so a half-built monitor never reports a result.
 */
export function createMonitorModule(parts: IMonitorModuleParts): IMonitorCore {
  const initService = createMonitorInitService(parts);
  return {
    checkFileSchema: monitorCheckFileSchema,
    runReportSchema: monitorRunReportSchema,
    run: () => Promise.reject(new MonitorCommandNotBuiltException('`monitor run` command')),
    daemon: () => Promise.reject(new MonitorCommandNotBuiltException('`monitor daemon` command')),
    init: (request) => initService.init(request),
    importRunscope: () =>
      Promise.reject(new MonitorCommandNotBuiltException('`monitor import runscope` command')),
    generate: () =>
      Promise.reject(new MonitorCommandNotBuiltException('`monitor generate` command')),
    explain: (): IMonitorExplanation => {
      throw new MonitorCommandNotBuiltException('`monitor explain` command');
    },
  };
}
