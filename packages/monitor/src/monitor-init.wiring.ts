import { KeyPathService } from '@stainlex/config';

import type { IMonitorModuleParts } from './interfaces/i-monitor-module-parts.js';
import { CheckEnvironmentNameService } from './services/check-environment-name.service.js';
import { CheckFileDiagnosticService } from './services/check-file-diagnostic.service.js';
import { CheckFileInspectorService } from './services/check-file-inspector.service.js';
import { CheckFileLoaderService } from './services/check-file-loader.service.js';
import { CheckFileReaderService } from './services/check-file-reader.service.js';
import { CheckFileSchemaService } from './services/check-file-schema.service.js';
import { CheckFileSemanticService } from './services/check-file-semantic.service.js';
import { CheckFileWriterService } from './services/check-file-writer.service.js';
import { DurationParserService } from './services/duration-parser.service.js';
import { JsonPathService } from './services/json-path.service.js';
import { LiteralCandidateCollectorService } from './services/literal-candidate-collector.service.js';
import { LiteralSecretScannerService } from './services/literal-secret-scanner.service.js';
import { LoadedCheckBuilderService } from './services/loaded-check-builder.service.js';
import { MonitorInitService } from './services/monitor-init.service.js';
import { ScheduleService } from './services/schedule.service.js';
import { SecretShapeService } from './services/secret-shape.service.js';
import { TemplateParserService } from './services/template-parser.service.js';

/**
 * Builds `monitor init` with its own loader and a writer rooted at the working directory.
 *
 * @param parts - the bound ports and shared services; the YAML source service and the generator version are used.
 * @returns the init service.
 */
export function createMonitorInitService(parts: IMonitorModuleParts): MonitorInitService {
  const diagnostics = new CheckFileDiagnosticService(new KeyPathService());
  const templates = new TemplateParserService();
  const scheduleService = new ScheduleService();
  const loader = new CheckFileLoaderService(
    new CheckFileReaderService(parts.yamlSourceService, diagnostics),
    new CheckFileSchemaService(diagnostics),
    new CheckFileInspectorService(
      new CheckFileSemanticService(diagnostics, new JsonPathService(), scheduleService),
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
  return new MonitorInitService(
    loader,
    scheduleService,
    new CheckFileWriterService('.'),
    parts.generatorVersion,
  );
}
