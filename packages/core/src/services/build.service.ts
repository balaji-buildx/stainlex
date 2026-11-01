import { resolve, sep } from 'node:path';

import type {
  IConfigDocument,
  IResolvedEditions,
  IStainlessConfig,
  IWorkspace,
} from '@stainlex/config';
import {
  DiagnosticSeverity,
  type DiagnosticCollector,
  DomainException,
  type IDiagnostic,
  PipelineStoppedException,
} from '@stainlex/diagnostics';
import type { ISpecDocument, ITransformContext } from '@stainlex/openapi';
import type { ISdkModelSource } from '@stainlex/sdk-model';
import { typescriptTarget } from '@stainlex/target-typescript';

import { targetCheckCodes } from '../constants/target-check-codes.constant.js';
import { BuildStage } from '../enums/build-stage.enum.js';
import { SpecFileNotFoundException } from '../exceptions/spec-file-not-found.exception.js';
import type { IBuildOutcome } from '../interfaces/i-build-outcome.js';
import type { IBuildRun } from '../interfaces/i-build-run.js';
import type { IBuildParts } from '../interfaces/i-build-parts.js';
import type { IBuildRequest } from '../interfaces/i-build-request.js';
import type { IBuildSources } from '../interfaces/i-build-sources.js';
import type { ISpecOutcome } from '../interfaces/i-spec-outcome.js';
import type { ITargetsOutcome } from '../interfaces/i-targets-outcome.js';

/** The target fields of a run that ends before the write-targets stage writes anything. */
const noTargets: ITargetsOutcome = { writtenTargets: [], failedTargets: [], error: null };

/**
 * Runs the pipeline stage by stage, in the order of {@link BuildStage} (phase 1 plan, M0 task 11).
 *
 * @remarks
 * - Every stage reports all of its findings and the run carries on (F4), with two stops before the
 *   SDK model is built and before anything is written:
 *   - a config that fails validation, or a spec that is not valid OpenAPI (rulings R12, R28). The
 *     run ends with the findings so far. For `lint`, `--fail-on` decides the exit; for `build`,
 *     which then writes nothing, the run fails whatever `--fail-on` says (ruling G45);
 *   - a Fatal. The stage that finds it throws `PipelineStoppedException`; this service turns that
 *     into a failing outcome holding every finding, the Fatal included, so none is lost.
 * - A workspace pinned to another `generator_version` is the same kind of stop: an Error, then the
 *   remaining stages report their findings, and nothing is built (F3).
 * - Diagnostics below the Fatal do not stop the build: with `--fail-on warning` a build with one
 *   Warning still writes its output and then fails (F4 acceptance 3).
 * - Any other deliberate failure (a `DomainException`, such as a missing spec or output path) also
 *   ends the run as an outcome, carrying the exception beside every finding collected so far, so
 *   the front end reports both and exits with the exception's own code.
 * - Anything else is an internal fault and passes through unchanged (exit `3`).
 * - `diagnostics.ignored` is applied once, over the final list of every outcome, before `--fail-on`
 *   reads it (F4). A stale rule is reported only by a run that completed: a config that did not
 *   validate gave no rules, and a Fatal, an error or a stop before the SDK model means the checks a
 *   rule is about did not all run. `lint` never ran the target checks, so it leaves their rules be.
 * - Every path in the final diagnostics and written targets is made relative to the workspace root
 *   (ruling T2a), once, after suppression; before discovery returns, the root is the start
 *   directory.
 */
export class BuildService {
  /**
   * @param parts - the modules and services each stage runs.
   */
  constructor(private readonly parts: IBuildParts) {}

  /**
   * Runs every stage and writes each enabled, shipped target.
   *
   * @param request - the run's inputs and threshold.
   * @returns the findings, the targets written and whether the run failed.
   */
  build(request: IBuildRequest): Promise<IBuildOutcome> {
    return this.run(request, BuildStage.writeTargets);
  }

  /**
   * Runs the stages up to and including the SDK model, and writes nothing (F42 `lint`).
   *
   * @param request - the run's inputs and threshold.
   * @returns the findings and whether the run failed.
   */
  lint(request: IBuildRequest): Promise<IBuildOutcome> {
    return this.run(request, BuildStage.buildSdkModel);
  }

