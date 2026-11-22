import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { DiagnosticSuppressionService } from '@stainlex/diagnostics';
import type { GitRepositoryService } from '@stainlex/repo';
import {
  type BreakingClassifierService,
  buildSurfaceBreakDiagnostic,
  CompatibilityVerdict,
  type IPublicSurface,
} from '@stainlex/surface';

import type { IBreakingChangeAcknowledgement } from '../interfaces/i-breaking-change-acknowledgement.js';
import type { IReleaseBreakRequest } from '../interfaces/i-release-break-request.js';

/** The name prefix of the scratch directory, in the operating system's temp directory, the two revisions are written to. */
const scratchDirectoryPrefix = 'stainlex-release-breaks-';

/**
 * Detects, in the SDK repository and offline, the breaks a release PR lists and bumps for (F41
 * acceptance 3 and 5, F38): the F41 surface diff between the last released tag and `next`.
 *
 * @remarks
 * - F41's own findings stay in the config repository's build, so release mode recomputes them from
 *   the SDK repository's history (controller note of 2026-11-16 on task 578). Only the surface diff
 *   runs: the baseline compile check needs the target's toolchain, which release mode does not set
 *   up (stainlex-own, UNCONFIRMED against Stainless, whose detection ran only in CI).
 * - Each side is written from git into a scratch directory, so the checkout, its index and its refs
 *   are never touched; the directory is removed on every path.
 * - The acknowledgement is the one `stainlex diff --breaking` applies: each break is raised as the
 *   `Breaking/SurfaceChanged` diagnostic and matched against the config's `diagnostics.ignored`
 *   rules, and a matching rule's reason is the break's reason.
 */
export class ReleaseBreakDetectionService {
  /**
   * @param git - writes each revision's tree out.
   * @param classifier - diffs the two surfaces and judges each change with the target's rules.
   * @param suppression - matches each break against the `diagnostics.ignored` rules.
   */
  constructor(
    private readonly git: GitRepositoryService,
    private readonly classifier: BreakingClassifierService,
    private readonly suppression: DiagnosticSuppressionService,
  ) {}

  /**
   * Lists the breaking changes between the last release and the head revision.
   *
   * @param request - the repository, the two revisions, the target's reader and the ignore rules.
   * @returns each break as `<target>:<symbol>` with the reason of the rule that acknowledges it, or
   *   `null` when none does, in ordinal order of the symbol; empty when `baseRevision` is `null`.
   * @throws RevisionNotFoundException when the repository has no such revision.
   * @throws SurfaceExtractionException when a side's public surface cannot be read.
   */
  async detectBreaks(request: IReleaseBreakRequest): Promise<IBreakingChangeAcknowledgement[]> {
    const { baseRevision, headRevision, reader } = request;
    if (baseRevision === null) {
      return [];
    }
    const scratchRoot = await mkdtemp(join(tmpdir(), scratchDirectoryPrefix));
    try {
      // One side at a time: when a side fails, nothing else is still writing under `scratchRoot`,
      // so the `rm` below never races it and never replaces that failure with its own.
      const base = await this.readSurface(request, baseRevision, join(scratchRoot, 'base'));
      const head = await this.readSurface(request, headRevision, join(scratchRoot, 'head'));
      const breaks = this.classifier
        .classify(base, head)
        .changes.filter(({ verdict }) => verdict === CompatibilityVerdict.breaking)
        .map(({ change }) => ({
          symbol: `${reader.target}:${change.path}`,
          diagnostic: buildSurfaceBreakDiagnostic(reader.target, change),
        }));
      const { suppressed } = this.suppression.apply(
        breaks.map(({ diagnostic }) => diagnostic),
        request.suppressionRules,
        { reportsUnused: false, unreachedCodes: [] },
      );
      return breaks.map(({ symbol, diagnostic }) => ({
        symbol,
        reason: suppressed.find((entry) => entry.diagnostic === diagnostic)?.rule.reason ?? null,
      }));
    } finally {
      await rm(scratchRoot, { recursive: true, force: true });
    }
  }

  /**
   * Writes one revision's tree to a directory and reads its public surface.
   *
   * @param request - the repository and the reader.
   * @param revision - the revision.
   * @param directory - an empty directory for the tree.
   * @returns the surface at that revision.
   */
  private async readSurface(
    request: IReleaseBreakRequest,
    revision: string,
    directory: string,
  ): Promise<IPublicSurface> {
    await this.git.archiveRevision(request.repositoryPath, revision, directory);
    return request.reader.read(directory);
  }
}
