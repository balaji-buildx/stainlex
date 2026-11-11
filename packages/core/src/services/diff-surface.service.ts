import { join } from 'node:path';

import { DiagnosticSeverity } from '@stainlex/diagnostics';
import {
  CompatibilityVerdict,
  type IBaselineCheckRequest,
  type IBaselineCompileOutcome,
  type IClassifiedSurfaceChange,
  type ISurfaceChange,
  type ISurfaceReader,
  SurfaceChangeKind,
  SurfaceExtractionException,
} from '@stainlex/surface';

import type { IDiffBaseline } from '../interfaces/i-diff-baseline.js';
import type { IDiffChange } from '../interfaces/i-diff-change.js';
import type { IDiffSurfaceOutcome } from '../interfaces/i-diff-surface-outcome.js';
import type { IDiffSurfaceParts } from '../interfaces/i-diff-surface-parts.js';
import type { IDiffSurfaceRequest } from '../interfaces/i-diff-surface-request.js';
import type { IDiffTargetChanges } from '../interfaces/i-diff-target-changes.js';

/**
 * Compares the two built sides' public surfaces, target by target, and runs the baseline compile
 * check (F41; M6 design §3.1 items 3, 4 and 6).
 *
 * @remarks
 * - A target is compared when both sides wrote it and a surface reader serves it; any other is left
 *   out of the diff.
 * - A surface that cannot be read is the `Breaking/SurfaceUnreadable` diagnostic for that target,
 *   and the other targets are still compared.
 * - Only with `--breaking` does a `breaking` change become a `Breaking/SurfaceChanged` diagnostic
 *   and the compile check run. Without it the changes are listed and nothing fails.
 */
export class DiffSurfaceService {
  /**
   * @param parts - the readers, the classifier, the compile check and the commands.
   */
  constructor(private readonly parts: IDiffSurfaceParts) {}

  /**
   * Compares every target both sides wrote.
   *
   * @param surfaceRequest - the request, the two sides and the collector.
   * @returns each compared target's changes and each compile check's baseline.
   * @throws BaselineCheckUnavailableException when a check command cannot start or runs past its limit.
   * @throws ToolchainNotFoundException when a check command's toolchain is not on the machine.
   * @throws GitCommandFailedException when `--sdk-repo` is not a repository.
   */
  async compare(surfaceRequest: IDiffSurfaceRequest): Promise<IDiffSurfaceOutcome> {
    const { base, head } = surfaceRequest;
    const targets: IDiffTargetChanges[] = [];
    const baselines: IDiffBaseline[] = [];
    const sharedTargets = head.writtenTargets.filter((target) =>
      base.writtenTargets.includes(target),
    );
    for (const target of sharedTargets) {
      const reader = this.parts.readers.find((candidate) => candidate.target === target);
      const changes =
        reader === undefined ? null : await this.classifyTarget(surfaceRequest, reader);
      if (reader === undefined || changes === null) {
        continue;
      }
      targets.push({
        target,
        changes: changes.map(({ change, verdict }) => toDiffChange(change, verdict)),
      });
      if (surfaceRequest.request.isBreaking) {
        this.raiseBreaks(surfaceRequest, target, changes);
        baselines.push(await this.checkBaseline(surfaceRequest, reader));
      }
    }
    return { targets, baselines };
  }

  /**
   * Reads both surfaces of one target and classifies the changes between them.
   *
   * @returns the classified changes, or `null` after raising `Breaking/SurfaceUnreadable` for a
   *   surface that cannot be read.
   */
  private async classifyTarget(
    { base, head, collector }: IDiffSurfaceRequest,
    reader: ISurfaceReader,
  ): Promise<readonly IClassifiedSurfaceChange[] | null> {
    try {
      const baseSurface = await reader.read(join(base.outputRoot, reader.target));
      const headSurface = await reader.read(join(head.outputRoot, reader.target));
      return this.parts.breakingClassifierService.classify(baseSurface, headSurface).changes;
    } catch (error) {
      if (!(error instanceof SurfaceExtractionException)) {
        throw error;
      }
      collector.add({
        code: 'Breaking/SurfaceUnreadable',
        severity: DiagnosticSeverity.error,
        message: `The ${reader.target} SDK's public surface cannot be read, so its changes are not compared: ${error.message}`,
        location: { spec: null, config: null, surface: null },
        target: reader.target,
        fix: null,
      });
      return null;
    }
  }

