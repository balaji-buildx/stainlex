import type {
  IMigrationClassification,
  IMigrationInputs,
  IMigrationReport,
  MigrationRewriteKind,
} from '@stainlex/migrate';

import type { IBuildLoaded } from '../interfaces/i-build-loaded.js';
import type { IMigrateOutcome } from '../interfaces/i-migrate-outcome.js';
import type { IMigrateParts } from '../interfaces/i-migrate-parts.js';
import type { IMigrateRequest } from '../interfaces/i-migrate-request.js';

/**
 * Runs `stainlex migrate` (F46): reads the config and the spec through the build's own source
 * stages, classifies every key and extension, and writes the report. It changes no file unless
 * `--write` is given, and then only the config, by compatibility mode's two opt-in rewrites.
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
    const { loaded, diagnostics } = await this.parts.buildService.inspectSources(request);
    const report = this.parts.migrateModule.migrationReportService.build({
      inputs: loaded === null ? null : this.toInputs(loaded),
      classification: loaded === null ? null : this.classify(loaded),
      diagnostics,
    });
    return this.toOutcome(report, this.applyRewrites(request, loaded));
  }

  /**
   * Applies `--write`'s rewrites to the config, when asked and when the config validated; a config
   * that did not validate is never edited.
   */
  private applyRewrites(
    request: IMigrateRequest,
    loaded: IBuildLoaded | null,
  ): readonly MigrationRewriteKind[] {
    if (!request.isWrite || loaded === null) {
      return [];
    }
    if (loaded.config === null) {
      return [];
    }
    const { configPath } = this.parts.workspaceRelativePathService.toRelativeWorkspace(
      loaded.workspace,
    );
    return this.parts.migrateWriteService.rewriteConfig(loaded.workspace.configPath, configPath);
  }

  /** Pairs the report with its Markdown, its verdict and the rewrites applied. */
  private toOutcome(
    report: IMigrationReport,
    appliedRewrites: readonly MigrationRewriteKind[],
  ): IMigrateOutcome {
    return {
      report,
      markdown: this.parts.migrateModule.migrationReportService.renderMarkdown(report),
      isFailing: report.result.isFailing,
      appliedRewrites,
    };
  }

  /**
   * Classifies the keys and extensions of a config that validated; `null` when it did not. A spec
   * that did not load has no extensions to list.
   */
  private classify(loaded: IBuildLoaded): IMigrationClassification | null {
    const { configDocument, config, spec } = loaded;
    if (config === null) {
      return null;
    }
    return this.parts.migrateModule.migrationClassificationService.classify({
      document: configDocument,
      config,
      extensionNames: spec === null ? [] : this.parts.extensionScanService.listExtensionNames(spec),
      // Editions were reported by the source stages; this pass only reads them.
      collector: this.parts.diagnosticsModule.createCollector(),
    });
  }

  /** What was read: relative paths, the discovery rule, the project, the transforms and the hashes. */
  private toInputs(loaded: IBuildLoaded): IMigrationInputs {
    const { inputHashService } = this.parts.openapiModule;
    const { workspace, configDocument, config, spec } = loaded;
    const relative = this.parts.workspaceRelativePathService.toRelativeWorkspace(workspace);
    return {
      configPath: relative.configPath,
      workspaceFilePath: relative.workspaceFilePath,
      discoveryRule: workspace.discoveryStep,
      projectName: workspace.projectName,
      specPaths: relative.specPaths,
      transformCount: config === null ? null : (config.openapi?.transforms?.length ?? 0),
      configHash: inputHashService.md5Hex(configDocument.rawBytes),
      specHash: spec === null ? null : inputHashService.hashSpecSources(spec.sourceFiles),
    };
  }
}