  /**
   * Runs the stages up to and including loading the spec, and returns the spec after
   * `openapi.transforms` (F42 `spec --transformed`).
   *
   * @param request - the run's inputs and threshold.
   * @returns the transformed document, or `null` when it cannot be produced, with the findings.
   * @throws DomainException for a deliberate failure, such as a missing spec.
   * @remarks
   * - No ignore rule is reported as stale: the SDK model and the target checks never run, so the
   *   findings a rule is about were not all looked for.
   * - A run with no document fails whatever `--fail-on` says, as a build that writes nothing does
   *   (ruling G45).
   */
  async transformSpec(request: IBuildRequest): Promise<ISpecOutcome> {
    const run = this.createRun(request, BuildStage.loadSpec);
    try {
      const sources = await this.loadSources(request, run);
      const diagnostics = this.suppress(run, false);
      const document = sources?.modelSource.spec.bundledDocument ?? null;
      const isFailing =
        document === null ||
        this.parts.diagnosticsModule.failOnPolicyService.isFailing(diagnostics, request.failOn);
      return { diagnostics, document, isFailing };
    } catch (error) {
      if (error instanceof PipelineStoppedException) {
        const { diagnostics, isFailing } = this.toStoppedOutcome(error, run);
        return { diagnostics, document: null, isFailing };
      }
      throw error;
    }
  }

  /**
   * A run's starting state: an empty collector, no ignore rules yet, and the start directory as
   * the root until discovery finds the workspace's.
   */
  private createRun(request: IBuildRequest, lastStage: BuildStage): IBuildRun {
    return {
      collector: this.parts.diagnosticsModule.createCollector(),
      suppressionRules: [],
      lastStage,
      rootDirectory: resolve(request.startDirectory).split(sep).join('/'),
    };
  }

  /**
   * Runs the stages up to `lastStage` with one collector, and converts a deliberate stop to an
   * outcome.
   */
  private async run(request: IBuildRequest, lastStage: BuildStage): Promise<IBuildOutcome> {
    const run = this.createRun(request, lastStage);
    try {
      return await this.runStages(request, run);
    } catch (error) {
      if (error instanceof PipelineStoppedException) {
        return this.toStoppedOutcome(error, run);
      }
      if (error instanceof DomainException) {
        return this.toOutcome(request, run, { ...noTargets, error }, false);
      }
      throw error;
    }
  }

  /**
   * Stages 1 to 9.
   */
  private async runStages(request: IBuildRequest, run: IBuildRun): Promise<IBuildOutcome> {
    const { collector, lastStage } = run;
    const sources = await this.loadSources(request, run);
    if (sources === null) {
      const outcome = this.toOutcome(request, run, noTargets, false);
      // A build that stops before the SDK model writes nothing: a failed build step (F42), so
      // `--fail-on never` cannot turn it into a success (ruling G45).
      return lastStage === BuildStage.writeTargets ? { ...outcome, isFailing: true } : outcome;
    }
    const model = this.parts.sdkModelBuilderService.build(sources.modelSource, collector);
    if (lastStage === BuildStage.buildSdkModel) {
      return this.toOutcome(request, run, noTargets, true);
    }
    const targetsOutcome = await this.parts.targetBuildService.buildTargets(
      {
        model,
        config: sources.modelSource.config,
        spec: sources.modelSource.spec,
        enabledTargets: sources.enabledTargets,
        targetOutputPaths: sources.workspace.targetOutputPaths,
      },
      collector,
    );
    return this.toOutcome(request, run, targetsOutcome, true);
  }

  /**
   * Stages 1 to 7: discover, load and validate the config, resolve editions, read its ignore rules,
   * load the spec, report unhonoured keys and stop on a Fatal.
   *
   * @returns the validated inputs, or `null` when the config or the spec is invalid.
   */
  private async loadSources(request: IBuildRequest, run: IBuildRun): Promise<IBuildSources | null> {
    const { collector } = run;
    const { configModule } = this.parts;
    const workspace = this.discoverWorkspace(request, run);
    const isPinMismatched = configModule.editionService.reportGeneratorVersionMismatch(
      workspace,
      this.parts.generatorVersion,
      collector,
    );
    const configDocument = configModule.configLoaderService.load(workspace.configPath, collector);
    const config = configModule.configValidationService.validate(configDocument, collector);
    const editions = this.resolveEditionsAndIgnoreRules(configDocument, config, run);
    const spec = await this.loadSpec(
      workspace,
      request,
      this.toTransformContext(config, configDocument),
      collector,
    );
    this.reportUnhonouredKeys(configDocument, config, editions, collector);
    if (request.isVerbose) {
      this.reportResolvedEditions(configDocument, config, editions, collector);
    }
    this.stopOnFatal(collector);
    if (isPinMismatched || config === null || editions === null || spec === null) {
      return null;
    }
    return {
      workspace,
      enabledTargets: this.listEnabledTargets(config),
      modelSource: this.toModelSource(spec, configDocument, config, editions),
    };
  }