  /**
   * Raises `Breaking/SurfaceChanged` for each breaking change, located at the target's symbol so a
   * `diagnostics.ignored` entry at `<target>:<symbol>` acknowledges it (stainlex-own, UNCONFIRMED).
   */
  private raiseBreaks(
    { collector }: IDiffSurfaceRequest,
    target: string,
    changes: readonly IClassifiedSurfaceChange[],
  ): void {
    for (const { change, verdict } of changes) {
      if (verdict !== CompatibilityVerdict.breaking) {
        continue;
      }
      collector.add({
        code: 'Breaking/SurfaceChanged',
        severity: DiagnosticSeverity.error,
        message: `The ${target} SDK's ${describeChange(change)}, which breaks code written against the baseline.`,
        location: { spec: null, config: null, surface: { target, symbol: change.path } },
        target,
        fix: `Restore it, or acknowledge the break with a diagnostics.ignored entry for Breaking/SurfaceChanged at ${target}:${change.path} and a reason.`,
      });
    }
  }

  /**
   * Runs the baseline compile check of one target against the head build: with the SDK
   * repository's baseline under `--sdk-repo`, else with the base build's own generated tests.
   */
  private async checkBaseline(
    { request, base, head, collector }: IDiffSurfaceRequest,
    reader: ISurfaceReader,
  ): Promise<IDiffBaseline> {
    const { target } = reader;
    const checkRequest: IBaselineCheckRequest = {
      target,
      reader,
      newOutputDirectory: join(head.outputRoot, target),
      buildConfigFiles: this.parts.createConfigBuilder(target, head.model),
      checkCommands: this.parts.checkCommandsByTarget.get(target) ?? [],
    };
    const { baselineCompileCheckService } = this.parts;
    const outcome: IBaselineCompileOutcome =
      request.sdkRepository === null
        ? await baselineCompileCheckService.checkDirectory(
            checkRequest,
            join(base.outputRoot, target),
            collector,
          )
        : await baselineCompileCheckService.check(
            {
              ...checkRequest,
              repositoryPath: request.sdkRepository,
              releaseBranch: this.parts.releaseBranch,
            },
            collector,
          );
    return {
      target,
      baselineRevision: outcome.baselineRevision,
      checkedFiles: outcome.checkedFiles,
    };
  }
}

/**
 * Drops a change to what `diff` reports.
 *
 * @param change - the change.
 * @param verdict - the verdict its target's rules gave it.
 * @returns the kind, path, source path and verdict.
 */
function toDiffChange(change: ISurfaceChange, verdict: CompatibilityVerdict): IDiffChange {
  return { kind: change.kind, path: change.path, renamedFrom: change.renamedFrom, verdict };
}

/** Writes the clause for each kind of change, naming both paths of a rename and both types of a change. */
const changeDescribers: Readonly<Record<SurfaceChangeKind, (change: ISurfaceChange) => string>> = {
  [SurfaceChangeKind.removed]: (change) => `${change.path} was removed`,
  [SurfaceChangeKind.added]: (change) => `${change.path} was added`,
  [SurfaceChangeKind.renamed]: (change) =>
    `${change.renamedFrom ?? change.path} was renamed to ${change.path}`,
  [SurfaceChangeKind.ownerMoved]: (change) =>
    `members of ${change.renamedFrom ?? change.path} moved to ${change.path}`,
  [SurfaceChangeKind.changed]: (change) =>
    `${change.path} changed from ${change.base?.typeText ?? 'its base type'} to ${change.head?.typeText ?? 'its head type'}`,
};

/**
 * Says what happened to a symbol.
 *
 * @param change - the change.
 * @returns a clause that starts with the symbol, such as `Client.messages.create was removed`.
 */
function describeChange(change: ISurfaceChange): string {
  return changeDescribers[change.kind](change);
}
