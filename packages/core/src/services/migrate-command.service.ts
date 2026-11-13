import { FailOnThreshold, type IDiagnostic, type ISuppressionRule } from '@stainlex/diagnostics';
import type {
  IAdoptionRun,
  IMigrationClassification,
  IMigrationInputs,
  IMigrationReport,
  IMigrationReportRequest,
  IMigrationRewrite,
} from '@stainlex/migrate';

import type { IAdoptOutcome } from '../interfaces/i-adopt-outcome.js';
import type { IAdoptRequest } from '../interfaces/i-adopt-request.js';
import type { IBuildLoaded } from '../interfaces/i-build-loaded.js';
import type { IMigrateOutcome } from '../interfaces/i-migrate-outcome.js';
import type { IMigrateParts } from '../interfaces/i-migrate-parts.js';
import type { IMigrateRequest } from '../interfaces/i-migrate-request.js';

/**
 * Runs `stainlex migrate` (F46): reads the config and the spec through the build's own source
 * stages, classifies every key and extension, and writes the report. It changes no file unless
 * `--write` is given, and then only the config, by compatibility mode's two opt-in rewrites.
 * With `--check-export` it also checks the Stainless export (F46, M7 appendix §B) and folds its
 * findings into the report.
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
    const reportRequest = await this.addExportCheck(request, loaded, {
      inputs: loaded === null ? null : this.toInputs(loaded),
      classification: loaded === null ? null : this.classify(loaded),
      diagnostics,
    });
    const report = this.parts.migrateModule.migrationReportService.build(reportRequest);
    return this.toOutcome(report, this.applyRewrites(request, loaded));
  }

  /**
   * Detects a Stainless repository's layout (F46 `stainlex adopt`, step 0), refusing a repository
   * that another generator took over or that has no `generated` or integrated branch, then checks
   * the preconditions that follow (step 1), the input-pinning ladder among them. Writes nothing.
   *
   * @param request - the repository to read, the freeze time and the ladder's flags.
   * @returns the run, its findings and whether it failed.
   * @throws GitCommandFailedException when the path is not a readable git repository.
   * @throws DomainException for a deliberate failure of the candidate's sources, such as a missing spec.
   * @remarks
   * - Precondition 4's refusal (a dirty tree, an integrated branch behind or diverged from the
   *   mirror) is returned on `run.preconditions.refusal`, not thrown, so the caller reports every
   *   finding first and then throws it (exit 2).
   * - The one suppression applied is a reasoned `diagnostics.ignored` entry for
   *   `Adoption/InputsUnpinned` in the candidate config (repo adoption §3, P6); it hides the finding
   *   and never marks the inputs pinned.
   */
  async adopt(request: IAdoptRequest): Promise<IAdoptOutcome> {
    const { diagnosticsModule, migrateModule } = this.parts;
    const collector = diagnosticsModule.createCollector();
    const { repositoryPath } = request;
    const layoutRun = await migrateModule.adoptionLayoutService.detect({
      repositoryPath,
      collector,
    });
    const { layout } = layoutRun;
    if (layout === null) {
      return this.toAdoptOutcome(layoutRun, collector.list(), []);
    }
    const preconditions = await migrateModule.adoptionPreconditionService.checkPreconditions({
      repositoryPath,
      layout,
      frozenAt: request.frozenAt,
      collector,
    });
    const { candidate, suppressionRules } =
      await this.parts.adoptionInputService.measureCandidate(request);
    const inputPinning = await migrateModule.adoptionInputPinningService.pin({
      repositoryPath,
      layout,
      candidate,
      configRepositoryPath: request.configRepositoryPath,
      collector,
    });
    return this.toAdoptOutcome(
      { layout, preconditions, inputPinning },
      collector.list(),
      suppressionRules,
    );
  }

  /**
   * Applies the reasoned suppressions and judges the run.
   *
   * @param run - the step results.
   * @param raised - every finding, in the order raised.
   * @param suppressionRules - the reasoned `Adoption/InputsUnpinned` rules.
   * @returns the outcome; a suppressed finding is left out and does not fail the run.
   */
  private toAdoptOutcome(
    run: IAdoptionRun,
    raised: readonly IDiagnostic[],
    suppressionRules: readonly ISuppressionRule[],
  ): IAdoptOutcome {
    const { diagnosticsModule } = this.parts;
    const { diagnostics } = diagnosticsModule.diagnosticSuppressionService.apply(
      raised,
      suppressionRules,
      { reportsUnused: false, unreachedCodes: [] },
    );
    return {
      run,
      diagnostics,
      isFailing: diagnosticsModule.failOnPolicyService.isFailing(
        diagnostics,
        FailOnThreshold.error,
      ),
    };
  }

  /**
   * Adds `--check-export`'s findings to the report's diagnostics, and its manual items to the report
   * request, when the check was asked for and the config loaded.
   *
   * @remarks
   * The findings join the run's own in one collector, so the report orders them together and its
   * verdict counts them: an X1, X2, X6, X7 or X12 Error, or the X7 Fatal, fails the run. A run that
   * did not load its config is already failing, and its findings say why, so no export is read.
   */
  private async addExportCheck(
    request: IMigrateRequest,
    loaded: IBuildLoaded | null,
    base: IMigrationReportRequest,
  ): Promise<IMigrationReportRequest> {
    const { exportCheck } = request;
    if (exportCheck === null || loaded === null || base.inputs === null) {
      return base;
    }
    const collector = this.parts.diagnosticsModule.createCollector();
    for (const diagnostic of base.diagnostics) {
      collector.add(diagnostic);
    }
    const { manualItems } = await this.parts.migrateModule.exportCheckService.check({
      workspaceRoot: loaded.workspace.rootDirectory,
      inputs: base.inputs,
      classification: base.classification,
      configRepository:
        exportCheck.configRepositoryPath === null
          ? null
          : { path: exportCheck.configRepositoryPath, filePath: base.inputs.configPath },
      transformedSpecPath: exportCheck.transformedSpecPath,
      buildRecordPath: exportCheck.buildRecordPath,
      repositoryPaths: exportCheck.repositoryPaths,
      collector,
    });
    return { ...base, diagnostics: collector.list(), manualExportItems: manualItems };
  }

  /**
   * Applies `--write`'s rewrites to the config, when asked and when the config validated; a config
   * that did not validate is never edited.
   */
  private applyRewrites(
    request: IMigrateRequest,
    loaded: IBuildLoaded | null,
  ): IMigrationRewrite | null {
    if (!request.isWrite || !loaded?.config) {
      return null;
    }
    const { configPath } = this.parts.workspaceRelativePathService.toRelativeWorkspace(
      loaded.workspace,
    );
    return this.parts.migrateWriteService.rewriteConfig(loaded.workspace.configPath, configPath);
  }

  /** Pairs the report with its Markdown, its verdict and the rewrite applied. */
  private toOutcome(report: IMigrationReport, rewrite: IMigrationRewrite | null): IMigrateOutcome {
    return {
      report,
      markdown: this.parts.migrateModule.migrationReportService.renderMarkdown(report),
      isFailing: report.result.isFailing,
      appliedRewrites: rewrite?.applied ?? [],
      droppedNodeEdition: rewrite?.droppedEdition ?? null,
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
