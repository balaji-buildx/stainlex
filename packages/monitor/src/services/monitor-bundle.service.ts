import { closeSync, cpSync, existsSync, openSync, readdirSync, readSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';

import {
  bundleRefusedWarningCodes,
  bundleTargetLayouts,
  lambdaLayerPaths,
  linuxX64ElfHeader,
} from '../constants/monitor-bundle.constant.js';
import type { MonitorBundleTarget } from '../enums/monitor-bundle-target.enum.js';
import type { IApiModelLoader } from '../interfaces/i-api-model-loader.js';
import type { ICheckFileLoad } from '../interfaces/i-check-file-load.js';
import type { ILoadedCheck } from '../interfaces/i-loaded-check.js';
import type { IMonitorApiModel } from '../interfaces/i-monitor-api-model.js';
import type { IMonitorBuildSource } from '../interfaces/i-monitor-build-source.js';
import type { IMonitorBundleOutcome } from '../interfaces/i-monitor-bundle-outcome.js';
import type { IMonitorBundlePlan } from '../interfaces/i-monitor-bundle-plan.js';
import type { IMonitorBundleRequest } from '../interfaces/i-monitor-bundle-request.js';
import type { IMonitorBundleSummary } from '../interfaces/i-monitor-bundle-summary.js';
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
 * Every refusal is decided before anything is written: a check-file Error or a literal secret (a Warning the bundle
 * raises to an Error), a script on Workers, a Lambda layer Deno that is not a Linux x86-64 executable, an SDK model a
 * `call` or `matchesSchema` needs but that cannot be built, a bundle over the runner's size limit, or an output
 * directory that is not absent or empty. Then the text files go through `CheckFileWriterService.writeAll`, which
 * never overwrites a file, and the runtime and the Lambda layer are copied with `cpSync`, which never overwrites
 * either. No environment is read: every secret stays the `{{env.NAME}}` reference the check files hold. The SDK model
 * is read whatever environment the deploy names: a `call` or `matchesSchema` needs it, and a check that reads a base
 * URL gets it when it can be built.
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
    const loadDiagnostics = load.diagnostics.map((diagnostic) => this.toBundleSeverity(diagnostic));
    const isLoadFailing = loadDiagnostics.some(
      ({ severity }) => severity === DiagnosticSeverity.error,
    );
    const scriptRefusals = isLoadFailing ? [] : this.findScriptRefusals(request.target, load);
    if (isLoadFailing || scriptRefusals.length > 0) {
      return this.refuse([...loadDiagnostics, ...scriptRefusals]);
    }
    const apiModel = await this.readApiModel(load, request.buildSource);
    if (apiModel === null && this.isApiModelRequired(load)) {
      return this.refuse([...loadDiagnostics, this.toApiModelUnavailable(request.buildSource)]);
    }
    const plan = this.monitorBundlePlanService.plan(request, load, apiModel);
    const planRefusals = [
      ...this.findDenoRefusal(plan),
      ...this.findSizeRefusal(plan.summary),
      ...this.findOccupiedOutput(request.outputDirectory),
    ];
    if (planRefusals.length > 0) {
      return this.refuse([...loadDiagnostics, ...planRefusals]);
    }
    return this.write(request.outputDirectory, plan, loadDiagnostics);
  }

  /**
   * Builds the SDK model when any check reads it, whatever environment the deploy names.
   *
   * @param load - the loaded checks.
   * @param buildSource - where the model comes from.
   * @returns the model, or `null` when no check reads it or it cannot be built.
   */
  private async readApiModel(
    load: ICheckFileLoad,
    buildSource: IMonitorBuildSource,
  ): Promise<IMonitorApiModel | null> {
    const isRead = this.isApiModelRequired(load) || this.isBaseUrlRead(load);
    return isRead ? this.apiModelLoader.load(buildSource) : null;
  }

  /** Whether any check has a `call` step or a `matchesSchema` assertion, which read the model in every environment. */
  private isApiModelRequired(load: ICheckFileLoad): boolean {
    return load.checks.some((check) => this.checkPreflightService.readsApiModel(check));
  }

  /**
   * Whether any check reads a base URL, which an environment without one takes from the spec. The bundle bakes no
   * environment, so the model is carried whatever environment the deploy names.
   */
  private isBaseUrlRead(load: ICheckFileLoad): boolean {
    return load.checks.some((check) => this.checkPreflightService.readsBaseUrl(check));
  }

  /**
   * Raises a Warning `monitor bundle` refuses to an Error (`bundleRefusedWarningCodes`): a literal secret never reaches
   * a deploy artefact. The catalogue severity, and `monitor run`'s, stay Warning.
   *
   * @param diagnostic - one of the load's diagnostics.
   * @returns it unchanged, or as an Error saying the bundle refuses it.
   */
  private toBundleSeverity(diagnostic: IDiagnostic): IDiagnostic {
    return bundleRefusedWarningCodes.includes(diagnostic.code)
      ? {
          ...diagnostic,
          severity: DiagnosticSeverity.error,
          message: `${diagnostic.message} monitor bundle refuses it: a deploy artefact never holds a literal secret.`,
        }
      : diagnostic;
  }

  /**
   * `Monitor/BundleScriptUnsupported` when the Lambda layer's Deno is not a Linux x86-64 executable, which the
   * `x86_64` function runs (M16 ruling 2026-12-12). The seeded Deno is the build machine's own, so a bundle built on
   * Windows or macOS would ship a binary Lambda cannot start.
   */
  private findDenoRefusal(plan: IMonitorBundlePlan): IDiagnostic[] {
    const deno = plan.copies.find(({ path }) => path === lambdaLayerPaths.denoBinary);
    if (deno === undefined || this.isLinuxX64Executable(deno.source)) {
      return [];
    }
    return [
      this.toError(
        'Monitor/BundleScriptUnsupported',
        `The Deno at ${deno.source} is not a Linux x86-64 executable, and the aws-lambda layer runs the checks' scripts on Linux x86-64. Build the bundle on Linux x64 (for example in CI), or point STAINLEX_TOOLCHAIN_DENO at a Linux x64 Deno.`,
      ),
    ];
  }

  /** Whether a file starts with the ELF header of a 64-bit little-endian x86-64 executable. */
  private isLinuxX64Executable(path: string): boolean {
    const header = new Uint8Array(linuxX64ElfHeader.length);
    const descriptor = openSync(path, 'r');
    try {
      readSync(descriptor, header, 0, header.length, 0);
    } finally {
      closeSync(descriptor);
    }
    const machine = new DataView(header.buffer).getUint16(linuxX64ElfHeader.machineOffset, true);
    return (
      linuxX64ElfHeader.identity.every((byte, index) => header[index] === byte) &&
      machine === linuxX64ElfHeader.machine
    );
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
      `A check needs the SDK model (a call step or a matchesSchema assertion), and it could not be built from ${buildSource.startDirectory}, so nothing was bundled. Fix the config or spec errors reported above.`,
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
