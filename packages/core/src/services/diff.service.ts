import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  type DiagnosticCollector,
  diagnosticCatalogue,
  type IDiagnostic,
} from '@stainlex/diagnostics';

import type { IAcknowledgedBreak } from '../interfaces/i-acknowledged-break.js';
import type { IDiffOutcome } from '../interfaces/i-diff-outcome.js';
import type { IDiffParts } from '../interfaces/i-diff-parts.js';
import type { IDiffRequest } from '../interfaces/i-diff-request.js';
import type { IDiffSide } from '../interfaces/i-diff-side.js';
import type { IDiffSurfaceOutcome } from '../interfaces/i-diff-surface-outcome.js';

/** The name prefix of the directory, in the operating system's temp directory, a diff builds in. */
const diffDirectoryPrefix = 'stainlex-diff-';

/** The codes a diff raises: every `Breaking/` one, so a rule for any other is never reported stale. */
const diffCodes: readonly string[] = diagnosticCatalogue
  .filter(({ code }) => code.startsWith('Breaking/'))
  .map(({ code }) => code);

/**
 * Runs `stainlex diff`: builds the base and head revisions into scratch directories, compares their
 * public surfaces and SDK models, and with `--breaking` runs the compile check (F41, F42).
 *
 * @remarks
 * - The head's `diagnostics.ignored` rules acknowledge a break: an entry for `Breaking/SurfaceChanged`
 *   at `<target>:<symbol>` removes that finding from the failing diagnostics and lists it, with its
 *   reason, in `acknowledged`. The head's rules are used because the owner accepts a break in the
 *   config that causes it (stainlex-own, UNCONFIRMED). A stale rule is `Config/UnusedIgnore`, but
 *   only under `--breaking`, the only run that looks for breaks.
 * - Nothing here reads the clock or randomness, and every reported path is made relative to the
 *   head's workspace root, so the result is the same offline and in CI (F41 acceptance 4).
 * - The scratch directory is removed on every path.
 */
export class DiffService {
  /**
   * @param parts - the side builds, the surface comparison, the model diff and the diagnostics.
   */
  constructor(private readonly parts: IDiffParts) {}

  /**
   * Compares two revisions.
   *
   * @param request - the revisions and the flags.
   * @returns the changes, the findings and whether the run failed.
   * @throws DiffBuildFailedException when a side does not build into an SDK.
   * @throws DomainException the builds or the compile check raise deliberately, such as a missing
   *   spec, a revision git does not know or a toolchain that is not installed.
   */
  async diff(request: IDiffRequest): Promise<IDiffOutcome> {
    const scratchRoot = await mkdtemp(join(tmpdir(), diffDirectoryPrefix));
    try {
      const { diffSideBuildService, diffSurfaceService, sdkModelDiffService } = this.parts;
      const base = await diffSideBuildService.build(request, 'base', scratchRoot);
      const head = await diffSideBuildService.build(request, 'head', scratchRoot);
      const collector = this.parts.diagnosticsModule.createCollector();
      const surface = await diffSurfaceService.compare({ request, base, head, collector });
      const modelDiff = sdkModelDiffService.diff(base.model, head.model);
      return {
        base: request.base,
        head: request.head,
        modelDiff,
        ...this.finalise(request, head, collector, surface),
        baseBuildDiagnostics: this.toRelativeAll(base.diagnostics, base),
        headBuildDiagnostics: this.toRelativeAll(head.diagnostics, head),
      };
    } finally {
      await rm(scratchRoot, { recursive: true, force: true });
    }
  }

  /**
   * Applies the head's ignore rules to the findings, makes the paths relative and decides whether
   * the run failed.
   *
   * @returns the surface findings, the kept diagnostics, the acknowledged breaks and the verdict.
   */
  private finalise(
    request: IDiffRequest,
    head: IDiffSide,
    collector: DiagnosticCollector,
    surface: IDiffSurfaceOutcome,
  ): Pick<IDiffOutcome, 'acknowledged' | 'baselines' | 'diagnostics' | 'isFailing' | 'targets'> {
    const { diagnosticsModule, workspaceRelativePathService } = this.parts;
    const { diagnostics, suppressed } = diagnosticsModule.diagnosticSuppressionService.apply(
      collector.list(),
      head.suppressionRules,
      {
        reportsUnused: request.isBreaking,
        unreachedCodes: head.suppressionRules
          .map(({ code }) => code)
          .filter((code) => !diffCodes.includes(code)),
      },
    );
    const relativeDiagnostics = workspaceRelativePathService.toRelativeDiagnostics(
      diagnostics,
      head.pathScope,
    );
    const acknowledged: IAcknowledgedBreak[] = suppressed.map(({ diagnostic, rule }) => ({
      diagnostic: this.toRelative(diagnostic, head),
      reason: rule.reason,
    }));
    return {
      targets: surface.targets,
      baselines: surface.baselines,
      diagnostics: relativeDiagnostics,
      acknowledged,
      isFailing: diagnosticsModule.failOnPolicyService.isFailing(
        relativeDiagnostics,
        request.failOn,
      ),
    };
  }

  /** Makes a side build's diagnostics' paths relative to that side's workspace root. */
  private toRelativeAll(diagnostics: readonly IDiagnostic[], side: IDiffSide): IDiagnostic[] {
    return this.parts.workspaceRelativePathService.toRelativeDiagnostics(
      diagnostics,
      side.pathScope,
    );
  }

  /** Makes one diagnostic's paths relative to the head's workspace root. */
  private toRelative(diagnostic: IDiagnostic, head: IDiffSide): IDiagnostic {
    const [relative] = this.parts.workspaceRelativePathService.toRelativeDiagnostics(
      [diagnostic],
      head.pathScope,
    );
    return relative ?? diagnostic;
  }
}
