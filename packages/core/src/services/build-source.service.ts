import { join } from 'node:path';

import {
  type IConfigDocument,
  type IResolvedEditions,
  type ISkippableTargetConfig,
  type IStainlessConfig,
  type IWorkspace,
  SpecFileNotFoundException,
  toPosixPath,
} from '@stainlex/config';
import {
  DiagnosticSeverity,
  type DiagnosticCollector,
  PipelineStoppedException,
} from '@stainlex/diagnostics';
import type { ISpecDocument, ITransformContext } from '@stainlex/openapi';
import type { ISdkModelSource } from '@stainlex/sdk-model';

import type { IBuildRequest } from '../interfaces/i-build-request.js';
import type { IBuildRun } from '../interfaces/i-build-run.js';
import type { IBuildSourceParts } from '../interfaces/i-build-source-parts.js';
import type { IBuildSources } from '../interfaces/i-build-sources.js';

/**
 * Runs the stages before the SDK model, 1 to 7 of `BuildStage`, for `BuildService`: discover
 * the workspace, load and validate the config, resolve its editions and ignore rules, load the
 * spec, report unhonoured keys, and stop on a Fatal.
 */
export class BuildSourceService {
  /**
   * @param parts - the config and openapi modules and the run's path and input services.
   */
  constructor(private readonly parts: IBuildSourceParts) {}

  /**
   * Stages 1 to 7: discover, load and validate the config, resolve editions, read its ignore rules,
   * load the spec, report unhonoured keys and stop on a Fatal.
   *
   * @param request - the run's inputs.
   * @param run - the run's state, which receives the findings, the path scope, the ignore rules
   *   and the files read.
   * @returns the validated inputs, or `null` when the config or the spec is invalid.
   * @throws PipelineStoppedException when a stage records a Fatal.
   */
  async loadSources(request: IBuildRequest, run: IBuildRun): Promise<IBuildSources | null> {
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
      run,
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
      workspace: this.redirectOutputPaths(workspace, request, config),
      enabledTargets: this.listEnabledTargets(config),
      modelSource: this.toModelSource(spec, configDocument, config, editions),
    };
  }

  /**
   * Points every enabled target at its own directory under the request's scratch output root, when
   * it has one, so the run never writes a workspace output path.
   *
   * @returns the workspace, with its output paths replaced when the request has a scratch root.
   */
  private redirectOutputPaths(
    workspace: IWorkspace,
    request: IBuildRequest,
    config: IStainlessConfig,
  ): IWorkspace {
    const { scratchOutputRoot } = request;
    if (scratchOutputRoot === undefined) {
      return workspace;
    }
    return {
      ...workspace,
      targetOutputPaths: this.listEnabledTargets(config).map((target) => ({
        target,
        outputPath: toPosixPath(join(scratchOutputRoot, target)),
      })),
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
    run.pathScope = this.parts.workspaceRelativePathService.createWorkspaceScope(workspace);
    this.parts.buildInputService.recordWorkspace(workspace, run);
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
      reservedTypeNames: this.listReservedTypeNames(generatedTargets),
    };
  }

  /**
   * The type names the generated targets' writers reserve, sorted and without repeats: `lint` and
   * `build` both read them here, so they name nested types alike (D46, D52).
   */
  private listReservedTypeNames(generatedTargets: readonly string[]): readonly string[] {
    return [
      ...new Set(
        generatedTargets.flatMap(
          (target) => this.parts.reservedTypeNamesByTarget.get(target) ?? [],
        ),
      ),
    ].sort();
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
   * apply; its own findings already fail the run. Every local file the loader tries to read joins
   * the run's inputs as it goes, and once the load returns, they are complete.
   *
   * @throws SpecFileNotFoundException when discovery found no spec.
   */
  private async loadSpec(
    workspace: IWorkspace,
    request: IBuildRequest,
    transformContext: ITransformContext,
    run: IBuildRun,
  ): Promise<ISpecDocument | null> {
    if (workspace.specPaths.length === 0) {
      throw new SpecFileNotFoundException(workspace.rootDirectory);
    }
    const spec = await this.parts.openapiModule.specLoaderService.load(
      {
        specPaths: workspace.specPaths,
        allowRemoteRefs: request.allowRemoteRefs,
        readPaths: run.inputPaths,
        ...transformContext,
      },
      run.collector,
    );
    run.areInputPathsComplete = true;
    return spec;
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
   * - `skip` is honoured on every target name, so a skipped target is not built and raises no
   *   target finding; its keys are still schema-checked.
   * - Key order is the YAML source order, which the parser preserves, so it is the same on every
   *   run. It decides only the wording of a finding, never what is written; targets are written in
   *   registry order.
   */
  private listEnabledTargets(config: IStainlessConfig): readonly string[] {
    // `Object.entries` types an interface's values as `any`; every value is a skippable block.
    const targetBlocks = Object.entries(config.targets ?? {}) as Array<
      [string, ISkippableTargetConfig | undefined]
    >;
    return targetBlocks
      .filter(([, targetConfig]) => targetConfig?.skip !== true)
      .map(([target]) => target);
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
}
