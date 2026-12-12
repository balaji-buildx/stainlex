import { KeyPathService } from '@stainlex/config';
import type { YamlSourceService } from '@stainlex/source-positions';

import type { IMonitorFileSource } from './ports/monitor-file-source.port.js';
import type { ISchemaValidatorSource } from './ports/schema-validator-source.port.js';
import { CheckEnvironmentNameService } from './services/check-environment-name.service.js';
import { CheckFileDiagnosticService } from './services/check-file-diagnostic.service.js';
import { CheckFileInspectorService } from './services/check-file-inspector.service.js';
import { CheckFileLoaderService } from './services/check-file-loader.service.js';
import { CheckFileReaderService } from './services/check-file-reader.service.js';
import { CheckFileSchemaService } from './services/check-file-schema.service.js';
import { CheckFileSemanticService } from './services/check-file-semantic.service.js';
import { DurationParserService } from './services/duration-parser.service.js';
import { JsonPathService } from './services/json-path.service.js';
import { LiteralRewriterService } from './services/literal-rewriter.service.js';
import { LiteralSecretScannerService } from './services/literal-secret-scanner.service.js';
import { LoadedCheckBuilderService } from './services/loaded-check-builder.service.js';
import { MonitorFileRewriterService } from './services/monitor-file-rewriter.service.js';
import { ScheduleService } from './services/schedule.service.js';
import { SecretShapeService } from './services/secret-shape.service.js';
import { TemplateParserService } from './services/template-parser.service.js';

/**
 * Builds the check-file loader over its services: the one place the loader is constructed, for `monitor run`,
 * `monitor init` and the specs.
 *
 * @param yamlSourceService - parses each file with source positions.
 * @param fileSource - lists and reads the check directory's files.
 * @param validatorSource - gives the check-file and environments-file validators.
 * @returns the loader that reads a check directory.
 */
export function createCheckFileLoader(
  yamlSourceService: YamlSourceService,
  fileSource: IMonitorFileSource,
  validatorSource: ISchemaValidatorSource,
): CheckFileLoaderService {
  const diagnostics = new CheckFileDiagnosticService(new KeyPathService());
  const templates = new TemplateParserService();
  return new CheckFileLoaderService(
    new CheckFileReaderService(yamlSourceService, diagnostics, fileSource),
    new CheckFileSchemaService(diagnostics, validatorSource),
    new CheckFileInspectorService(
      new CheckFileSemanticService(diagnostics, new JsonPathService(), new ScheduleService()),
      new LiteralSecretScannerService(
        diagnostics,
        templates,
        new SecretShapeService(),
        new MonitorFileRewriterService(new LiteralRewriterService()),
      ),
      diagnostics,
    ),
    new LoadedCheckBuilderService(
      new DurationParserService(),
      new CheckEnvironmentNameService(templates),
    ),
  );
}
