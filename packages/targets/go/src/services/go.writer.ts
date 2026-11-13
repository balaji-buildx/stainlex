import type { ISdkModel } from '@stainlex/sdk-model';
import {
  buildSourceFileHeader,
  type ILanguageProfile,
  type IOutputFile,
  type ITargetCheckCommand,
  type ITargetInspection,
  type ITargetWriter,
  type ITargetWriterContext,
  type IToolCommand,
  TargetReleaseState,
} from '@stainlex/writer-kit';

import { goCommentMarker, goTarget } from '../constants/go-target.constant.js';
import { listWrittenResources } from '../constants/go-written-scope.constant.js';
import type { IGoSdkContext } from '../interfaces/i-go-sdk-context.js';
import type { IGoWriterParts } from '../interfaces/i-go-writer-parts.js';

/**
 * The Go target writer, v2 surface only (F23, M4 task 326): the walking skeleton. The v1 surface is
 * selected by default (M5b task 444) and refused as a shape until its writer lands.
 *
 * @remarks
 * - It writes `go.mod`, `internal/version.go`, `aliases.go`, one file per top-level resource, and
 *   the runtime: the fixed v2 runtime unchanged and the bannered templates filled for the SDK.
 * - Its source is gofmt-canonical as written: no formatter runs (the gofmt check in the specs
 *   proves it, task 322).
 * - `inspect` refuses every shape it does not write (`Unsupported/NotYetWritten`) and warns of every
 *   client behaviour it leaves out (`Unsupported/BehaviourNotWritten`), so nothing is dropped
 *   silently (P1).
 * - It has no check commands yet: a build needs no Go toolchain, so a TypeScript build or
 *   conformance run of a config that also enables `go` never needs Go installed. The gofmt and
 *   compile checks are the specs' and the conformance driver's.
 * - It reserves no type names: no observed Go output qualifies a global inside a nested type
 *   (UNCONFIRMED), so it leaves the other targets' nested names unchanged.
 */
export class GoWriter implements ITargetWriter {
  readonly target = goTarget;

  /**
   * A walking skeleton: built only by a run that names `go`, such as `stainlex conformance --target
   * go`; any other run keeps the behaviour of a target with no writer (ON-22).
   */
  readonly releaseState = TargetReleaseState.preview;

  readonly reservedTypeNames: readonly string[] = [];

  readonly checkCommands: readonly ITargetCheckCommand[] = [];

  /** The skeleton writes no README, so there are no README code blocks to check. */
  readonly readmeCheckCommand: IToolCommand | null = null;

  /**
   * @param parts - the writer's services and its language profile.
   */
  constructor(private readonly parts: IGoWriterParts) {}

  /** {@inheritDoc ITargetWriter.languageProfile} */
  get languageProfile(): ILanguageProfile {
    return this.parts.goLanguageProfile;
  }

  /** {@inheritDoc ITargetWriter.inspect} */
  inspect(model: ISdkModel): ITargetInspection {
    return {
      shapes: this.parts.goShapeFinderService.listShapes(model),
      warnings: this.parts.goBehaviourWarningService.listWarnings(model),
    };
  }

  /**
   * {@inheritDoc ITargetWriter.write}
   *
   * @throws UnwritableSdkModelException when the package name or the module path is missing, which
   *   `inspect` reports first.
   */
  async write(model: ISdkModel, context: ITargetWriterContext): Promise<readonly IOutputFile[]> {
    const sdk = this.buildSdkContext(model, context.generatorVersion);
    const { goClientFileService, goResourceFileService, goRuntimeFilesService } = this.parts;
    return Promise.resolve([
      goClientFileService.buildGoModFile(sdk),
      goClientFileService.buildVersionFile(sdk),
      goClientFileService.buildAliasesFile(sdk),
      ...listWrittenResources(model.resources).map((resource) =>
        goResourceFileService.buildFile(resource, sdk),
      ),
      ...goRuntimeFilesService.listFiles(sdk, goClientFileService.buildSlots(sdk)),
    ]);
  }

  /**
   * {@inheritDoc ITargetWriter.buildCheckConfigFiles}
   *
   * @remarks
   * Go: none, because the skeleton has no check commands.
   */
  buildCheckConfigFiles(): readonly IOutputFile[] {
    return [];
  }

  /**
   * Resolves what every file of the SDK is written from.
   *
   * @param model - the SDK model.
   * @param generatorVersion - the stainlex version, for the file header.
   * @returns the context.
   * @throws UnwritableSdkModelException when the package name or the module path is missing.
   */
  buildSdkContext(model: ISdkModel, generatorVersion: string): IGoSdkContext {
    return {
      model,
      ...this.parts.modulePathService.requireModuleIdentity(model.goTarget),
      namingContext: this.parts.surfaceSelectionService.resolveNamingContext(model),
      header: buildSourceFileHeader(model.client.fileHeader, generatorVersion, goCommentMarker),
    };
  }
}
