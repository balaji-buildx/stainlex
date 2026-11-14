import { basename } from 'node:path';

import { FailOnThreshold, type IDiagnostic, type ISuppressionRule } from '@stainlex/diagnostics';
import {
  type IAdoptionInputPinning,
  type IAdoptionInputPinningRequest,
  type IAdoptionRegeneration,
  type IAdoptionRun,
  type IAdoptionTreeRequest,
  type IAdoptionWorkspace,
  type IMigrationClassification,
  type IMigrationInputs,
  type IMigrationReport,
  type IMigrationReportRequest,
  type IMigrationRewrite,
  inputsUnpinnedCode,
} from '@stainlex/migrate';

import type { IAdoptOutcome } from '../interfaces/i-adopt-outcome.js';
import type { IAdoptRequest } from '../interfaces/i-adopt-request.js';
import type { IAdoptionInputs } from '../interfaces/i-adoption-inputs.js';
import type { IBuildLoaded } from '../interfaces/i-build-loaded.js';
import type { IBuildSourceRequest } from '../interfaces/i-build-source-request.js';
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
   * Adopts a Stainless repository, as far as the steps built so far go (F46 `stainlex adopt`): makes
   * the scratch clone, detects the layout there (step 0), refusing a repository that another
   * generator took over or that has no `generated` or integrated branch, checks the preconditions
   * (step 1), scans the custom workflows for hosted Stainless names (step 8, which needs only G0
   * and N0, so it runs before the build and never blocks it) and runs the input-pinning ladder,
   * then regenerates T1 in the clone (step 3) only when the
   * inputs are pinned, or `Adoption/InputsUnpinned` is suppressed by a reasoned rule (coordinator
   * ruling, task 620): T1 is never built from unverified inputs, so a date-paired or count-only run
   * without that confirmation, or one with a mismatch, stops before the build.
   *
   * @param request - the repository, where stainlex was run, the freeze time and the ladder's flags.
   * @returns the run, its findings and whether it failed.
   * @throws AdoptionWorkspaceUnavailableException when the scratch clone exists or would lie inside
   *   the working tree of the repository or of the config repository.
   * @throws GitCommandFailedException when the path is not a readable git repository.
   * @throws DomainException for a deliberate failure of the candidate's sources, such as a missing spec.
   * @remarks
   * - The user's repository is read only by the clone's fetch and by precondition 4's clean-tree
   *   check; every other read and every write happens in the clone.
   * - The clone is kept only when T1 was written into it: it is the run's output. A run that
   *   stops earlier, or throws, deletes it, so a rerun is never refused for a clone holding nothing.
   * - Precondition 4's refusal (a dirty tree, an integrated branch behind or diverged from the
   *   mirror) is returned on `run.preconditions.refusal`, not thrown, so the caller reports every
   *   finding first and then throws it (exit 2). Nothing is regenerated then.
   * - The one suppression applied is a reasoned `diagnostics.ignored` entry for
   *   `Adoption/InputsUnpinned` in the candidate config (repo adoption §3, P6); it hides the finding
   *   and never marks the inputs pinned.
   */
  async adopt(request: IAdoptRequest): Promise<IAdoptOutcome> {
    const { adoptionWorkspaceService } = this.parts.migrateModule;
    const workspace = await adoptionWorkspaceService.createScratchClone({
      sourcePath: request.repositoryPath,
      startDirectory: request.startDirectory,
      configRepositoryPath: request.configRepositoryPath,
    });
    try {
      const outcome = await this.adoptInClone(request, workspace);
      if ((outcome.run.regeneration?.clonePath ?? null) === null) {
        await adoptionWorkspaceService.rollback(workspace);
      }
      return outcome;
    } catch (error) {
      // The run's own failure is what the user must see; a clone a failed delete leaves behind is
      // named, with the delete hint, by the next run's refusal.
      await adoptionWorkspaceService.rollback(workspace).catch(() => undefined);
      throw error;
    }
  }

  /**
   * Runs steps 0 to 3 in the scratch clone.
   *
   * @param request - the repository as given and the flags.
   * @param workspace - the scratch clone.
   * @returns the outcome.
   */
  private async adoptInClone(
    request: IAdoptRequest,
    workspace: IAdoptionWorkspace,
  ): Promise<IAdoptOutcome> {
    const { diagnosticsModule, migrateModule } = this.parts;
    const collector = diagnosticsModule.createCollector();
    const repositoryPath = workspace.clonePath;
    const layoutRun = await migrateModule.adoptionLayoutService.detect({
      repositoryPath,
      collector,
    });
    const { layout } = layoutRun;
    if (layout === null) {
      return this.toAdoptOutcome(layoutRun, collector.list(), []);
    }
    // Independent reads of the clone; the collector orders their findings by code, never by finish (P3).
    const [preconditions] = await Promise.all([
      migrateModule.adoptionPreconditionService.checkPreconditions({
        repositoryPath,
        sourcePath: request.repositoryPath,
        layout,
        frozenAt: request.frozenAt,
        collector,
      }),
      migrateModule.adoptionWorkflowScanService.scan({ repositoryPath, layout, collector }),
    ]);
    const pinningRequest: IAdoptionInputPinningRequest = {
      repositoryPath,
      layout,
      candidate: null,
      configRevision: workspace.configRevision,
      collector,
    };
    const inputs = await this.measureInputs(request, workspace, pinningRequest);
    const inputPinning = await migrateModule.adoptionInputPinningService.pin({
      ...pinningRequest,
      candidate: inputs.candidate,
    });
    const { candidate, sources, productionRepositories } = inputs;
    const isRegenerable =
      preconditions.refusal === null &&
      candidate !== null &&
      this.areInputsConfirmed(inputPinning, collector.list(), inputs.suppressionRules);
    const regeneration =
      isRegenerable && sources !== null
        ? await this.regenerate({ workspace, layout, collector }, sources, productionRepositories)
        : null;
    return this.toAdoptOutcome(
      { layout, preconditions, inputPinning, regeneration },
      collector.list(),
      inputs.suppressionRules,
    );
  }

  /**
   * Measures the candidate: `--spec` and `--config` when given, else rung 4's one config-repo
   * commit, read in the scratch clone (task 620, hand-off 1).
   *
   * @param request - the flags.
   * @param workspace - the scratch clone.
   * @param pinningRequest - the ladder's request, with no candidate yet.
   * @returns what was measured; no candidate when neither source applies or loads.
   */
  private async measureInputs(
    request: IAdoptRequest,
    workspace: IAdoptionWorkspace,
    pinningRequest: IAdoptionInputPinningRequest,
  ): Promise<IAdoptionInputs> {
    const { adoptionInputService, migrateModule } = this.parts;
    const pairedCommit =
      request.candidateSources === null
        ? await migrateModule.adoptionDatePairingService.findPairedCommit(pinningRequest)
        : null;
    return pairedCommit === null
      ? adoptionInputService.measureCandidate(request)
      : adoptionInputService.measureConfigCommit(
          workspace,
          pairedCommit,
          request.transformedSpecPath,
        );
  }

  /**
   * Step 3: builds every target at the candidate's sources into the scratch clone's `.git`, then
   * writes the one that is this repository's as T1 (M7 design §3.3).
   *
   * @param treeRequest - the clone, its layout and the collector.
   * @param sources - where the candidate was read from.
   * @param productionRepositories - each target's `production_repo`, by target name.
   * @returns the regeneration; no target when none was written or none is this repository's.
   * @throws DomainException the build raised deliberately; the caller deletes the clone.
   * @remarks
   * The build runs with `--fail-on never` and no test step, as `diff`'s side builds do: its own
   * findings are `build`'s and `lint`'s to report.
   */
  private async regenerate(
    treeRequest: Omit<IAdoptionTreeRequest, 'target'>,
    sources: IBuildSourceRequest,
    productionRepositories: Readonly<Record<string, string>>,
  ): Promise<IAdoptionRegeneration> {
    const { workspace } = treeRequest;
    const outcome = await this.parts.buildService.build({
      ...sources,
      failOn: FailOnThreshold.never,
      isTestStepSkipped: true,
      isIntegrating: false,
      isPushing: false,
      isResuming: false,
      scratchOutputRoot: workspace.outputRoot,
    });
    if (outcome.error !== null) {
      throw outcome.error;
    }
    const written = outcome.writtenTargets.map(({ target }) => target).sort();
    const repositoryName = basename(workspace.clonePath);
    const target = this.selectTarget(written, productionRepositories, repositoryName);
    if (target === null) {
      return {
        target: null,
        clonePath: null,
        manifestVersion: null,
        detail: `no T1: the build wrote ${written.length === 0 ? 'no target' : written.join(', ')}, and the rule (the one target whose production_repo names ${repositoryName}, else the only target written) picks none of them; run stainlex build for the build's findings`,
      };
    }
    return this.parts.migrateModule.adoptionWorkspaceService.writeRegeneratedTree({
      ...treeRequest,
      target,
    });
  }

  /**
   * Picks the written target that is T1. Stainlex's own rule, UNCONFIRMED: when any target's
   * `production_repo` names the repository, the one such target, provided it was written; when
   * none does, the only target written.
   *
   * @param written - the targets the build wrote, sorted.
   * @param productionRepositories - each target's `production_repo`, by target name.
   * @param repositoryName - the repository's name: the scratch clone's directory.
   * @returns the target, or `null` when the rule picks none.
   */
  private selectTarget(
    written: readonly string[],
    productionRepositories: Readonly<Record<string, string>>,
    repositoryName: string,
  ): string | null {
    const named = Object.keys(productionRepositories).filter((target) =>
      this.namesRepository(productionRepositories[target], repositoryName),
    );
    const [candidate = null] = named.length === 0 ? written : named;
    const isOnlyChoice = named.length === 0 ? written.length === 1 : named.length === 1;
    return isOnlyChoice && candidate !== null && written.includes(candidate) ? candidate : null;
  }

  /**
   * Tells whether a `production_repo` names a repository.
   *
   * @param productionRepo - `org/repo[#branch]`, or `undefined` when the target sets none.
   * @param repositoryName - the repository's directory name.
   * @returns whether its `repo` part is the name, ignoring case.
   */
  private namesRepository(productionRepo: string | undefined, repositoryName: string): boolean {
    const [slug = ''] = (productionRepo ?? '').split('#');
    return slug.split('/').at(-1)?.toLowerCase() === repositoryName.toLowerCase();
  }

  /**
   * Tells whether the inputs are confirmed enough to build T1 from: pinned by the ladder, or
   * unpinned with `Adoption/InputsUnpinned` raised and then suppressed by a reasoned rule. A
   * mismatch raises no `Adoption/InputsUnpinned`, so it is never confirmed.
   *
   * @param inputPinning - the ladder's result.
   * @param raised - every finding so far.
   * @param suppressionRules - the candidate config's reasoned `Adoption/InputsUnpinned` rules.
   * @returns whether T1 may be built.
   */
  private areInputsConfirmed(
    inputPinning: IAdoptionInputPinning,
    raised: readonly IDiagnostic[],
    suppressionRules: readonly ISuppressionRule[],
  ): boolean {
    if (inputPinning.isPinned) {
      return true;
    }
    const isUnpinned = ({ code }: IDiagnostic): boolean => code === inputsUnpinnedCode;
    return raised.some(isUnpinned) && !this.suppress(raised, suppressionRules).some(isUnpinned);
  }

  /**
   * Applies the reasoned suppressions.
   *
   * @param raised - every finding, in the order raised.
   * @param suppressionRules - the reasoned `Adoption/InputsUnpinned` rules.
   * @returns the findings left.
   */
  private suppress(
    raised: readonly IDiagnostic[],
    suppressionRules: readonly ISuppressionRule[],
  ): readonly IDiagnostic[] {
    return this.parts.diagnosticsModule.diagnosticSuppressionService.apply(
      raised,
      suppressionRules,
      {
        reportsUnused: false,
        unreachedCodes: [],
      },
    ).diagnostics;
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
    const diagnostics = this.suppress(raised, suppressionRules);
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
