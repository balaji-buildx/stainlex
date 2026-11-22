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
import { GoSurface } from '../enums/go-surface.enum.js';
import type { IGoSdkContext } from '../interfaces/i-go-sdk-context.js';
import type { IGoWriterParts } from '../interfaces/i-go-writer-parts.js';

/**
 * The Go target writer (F23, M4 task 326): the walking skeleton. The v1 surface is selected by
 * default (M5b task 444) and written: its types and params (task 454), its services and client
 * (task 455).
 *
 * @remarks
 * - It writes `go.mod`, `internal/version.go`, `aliases.go`, one file per top-level resource (on v2
 *   with `shared/constant/constants.go` after them, task 448), and
 *   the runtime: the fixed runtime of the surface unchanged and the bannered templates filled for
 *   the SDK. On v1 each resource file holds its service, its methods, then its types and params,
 *   and `shared/union.go` follows them when a union has a primitive variant.
 * - Its source is gofmt-canonical as written: no formatter runs (the gofmt check in the specs
 *   proves it, task 322).
 * - `inspect` refuses every shape it does not write (`Unsupported/NotYetWritten`) and warns of every
 *   client behaviour it leaves out (`Unsupported/BehaviourNotWritten`), so nothing is dropped
 *   silently (P1). On v1 it also lists `Go/NameNotAllowed` for an enum value no pin names; core
 *   raises it as a Note beside the refused shape (task 417).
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
      warnings: [
        ...this.parts.goBehaviourWarningService.listWarnings(model),
        ...this.parts.goBehaviourWarningService.listNameNotes(model),
      ],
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
    const { goClientFileService, goRuntimeFilesService, sharedFileService } = this.parts;
    const isV2 = sdk.namingContext.surface === GoSurface.v2;
    const sharedAliases = isV2 ? sharedFileService.listAliasDeclarations(sdk) : [];
    const sharedFile = isV2 ? sharedFileService.buildFile(sdk) : null;
    const paginationFile = this.parts.paginationFileService.buildFile(sdk);
    const typeFiles =
      sdk.namingContext.surface === GoSurface.v1
        ? this.parts.v1ResourceFileService.listFiles(sdk)
        : this.listV2TypeFiles(sdk);
    return Promise.resolve([
      goClientFileService.buildGoModFile(sdk),
      goClientFileService.buildVersionFile(sdk),
      goClientFileService.buildAliasesFile(sdk, sharedAliases),
      ...typeFiles,
      ...(sharedFile === null ? [] : [sharedFile]),
      ...(paginationFile === null ? [] : [paginationFile]),
      ...goRuntimeFilesService.listOptionalFiles(
        sdk,
        goClientFileService.listOptionalFilePaths(sdk),
        goClientFileService.buildOptionalSlots(sdk),
      ),
      ...goRuntimeFilesService.listFiles(sdk, goClientFileService.buildSlots(sdk)),
    ]);
  }

  /**
   * The v2 type files: one per written resource, then `shared/constant/constants.go`, which every
   * v2 SDK ships (H:shared/constant/constants.go@8dd4897), holding each constant once.
   *
   * @param sdk - the SDK.
   * @returns the files.
   */
  private listV2TypeFiles(sdk: IGoSdkContext): IOutputFile[] {
    const { goResourceFileService, constantFileService } = this.parts;
    return [
      ...listWrittenResources(sdk.model.resources).map((resource) =>
        goResourceFileService.buildFile(resource, sdk),
      ),
      constantFileService.buildFile(constantFileService.listConstants(sdk), sdk),
    ];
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
