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
  PipelineStoppedException,
} from '@stainlex/diagnostics';
import type { ISpecDocument } from '@stainlex/openapi';
import { typescriptTarget } from '@stainlex/target-typescript';

import { BuildStage } from '../enums/build-stage.enum.js';
import { MultipleSpecsNotYetSupportedException } from '../exceptions/multiple-specs-not-yet-supported.exception.js';
import { SpecFileNotFoundException } from '../exceptions/spec-file-not-found.exception.js';
import type { IBuildOutcome } from '../interfaces/i-build-outcome.js';
import type { IBuildParts } from '../interfaces/i-build-parts.js';
import type { IBuildRequest } from '../interfaces/i-build-request.js';
import type { IBuildSources } from '../interfaces/i-build-sources.js';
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
 * - Diagnostics below the Fatal do not stop the build: with `--fail-on warning` a build with one
 *   Warning still writes its output and then fails (F4 acceptance 3).
 * - Any other deliberate failure (a `DomainException`, such as a missing spec or output path) also
 *   ends the run as an outcome, carrying the exception beside every finding collected so far, so
 *   the front end reports both and exits with the exception's own code.
 * - Anything else is an internal fault and passes through unchanged (exit `3`).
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
   * Runs the stages up to `lastStage` with one collector, and converts a deliberate stop to an
   * outcome.
   */
  private async run(request: IBuildRequest, lastStage: BuildStage): Promise<IBuildOutcome> {
    const collector = this.parts.diagnosticsModule.createCollector();
    try {
      return await this.runStages(request, lastStage, collector);
    } catch (error) {
      if (error instanceof PipelineStoppedException) {
        return this.toStoppedOutcome(error, collector);
      }
      if (error instanceof DomainException) {
        return this.toOutcome(request, collector, { ...noTargets, error });
      }
      throw error;
    }
  }

  /**
   * Stages 1 to 9.
   */
  private async runStages(
    request: IBuildRequest,
    lastStage: BuildStage,
    collector: DiagnosticCollector,
  ): Promise<IBuildOutcome> {
    const sources = this.loadSources(request, collector);
    if (sources === null) {
      const outcome = this.toOutcome(request, collector, noTargets);
      // A build that stops before the SDK model writes nothing: a failed build step (F42), so
      // `--fail-on never` cannot turn it into a success (ruling G45).
      return lastStage === BuildStage.writeTargets ? { ...outcome, isFailing: true } : outcome;
    }
    const model = this.parts.sdkModelBuilderService.build(sources.modelSource, collector);
    if (lastStage === BuildStage.buildSdkModel) {
      return this.toOutcome(request, collector, noTargets);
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
    return this.toOutcome(request, collector, targetsOutcome);
  }

  /**
   * Stages 1 to 7: discover, load and validate the config, resolve editions, load the spec, report
   * unhonoured keys and stop on a Fatal.
   *
   * @returns the validated inputs, or `null` when the config or the spec is invalid.
   */
  private loadSources(
    request: IBuildRequest,
    collector: DiagnosticCollector,
  ): IBuildSources | null {
    const { configModule } = this.parts;
    const workspace = configModule.workspaceDiscoveryService.discover(
      request.startDirectory,
      request.configOverride,
      request.specOverrides,
    );
    const configDocument = configModule.configLoaderService.load(workspace.configPath);
    const config = configModule.configValidationService.validate(configDocument, collector);
    const editions =
      config === null
        ? null
        : configModule.editionService.resolve(config, collector, configDocument.positions);
    const spec = this.loadSpec(workspace, collector);
    this.reportUnhonouredKeys(configDocument, config, editions, collector);
    this.stopOnFatal(collector);
    if (config === null || spec === null) {
      return null;
    }
    return {
      workspace,
      enabledTargets: this.listEnabledTargets(config),
      modelSource: { spec, configDocument, config },
    };
  }

  /**
   * Stage 5: loads the one spec M0 supports.
   *
   * @throws SpecFileNotFoundException when discovery found no spec.
   * @throws MultipleSpecsNotYetSupportedException when several were given.
   */
  private loadSpec(workspace: IWorkspace, collector: DiagnosticCollector): ISpecDocument | null {
    const [specPath, ...otherSpecPaths] = workspace.specPaths;
    if (specPath === undefined) {
      throw new SpecFileNotFoundException(workspace.rootDirectory);
    }
    if (otherSpecPaths.length > 0) {
      throw new MultipleSpecsNotYetSupportedException(workspace.specPaths);
    }
    return this.parts.openapiModule.specLoaderService.load(specPath, collector);
  }

  /**
   * Stage 6: reports every unhonoured key and every edition switch that is on. It needs the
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
   */
  private toOutcome(
    request: IBuildRequest,
    collector: DiagnosticCollector,
    targetsOutcome: ITargetsOutcome,
  ): IBuildOutcome {
    const diagnostics = collector.list();
    const isFailing =
      this.parts.diagnosticsModule.failOnPolicyService.isFailing(diagnostics, request.failOn) ||
      targetsOutcome.failedTargets.length > 0 ||
      targetsOutcome.error !== null;
    return { diagnostics, ...targetsOutcome, isFailing };
  }

  /**
   * The outcome of a run a Fatal stopped: always failing, with nothing written.
   *
   * @remarks
   * Some stages record the Fatal in the collector before throwing and some (discovery) do not, so it
   * is added only when it is not already there. The Fatal is a diagnostic, not an `error`: the
   * exit code is `1`, the same as any failing run.
   */
  private toStoppedOutcome(
    stop: PipelineStoppedException,
    collector: DiagnosticCollector,
  ): IBuildOutcome {
    if (!collector.list().includes(stop.diagnostic)) {
      collector.add(stop.diagnostic);
    }
    return { diagnostics: collector.list(), ...noTargets, isFailing: true };
  }
}
