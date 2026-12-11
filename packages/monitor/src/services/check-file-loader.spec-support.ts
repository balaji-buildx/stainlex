import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { KeyPathService } from '@stainlex/config';
import { YamlSourceService } from '@stainlex/source-positions';

import { CheckEnvironmentNameService } from './check-environment-name.service.js';
import { CheckFileDiagnosticService } from './check-file-diagnostic.service.js';
import { CheckFileInspectorService } from './check-file-inspector.service.js';
import { CheckFileLoaderService } from './check-file-loader.service.js';
import { CheckFileReaderService } from './check-file-reader.service.js';
import { CheckFileSchemaService } from './check-file-schema.service.js';
import { CheckFileSemanticService } from './check-file-semantic.service.js';
import { DurationParserService } from './duration-parser.service.js';
import { JsonPathService } from './json-path.service.js';
import { LiteralCandidateCollectorService } from './literal-candidate-collector.service.js';
import { LiteralSecretScannerService } from './literal-secret-scanner.service.js';
import { LoadedCheckBuilderService } from './loaded-check-builder.service.js';
import { ScheduleService } from './schedule.service.js';
import { SecretShapeService } from './secret-shape.service.js';
import { TemplateParserService } from './template-parser.service.js';

/** Builds the loader the way `monitor.module.ts` will wire it. */
export const buildCheckFileLoader = (): CheckFileLoaderService => {
  const diagnostics = new CheckFileDiagnosticService(new KeyPathService());
  const durations = new DurationParserService();
  const templates = new TemplateParserService();
  return new CheckFileLoaderService(
    new CheckFileReaderService(new YamlSourceService(), diagnostics),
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
    new LoadedCheckBuilderService(durations, new CheckEnvironmentNameService(templates)),
  );
};

/**
 * Writes files into a new temporary directory.
 *
 * @param files - file text by name, relative to the directory.
 * @returns the directory.
 */
export const writeMonitorDirectory = (files: Readonly<Record<string, string>>): string => {
  const directory = mkdtempSync(join(tmpdir(), 'stainlex-monitor-'));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(directory, name)), { recursive: true });
    writeFileSync(join(directory, name), text);
  }
  return directory;
};
