import { cpSync, existsSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';

import { bundleTargetLayouts } from '../constants/monitor-bundle.constant.js';
import type { MonitorBundleTarget } from '../enums/monitor-bundle-target.enum.js';
import type { IApiModelLoader } from '../interfaces/i-api-model-loader.js';
import type { ICheckFileLoad } from '../interfaces/i-check-file-load.js';
import type { ILoadedCheck } from '../interfaces/i-loaded-check.js';
import type { IMonitorBuildSource } from '../interfaces/i-monitor-build-source.js';
import type { IMonitorBundleOutcome } from '../interfaces/i-monitor-bundle-outcome.js';
import type { IMonitorBundlePlan } from '../interfaces/i-monitor-bundle-plan.js';
import type { IMonitorBundleRequest } from '../interfaces/i-monitor-bundle-request.js';
import type { IMonitorBundleSummary } from '../interfaces/i-monitor-bundle-summary.js';
import type { IPreflightScope } from '../interfaces/i-preflight-scope.js';
import type { CheckFileDiagnosticService } from './check-file-diagnostic.service.js';
import type { CheckFileLoaderService } from './check-file-loader.service.js';
import { CheckFileWriterService } from './check-file-writer.service.js';
import { CheckPreflightService } from './check-preflight.service.js';
import type { MonitorBundlePlanService } from './monitor-bundle-plan.service.js';

/** The step scripts a Workers bundle refuses. */
const scriptPhases = ['before', 'after'] as const;

/** Bytes in a mebibyte, for the size refusal's text. */
const mebibyte = 1024 * 1024;

/**
 * Writes a deployable bundle of a check directory for a serverless runner (F48, M16 design §6, appendix §B.1):
 * `stainlex monitor bundle`.
 *
 * @remarks
 * Every refusal is decided before anything is written: a check-file Error, a script on Workers, an SDK model a check
 * needs but that cannot be built, a bundle over the runner's size limit, or an output directory that is not absent or
 * empty. Then the text files go through `CheckFileWriterService.writeAll`, which never overwrites a file, and the
 * runtime and the Lambda layer are copied with `cpSync`, which never overwrites either. No environment is read: every
 * secret stays the `{{env.NAME}}` reference the check files hold.
 */
export class MonitorBundleService {
  private readonly checkPreflightService: CheckPreflightService;

  /**
   * @param checkFileLoaderService - loads and validates the check directory, as `monitor run` does.
   * @param monitorBundlePlanService - decides what the bundle holds.
   * @param apiModelLoader - builds the SDK model, when a check needs it.
   * @param checkFileDiagnosticService - locates a refused script in its check file.
   */
  constructor(
    private readonly checkFileLoaderService: CheckFileLoaderService,
    private readonly monitorBundlePlanService: MonitorBundlePlanService,
    private readonly apiModelLoader: IApiModelLoader,
    private readonly checkFileDiagnosticService: CheckFileDiagnosticService,
  ) {
    this.checkPreflightService = new CheckPreflightService(checkFileDiagnosticService);
  }

  /**
   * Bundles a check directory.
   *
   * @param request - the target, the check directory, the output directory, the build source, the runtimes and the
   *   seeded Deno.
   * @returns the paths written under the output directory (copied directories as one path each), every diagnostic
   *   and the summary; a refused bundle writes nothing and has no summary. The load's warnings are always included.
   */
  async bundle(request: IMonitorBundleRequest): Promise<IMonitorBundleOutcome> {
    const load = this.checkFileLoaderService.load(request.checkDirectory);
    const isLoadFailing = load.diagnostics.some(
      ({ severity }) => severity === DiagnosticSeverity.error,
    );
    const scriptRefusals = isLoadFailing ? [] : this.findScriptRefusals(request.target, load);
    if (isLoadFailing || scriptRefusals.length > 0) {
      return this.refuse([...load.diagnostics, ...scriptRefusals]);
    }
    const isApiModelNeeded = this.isApiModelNeeded(load);
    const apiModel = isApiModelNeeded ? await this.apiModelLoader.load(request.buildSource) : null;
    if (isApiModelNeeded && apiModel === null) {
      return this.refuse([...load.diagnostics, this.toApiModelUnavailable(request.buildSource)]);
    }
    const plan = this.monitorBundlePlanService.plan(request, load, apiModel);
    const planRefusals = [
      ...this.findSizeRefusal(plan.summary),
      ...this.findOccupiedOutput(request.outputDirectory),
    ];
    if (planRefusals.length > 0) {
      return this.refuse([...load.diagnostics, ...planRefusals]);
    }
    return this.write(request.outputDirectory, plan, load.diagnostics);
  }

  /**
   * Writes the planned text files exclusively, then copies the runtime and the layer.
   *
   * @param outputDirectory - the absent or empty output directory.
   * @param plan - what to write.
   * @param loadDiagnostics - the load's diagnostics, all below Error.
   * @returns the outcome; a file that appeared mid-write stops the copies (`Monitor/ImportTargetExists`).
   */
  private write(
    outputDirectory: string,
    plan: IMonitorBundlePlan,
    loadDiagnostics: readonly IDiagnostic[],
  ): IMonitorBundleOutcome {
    const root = outputDirectory.replace(/[\\/]+$/, '');
    const written = new CheckFileWriterService(outputDirectory).writeAll(plan.files, false);
    if (!written.isFailing) {
      for (const copy of plan.copies) {
        cpSync(copy.source, resolve(outputDirectory, copy.path), {
          recursive: true,
          errorOnExist: true,
          force: false,
        });
      }
    }
    const copiedPaths = written.isFailing ? [] : plan.copies.map(({ path }) => path);
    const toOutputPath = (path: string): string => `${root}/${path}`;
    return {
      plannedPaths: [...plan.files.map(({ path }) => path), ...plan.copies.map(({ path }) => path)]
        .sort()
        .map(toOutputPath),
      writtenPaths: [...written.writtenPaths, ...copiedPaths].sort().map(toOutputPath),
      diagnostics: [...loadDiagnostics, ...written.diagnostics],
      isFailing: written.isFailing,
      summary: written.isFailing ? null : plan.summary,
    };
  }

  /**
   * @returns one `Monitor/BundleScriptUnsupported` per script when the target runs none; empty otherwise.
   */
  private findScriptRefusals(target: MonitorBundleTarget, load: ICheckFileLoad): IDiagnostic[] {
    return bundleTargetLayouts[target].areScriptsSupported
      ? []
      : load.checks.flatMap((check) => this.refuseScripts(target, check));
  }

  /** One `Monitor/BundleScriptUnsupported` per `before` or `after` script of a check, located at the script. */
  private refuseScripts(target: MonitorBundleTarget, check: ILoadedCheck): IDiagnostic[] {
    return check.steps.flatMap((step) =>
      scriptPhases
        .filter((phase) => step.config.scripts?.[phase] !== undefined)
        .map((phase) =>
          this.checkFileDiagnosticService.build(
            'Monitor/BundleScriptUnsupported',
            DiagnosticSeverity.error,
            `${check.path}: step ${step.index} ("${step.label}") has a ${phase} script, which ${target} cannot run: it has no Deno. Remove the script, or bundle the check for aws-lambda.`,
            this.checkFileDiagnosticService.locate(check.path, check.positions, [
              'steps',
              String(step.index - 1),
              'scripts',
              phase,
            ]),
          ),
        ),
    );
  }

  /**
   * Whether any check needs the SDK model in its own environment (`CheckPreflightService.requiresApiModel`): a `call`,
   * a `matchesSchema`, or a base URL the environments file does not give. The bundle bakes no environment.
   */
  private isApiModelNeeded(load: ICheckFileLoad): boolean {
    const scope: IPreflightScope = {
      environment: {},
      environmentName: null,
      environmentsFile: load.environments,
      apiModel: null,
    };
    return load.checks.some((check) => this.checkPreflightService.requiresApiModel(check, scope));
  }

  /** `Monitor/BundleTooLarge` when the bundle is over its runner's limit. */
  private findSizeRefusal(summary: IMonitorBundleSummary): IDiagnostic[] {
    const layout = bundleTargetLayouts[summary.target];
    if (summary.unzippedBytes <= layout.sizeLimitBytes) {
      return [];
    }
    const size = (summary.unzippedBytes / mebibyte).toFixed(1);
    return [
      this.toError(
        'Monitor/BundleTooLarge',
        `The ${summary.target} bundle would be ${size} MiB, over the limit of ${layout.sizeLimitText}. Split the checks across several bundles.`,
      ),
    ];
  }

  /** `Monitor/ImportTargetExists` when the output path is a file or a directory that is not empty. */
  private findOccupiedOutput(outputDirectory: string): IDiagnostic[] {
    const isOccupied =
      existsSync(outputDirectory) &&
      (!statSync(outputDirectory).isDirectory() || readdirSync(outputDirectory).length > 0);
    return isOccupied
      ? [
          this.toError(
            'Monitor/ImportTargetExists',
            `${outputDirectory} is not an empty directory, and monitor bundle writes only into an absent or empty one. Delete it or choose another with --out.`,
          ),
        ]
      : [];
  }

  /** `Monitor/ApiModelUnavailable`: a check needs the SDK model and it could not be built. */
  private toApiModelUnavailable(buildSource: IMonitorBuildSource): IDiagnostic {
    return this.toError(
      'Monitor/ApiModelUnavailable',
      `A check needs the SDK model (a call step, a matchesSchema assertion or a base URL from the spec), and it could not be built from ${buildSource.startDirectory}, so nothing was bundled. Fix the config or spec errors reported above.`,
    );
  }

  /** A refused bundle: nothing planned or written. */
  private refuse(diagnostics: readonly IDiagnostic[]): IMonitorBundleOutcome {
    return { plannedPaths: [], writtenPaths: [], diagnostics, isFailing: true, summary: null };
  }

  /** An Error with no location. */
  private toError(code: string, message: string): IDiagnostic {
    return {
      code,
      severity: DiagnosticSeverity.error,
      message,
      location: { spec: null, config: null, surface: null },
      target: null,
      fix: null,
    };
  }
}
