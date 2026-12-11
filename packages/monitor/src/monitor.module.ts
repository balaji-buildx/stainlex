import type { IMonitorCore } from './interfaces/i-monitor-core.js';
import type { IMonitorExplanation } from './interfaces/i-monitor-explanation.js';
import type { IMonitorModuleParts } from './interfaces/i-monitor-module-parts.js';
import type { IMonitorWriteOutcome } from './interfaces/i-monitor-write-outcome.js';
import { KeyPathService } from '@stainlex/config';
import type { YamlSourceService } from '@stainlex/source-positions';

import { MonitorCommandNotBuiltException } from './exceptions/monitor-command-not-built.exception.js';
import { monitorCheckFileSchema } from './schemas/monitor-check-file.schema.js';
import { monitorRunReportSchema } from './schemas/monitor-run-report.schema.js';
import { CheckEnvironmentNameService } from './services/check-environment-name.service.js';
import { CheckFileDiagnosticService } from './services/check-file-diagnostic.service.js';
import { CheckFileInspectorService } from './services/check-file-inspector.service.js';
import { CheckFileLoaderService } from './services/check-file-loader.service.js';
import { CheckFileReaderService } from './services/check-file-reader.service.js';
import { CheckFileSchemaService } from './services/check-file-schema.service.js';
import { CheckFileSemanticService } from './services/check-file-semantic.service.js';
import { DurationParserService } from './services/duration-parser.service.js';
import { JsonPathService } from './services/json-path.service.js';
import { LiteralCandidateCollectorService } from './services/literal-candidate-collector.service.js';
import { LiteralSecretScannerService } from './services/literal-secret-scanner.service.js';
import { LoadedCheckBuilderService } from './services/loaded-check-builder.service.js';
import { MonitorRunService } from './services/monitor-run.service.js';
import { ScheduleService } from './services/schedule.service.js';
import { SecretRedactionService } from './services/secret-redaction.service.js';
import { SecretShapeService } from './services/secret-shape.service.js';
import { StepExecutorService } from './services/step-executor.service.js';
import { TemplateParserService } from './services/template-parser.service.js';

/**
 * Builds the check-file loader over its services.
 *
 * @param yamlSourceService - parses each file with source positions.
 * @returns the loader `monitor run` reads the check directory with.
 */
function createCheckFileLoader(yamlSourceService: YamlSourceService): CheckFileLoaderService {
  const diagnostics = new CheckFileDiagnosticService(new KeyPathService());
  const templates = new TemplateParserService();
  return new CheckFileLoaderService(
    new CheckFileReaderService(yamlSourceService, diagnostics),
    new CheckFileSchemaService(diagnostics),
    new CheckFileInspectorService(
      new CheckFileSemanticService(diagnostics, new JsonPathService(), new ScheduleService()),
      new LiteralSecretScannerService(
        diagnostics,
        templates,
        new SecretShapeService(),
        new LiteralCandidateCollectorService(),
      ),
      diagnostics,
    ),
    new LoadedCheckBuilderService(
      new DurationParserService(),
      new CheckEnvironmentNameService(templates),
    ),
  );
}

/**
 * Builds the monitor from its parts (F48, design §3.3, appendix D.2): the one entry core's `monitor.wiring.ts` calls.
 *
 * @param parts - the bound ports and shared services; read by each method as its task lands.
 * @returns the monitor `IStainlexCore.monitor` exposes.
 * @remarks
 * The two schemas and `run` are served now. Every other command throws, or rejects with, {@link MonitorCommandNotBuiltException}
 * until its task replaces its binding here (pre-flight C3), so a half-built monitor never reports a result.
 */
export function createMonitorModule(parts: IMonitorModuleParts): IMonitorCore {
  const monitorRunService = new MonitorRunService(
    createCheckFileLoader(parts.yamlSourceService),
    new StepExecutorService(parts.httpRequester, parts.timer),
    new SecretRedactionService(),
    { clock: parts.clock, monotonicClock: parts.monotonicClock },
  );
  return {
    checkFileSchema: monitorCheckFileSchema,
    runReportSchema: monitorRunReportSchema,
    run: (request) => monitorRunService.run(request),
    daemon: () => Promise.reject(new MonitorCommandNotBuiltException('`monitor daemon` command')),
    init: (): IMonitorWriteOutcome => {
      throw new MonitorCommandNotBuiltException('`monitor init` command');
    },
    importRunscope: () =>
      Promise.reject(new MonitorCommandNotBuiltException('`monitor import runscope` command')),
    generate: () =>
      Promise.reject(new MonitorCommandNotBuiltException('`monitor generate` command')),
    explain: (): IMonitorExplanation => {
      throw new MonitorCommandNotBuiltException('`monitor explain` command');
    },
  };
}
