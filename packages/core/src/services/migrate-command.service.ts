import { FailOnThreshold } from '@stainlex/diagnostics';
import type { IMigrationInputs, IMigrationReport } from '@stainlex/migrate';

import type { IBuildSources } from '../interfaces/i-build-sources.js';
import type { IMigrateOutcome } from '../interfaces/i-migrate-outcome.js';
import type { IMigrateParts } from '../interfaces/i-migrate-parts.js';
import type { IMigrateRequest } from '../interfaces/i-migrate-request.js';

/**
 * Runs `stainlex migrate` (F46): reads the config and the spec through the build's own source
 * stages, classifies every key and extension, and writes the report. It changes no file.
 *
 * @remarks
 * - The findings are the build's: the same discovery, validation, editions, `openapi.transforms`
 *   and unhonoured-key report, with `diagnostics.ignored` applied, so `migrate` and `build` cannot
 *   disagree about a key. Classification adds statuses and owners to them, never findings of its own.
 * - The command fails on any unsuppressed Error or Fatal, whatever `--fail-on` says.
 * - A run that stops before the inputs are valid (an ambiguous config, a config that does not
 *   validate) still gets a report: `inputs`, `editions` and the key lists are then empty and the
 *   findings say why.
 */
export class MigrateCommandService {
  /**
   * @param parts - the source stages, the report writers and the extension scan.
   */
  constructor(private readonly parts: IMigrateParts) {}

  /**
   * Reports on a config and its spec.
   *
   * @param request - where stainlex was run and the overrides.
   * @returns the report, its Markdown and whether the run failed.
   * @throws DomainException for a deliberate failure, such as a missing spec.
   */
  async migrate(request: IMigrateRequest): Promise<IMigrateOutcome> {
    const { migrationClassificationService, migrationReportService } = this.parts.migrateModule;
    const { sources, diagnostics } = await this.parts.buildService.inspectSources({
      ...request,
      failOn: FailOnThreshold.error,
      isTestStepSkipped: false,
    });
    const report = migrationReportService.build({
      inputs: sources === null ? null : this.toInputs(sources),
      classification:
        sources === null
          ? null
          : migrationClassificationService.classify({
              document: sources.modelSource.configDocument,
              config: sources.modelSource.config,
              extensionNames: this.parts.extensionScanService.listExtensionNames(
                sources.modelSource.spec,
              ),
              // Editions were reported by the source stages; this pass only reads them.
              collector: this.parts.diagnosticsModule.createCollector(),
            }),
      diagnostics,
    });
    return this.toOutcome(report);
  }

  /** Pairs the report with its Markdown and its verdict. */
  private toOutcome(report: IMigrationReport): IMigrateOutcome {
    return {
      report,
      markdown: this.parts.migrateModule.migrationReportService.renderMarkdown(report),
      isFailing: report.result.isFailing,
    };
  }

  /** What was read: relative paths, the discovery rule and the input hashes. */
  private toInputs(sources: IBuildSources): IMigrationInputs {
    const { inputHashService } = this.parts.openapiModule;
    const { workspace, modelSource } = sources;
    const relative = this.parts.workspaceRelativePathService.toRelativeWorkspace(workspace);
    return {
      configPath: relative.configPath,
      specPaths: relative.specPaths,
      workspaceFilePath: relative.workspaceFilePath,
      discoveryRule: workspace.discoveryStep,
      configHash: inputHashService.md5Hex(modelSource.configDocument.rawBytes),
      specHash: inputHashService.hashSpecSources(modelSource.spec.sourceFiles),
    };
  }
}
