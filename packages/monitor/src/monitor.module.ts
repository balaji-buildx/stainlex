import type { IMonitorCore } from './interfaces/i-monitor-core.js';
import type { IMonitorExplanation } from './interfaces/i-monitor-explanation.js';
import type { IMonitorModuleParts } from './interfaces/i-monitor-module-parts.js';
import { MonitorCommandNotBuiltException } from './exceptions/monitor-command-not-built.exception.js';
import { createCheckFileLoader } from './check-file-loader.wiring.js';
import { createMonitorInitService } from './monitor-init.wiring.js';
import { createRunscopeImportService } from './runscope-import.wiring.js';
import { monitorCheckFileSchema } from './schemas/monitor-check-file.schema.js';
import { monitorRunReportSchema } from './schemas/monitor-run-report.schema.js';
import { GenerateChainService } from './services/generate-chain.service.js';
import { GenerateStepBuilderService } from './services/generate-step-builder.service.js';
import { MonitorGenerateService } from './services/monitor-generate.service.js';
import { CheckRunService } from './services/check-run.service.js';
import { MonitorDaemonService } from './services/monitor-daemon.service.js';
import { MonitorRunService } from './services/monitor-run.service.js';
import { NotificationService } from './services/notification.service.js';
import { SecretRedactionService } from './services/secret-redaction.service.js';
import { StepExecutorService } from './services/step-executor.service.js';

/**
 * Builds the monitor from its parts (F48, design §3.3, appendix D.2): the one entry core's `monitor.wiring.ts` calls.
 *
 * @param parts - the bound ports and shared services; read by each method as its task lands.
 * @returns the monitor `IStainlexCore.monitor` exposes.
 * @remarks
 * The two schemas, `run` (with its state store, transitions and Slack notification, task 941), `daemon` (task 944),
 * `init`, `import runscope` and `generate` are served now. `explain` throws
 * {@link MonitorCommandNotBuiltException} until its task replaces its binding here (pre-flight C3), so
 * a half-built monitor never reports a result.
 */
export function createMonitorModule(parts: IMonitorModuleParts): IMonitorCore {
  const initService = createMonitorInitService(parts);
  const runscopeImportService = createRunscopeImportService(parts);
  const monitorGenerateService = new MonitorGenerateService(
    parts.loadApiModel,
    new GenerateStepBuilderService(new GenerateChainService()),
  );
  const checkFileLoader = createCheckFileLoader(parts.yamlSourceService);
  const monitorRunService = new MonitorRunService(
    checkFileLoader,
    new CheckRunService(
      new StepExecutorService(parts.httpRequester, parts.timer, parts.scriptSandbox),
      parts.timer,
      parts.monotonicClock,
      parts.generatorVersion,
    ),
    new NotificationService(parts.slackNotifier, parts.timer, new SecretRedactionService()),
    parts,
  );
  const monitorDaemonService = new MonitorDaemonService(monitorRunService, checkFileLoader, parts);
  return {
    checkFileSchema: monitorCheckFileSchema,
    runReportSchema: monitorRunReportSchema,
    run: (request, signal) => monitorRunService.run(request, signal),
    daemon: (request, onRun, signal) => monitorDaemonService.run(request, onRun, signal),
    init: (request) => initService.init(request),
    importRunscope: (request) => runscopeImportService.importRunscope(request),
    generate: (request) => monitorGenerateService.generate(request),
    explain: (): IMonitorExplanation => {
      throw new MonitorCommandNotBuiltException('`monitor explain` command');
    },
  };
}