  /**
   * Stage 1: discovers the workspace, and from then on reports paths relative to its root.
   */
  private discoverWorkspace(request: IBuildRequest, run: IBuildRun): IWorkspace {
    const workspace = this.parts.configModule.workspaceDiscoveryService.discover(
      request,
      run.collector,
    );
    run.rootDirectory = workspace.rootDirectory;
    return workspace;
  }

  /**
   * Gathers what applying `openapi.transforms` needs: the entries, none when the config did not
   * validate, and the config's key positions for their findings.
   */
  private toTransformContext(
    config: IStainlessConfig | null,
    configDocument: IConfigDocument,
  ): ITransformContext {
    return {
      transforms: config?.openapi?.transforms ?? [],
      configPositions: configDocument.positions,
    };
  }

  /**
   * Gathers what the SDK model is built from, including the targets that set the severity of an
   * unhonoured spec extension (F2's tiers, the same ones the config's report uses).
   */
  private toModelSource(
    spec: ISpecDocument,
    configDocument: IConfigDocument,
    config: IStainlessConfig,
    editions: IResolvedEditions,
  ): ISdkModelSource {
    const enabledTargets = this.listEnabledTargets(config);
    const generatedTargets =
      this.parts.configModule.unhonouredKeyReportService.listGeneratedTargets(
        enabledTargets,
        this.parts.shippedTargets,
      );
    return {
      spec,
      configDocument,
      config,
      editions,
      extensionScanTargets: { enabledTargets, generatedTargets },
    };
  }

  /**
   * Stages 3 and 4: resolves the editions and reads the ignore rules of a valid config.
   *
   * @returns the resolved editions, or `null` when the config is invalid and has none.
   */
  private resolveEditionsAndIgnoreRules(
    configDocument: IConfigDocument,
    config: IStainlessConfig | null,
    run: IBuildRun,
  ): IResolvedEditions | null {
    if (config === null) {
      return null;
    }
    const { editionService, diagnosticIgnoreRuleService } = this.parts.configModule;
    const editions = editionService.resolve(config, run.collector, configDocument.positions);
    run.suppressionRules.push(
      ...diagnosticIgnoreRuleService.toSuppressionRules(
        config,
        configDocument.positions,
        run.collector,
      ),
    );
    return editions;
  }

  /**
   * Stage 6, run for `--verbose` only: lists each scope's edition and its switches. Without it
   * there is no such Note, so `--fail-on note` can pass.
   */
  private reportResolvedEditions(
    configDocument: IConfigDocument,
    config: IStainlessConfig | null,
    editions: IResolvedEditions | null,
    collector: DiagnosticCollector,
  ): void {
    if (config === null || editions === null) {
      return;
    }
    this.parts.configModule.editionService.reportResolvedEditions(
      editions,
      config,
      configDocument.positions,
      collector,
    );
  }

  /**
   * Stage 5: loads every root spec, with the files its relative references reach, combines them
   * and applies `openapi.transforms` (F5). A config that did not validate has no transforms to
   * apply; its own findings already fail the run.
   *
   * @throws SpecFileNotFoundException when discovery found no spec.
   */
  private loadSpec(
    workspace: IWorkspace,
    request: IBuildRequest,
    transformContext: ITransformContext,
    collector: DiagnosticCollector,
  ): Promise<ISpecDocument | null> {
    if (workspace.specPaths.length === 0) {
      throw new SpecFileNotFoundException(workspace.rootDirectory);
    }
    return this.parts.openapiModule.specLoaderService.load(
      {
        specPaths: workspace.specPaths,
        allowRemoteRefs: request.allowRemoteRefs,
        ...transformContext,
      },
      collector,
    );
  }

