import { DiagnosticSeverity } from '@stainlex/diagnostics';
import {
  releaseConfigFileName,
  releaseManifestFileName,
  rootPackagePath,
  type IReleaseConfig,
} from '@stainlex/release';
import { type IReviewRequestHost, ReviewRequestState } from '@stainlex/repo';

import {
  millisecondsPerDay,
  staleReleasePrCode,
  staleReleasePrDays,
  staleReleasePrFix,
} from '../constants/adoption-release-state.constant.js';
import type { IAdoptionLayout } from '../interfaces/i-adoption-layout.js';
import type { IAdoptionOpenReleasePullRequest } from '../interfaces/i-adoption-open-release-pull-request.js';
import type { IAdoptionReleaseState } from '../interfaces/i-adoption-release-state.js';
import type { IAdoptionReleaseStateParts } from '../interfaces/i-adoption-release-state-parts.js';
import type { IAdoptionReleaseStateRequest } from '../interfaces/i-adoption-release-state-request.js';

/**
 * Step 7 of `stainlex adopt` (F46, M7 design §3.3): carries the repository's release state across and
 * applies repo adoption §5's open-PR table.
 *
 * @remarks
 * - The release files are read verbatim at the integrated tip N0 and never rewritten: the version is
 *   the manifest's root entry, and the config goes through `ReleaseConfigService`, which raises
 *   `Release/UnsupportedOption` (Error) for every field, value or entry stainlex does not implement.
 *   A file the release package refuses outright raises its own `ReleaseFileInvalidException`.
 * - Of the open-PR table only one row raises a finding: a release PR open for more than 60 days
 *   raises `Adoption/StaleReleasePr` (Warning). The other rows are actions for the customer (merge
 *   or close the release PR; resolve a merge-conflict PR, which precondition 2 already refuses; keep
 *   a customer-owned bot's PR) and need no finding here.
 * - Age is measured against `IClock` (P3). A PR open exactly 60 days is not yet stale.
 * - Git runs in the scratch clone only (P5).
 */
export class AdoptionReleaseStateService {
  /**
   * @param parts - git, the release file readers and the clock.
   */
  constructor(private readonly parts: IAdoptionReleaseStateParts) {}

  /**
   * Reads the release state and raises its findings.
   *
   * @param request - the scratch clone, its layout, the open release PRs and the collector.
   * @returns the version and config read, and the stale PRs.
   * @throws ReleaseFileInvalidException when N0's manifest or config is not one the release package reads.
   * @throws GitCommandFailedException when git cannot read the scratch clone.
   */
  async read(request: IAdoptionReleaseStateRequest): Promise<IAdoptionReleaseState> {
    const { repositoryPath, layout, collector } = request;
    const { history } = this.parts.gitRepositoryService;
    const [manifestText, configText] = await Promise.all([
      history.readFileAt(repositoryPath, layout.integratedRef, releaseManifestFileName),
      history.readFileAt(repositoryPath, layout.integratedRef, releaseConfigFileName),
    ]);
    const { releaseManifestService, releaseConfigService } = this.parts;
    const version =
      manifestText === null
        ? null
        : releaseManifestService.findVersion(
            releaseManifestService.read(manifestText, releaseManifestFileName),
            rootPackagePath,
          );
    const config: IReleaseConfig | null =
      configText === null
        ? null
        : releaseConfigService.read(configText, releaseConfigFileName, collector);
    return {
      version,
      config,
      stalePullRequestIds: this.warnAboutStaleReleasePullRequests(request),
    };
  }

  /**
   * Lists the repository's open release PRs from the forge: the open requests from each
   * `release-please--branches--*` branch the layout found, aged by the forge's `createdAt`.
   *
   * @param host - the forge the PRs are read from.
   * @param layout - the layout, which names the release branches.
   * @returns the open release PRs, in the layout's branch order, then the forge's.
   * @throws ForgeRequestFailedException when the forge refuses a read.
   * @remarks
   * A request the host records no time for (`LocalGitHost`) cannot be aged and is left out. A
   * release PR whose head branch the repository no longer holds is not seen (stainlex's own
   * choice, UNCONFIRMED).
   */
  async listOpenReleasePullRequests(
    host: IReviewRequestHost,
    layout: IAdoptionLayout,
  ): Promise<IAdoptionOpenReleasePullRequest[]> {
    const listed = await Promise.all(
      layout.releaseBranches.map((branch) => host.listReviewRequests(branch)),
    );
    return listed
      .flat()
      .flatMap(({ id, title, state, createdAt }) =>
        state === ReviewRequestState.open && createdAt !== null
          ? [{ id, title, openedAt: createdAt }]
          : [],
      );
  }

  /**
   * Raises `Adoption/StaleReleasePr` for each release PR open for more than 60 days.
   *
   * @param request - the open release PRs and the collector.
   * @returns the identifiers of the stale PRs, in the order given.
   */
  private warnAboutStaleReleasePullRequests(request: IAdoptionReleaseStateRequest): string[] {
    const nowMilliseconds = this.parts.clock.now().getTime();
    const staleIds: string[] = [];
    for (const { id, title, openedAt } of request.openReleasePullRequests) {
      const ageInDays = Math.floor((nowMilliseconds - openedAt.getTime()) / millisecondsPerDay);
      if (ageInDays > staleReleasePrDays) {
        staleIds.push(id);
        request.collector.add({
          code: staleReleasePrCode,
          severity: DiagnosticSeverity.warning,
          message: `Release PR ${id} ('${title}') has been open for ${String(ageInDays)} days, more than ${String(staleReleasePrDays)}, so commits may have piled up unreleased.`,
          location: { spec: null, config: null, surface: null },
          target: null,
          fix: staleReleasePrFix,
        });
      }
    }
    return staleIds;
  }
}