  /**
   * Stage 6: reports every unhonoured key, every opt-out key at an ambiguous placement and every
   * edition switch that is on and unhonoured. It needs the
   * validated config to know which targets are generated; an invalid config is already a failing
   * run, so its keys are not reported a second time.
   *
   * @remarks
   * Both reports judge severity by the same generated targets, decided once by the unhonoured-key
   * report (R16), so a skipped target's keys and its edition switches agree (G51).
   */
  private reportUnhonouredKeys(
    configDocument: IConfigDocument,
    config: IStainlessConfig | null,
    editions: IResolvedEditions | null,
    collector: DiagnosticCollector,
  ): void {
    if (config === null || editions === null) {
      return;
    }
    const { editionService, unhonouredKeyReportService } = this.parts.configModule;
    const { shippedTargets } = this.parts;
    const enabledTargets = this.listEnabledTargets(config);
    unhonouredKeyReportService.report(configDocument, enabledTargets, shippedTargets, collector);
    editionService.reportAmbiguousPlacements(config, configDocument.positions, collector);
    editionService.reportUnhonouredSwitches(
      {
        config,
        editions,
        positions: configDocument.positions,
        generatedTargets: unhonouredKeyReportService.listGeneratedTargets(
          enabledTargets,
          shippedTargets,
        ),
      },
      collector,
    );
  }

  /**
   * The targets listed under `targets` without `skip: true` (D21), shipped or not.
   *
   * @remarks
   * - `skip` is typed, and so honoured, only on `targets.typescript` in M0: the config interfaces
   *   model exactly the keys that are honoured. Any other target's `skip` is reported by the
   *   unhonoured-key report instead, and that target has no writer to skip anyway.
   * - Key order is the YAML source order, which the parser preserves, so it is the same on every
   *   run. It decides only the wording of a finding, never what is written; targets are written in
   *   registry order.
   */
  private listEnabledTargets(config: IStainlessConfig): readonly string[] {
    const skippedTargets = config.targets?.typescript?.skip === true ? [typescriptTarget] : [];
    return Object.keys(config.targets ?? {}).filter((target) => !skippedTargets.includes(target));
  }

  /**
   * Stage 7: a Fatal recorded without a throw still stops the run before the SDK model is built.
   *
   * @throws PipelineStoppedException carrying the first Fatal.
   */
  private stopOnFatal(collector: DiagnosticCollector): void {
    const fatal = collector
      .list()
      .find((diagnostic) => diagnostic.severity === DiagnosticSeverity.fatal);
    if (fatal !== undefined) {
      throw new PipelineStoppedException(fatal);
    }
  }

  /**
   * The outcome of a run that was not stopped by a Fatal: failing at the threshold, on a failed
   * step, or on a deliberate failure.
   *
   * @param isRunComplete - whether every stage up to the run's last one ran.
   */
  private toOutcome(
    request: IBuildRequest,
    run: IBuildRun,
    targetsOutcome: ITargetsOutcome,
    isRunComplete: boolean,
  ): IBuildOutcome {
    const diagnostics = this.suppress(run, isRunComplete && targetsOutcome.error === null);
    const isFailing =
      this.parts.diagnosticsModule.failOnPolicyService.isFailing(diagnostics, request.failOn) ||
      targetsOutcome.failedTargets.length > 0 ||
      targetsOutcome.error !== null;
    const writtenTargets = this.parts.workspaceRelativePathService.toRelativeWrittenTargets(
      targetsOutcome.writtenTargets,
      run.rootDirectory,
    );
    return { diagnostics, ...targetsOutcome, writtenTargets, isFailing };
  }

  /**
   * The outcome of a run a Fatal stopped: always failing, with nothing written.
   *
   * @remarks
   * Some stages record the Fatal in the collector before throwing and some (discovery) do not, so it
   * is added only when it is not already there. The Fatal is a diagnostic, not an `error`: the
   * exit code is `1`, the same as any failing run.
   */
  private toStoppedOutcome(stop: PipelineStoppedException, run: IBuildRun): IBuildOutcome {
    if (!run.collector.list().includes(stop.diagnostic)) {
      run.collector.add(stop.diagnostic);
    }
    return { diagnostics: this.suppress(run, false), ...noTargets, isFailing: true };
  }

  /**
   * Applies the `diagnostics.ignored` rules to the run's final list (F4), then makes its paths
   * relative to the workspace root (ruling T2a). A Fatal is never removed.
   *
   * @param reportsUnused - whether a rule that matched nothing is reported as stale.
   */
  private suppress(run: IBuildRun, reportsUnused: boolean): IDiagnostic[] {
    const diagnostics = this.parts.diagnosticsModule.diagnosticSuppressionService.apply(
      run.collector.list(),
      run.suppressionRules,
      {
        reportsUnused,
        unreachedCodes: run.lastStage === BuildStage.buildSdkModel ? targetCheckCodes : [],
      },
    );
    return this.parts.workspaceRelativePathService.toRelativeDiagnostics(
      diagnostics,
      run.rootDirectory,
    );
  }
}
