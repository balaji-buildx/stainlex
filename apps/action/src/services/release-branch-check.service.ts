import { DiagnosticSeverity } from '@stainlex/diagnostics';
import { type ReleaseTitleService, releaseSourceBranch } from '@stainlex/release';
import type { GitBranchService, IBranchCommit } from '@stainlex/repo';

import type { IReleaseRunContext } from '../interfaces/i-release-run-context.js';

/** The ` (#123)` GitHub appends to a squash commit's subject: the PR's number. */
const squashNumberSuffix = / \(#\d+\)$/;

/** How many of the commits the Error names before it says how many more there are. */
const namedCommitLimit = 10;

/**
 * Refuses to build the release PR's head branch over commits that are only on the release branch
 * (M6 task 591 fix round 3, coordinator ruling; P5).
 *
 * @remarks
 * The head branch carries `next`'s tree, so its merge would undo a commit made straight on the
 * release branch: custom code would be lost. Release mode never merges such commits on its own; it
 * names them and stops before any ref moves. A commit on the release branch that `next` does not
 * hold is the release's own when it is a release commit, whose subject is a release title (a commit
 * on the PR's head branch, or a squash merge of the PR, with GitHub's ` (#N)`), or a merge that
 * brought one in (a merge-commit merge of the PR). Telling them apart by title is a stainlex rule,
 * UNCONFIRMED against Stainless.
 */
export class ReleaseBranchCheckService {
  /**
   * @param branches - lists the commits the release branch holds that `next` does not.
   * @param titles - reads a release title's version.
   */
  constructor(
    private readonly branches: GitBranchService,
    private readonly titles: ReleaseTitleService,
  ) {}

  /**
   * Checks that every commit only on the release branch is the release's own, and reports the
   * others.
   *
   * @param context - the run's context: the repository and the collector.
   * @param releaseCommit - the release branch's tip as fetched.
   * @param sourceCommit - `next`'s tip as fetched.
   * @param titlePattern - the config's `pull-request-title-pattern`.
   * @returns `true` when the release PR may be built; `false` after raising
   *   `Release/ReleaseBranchDiverged` (Error) naming the other commits.
   * @throws GitCommandFailedException when git cannot list the commits.
   */
  async isReleaseBranchClean(
    context: IReleaseRunContext,
    releaseCommit: string,
    sourceCommit: string,
    titlePattern: string,
  ): Promise<boolean> {
    const missing = await this.branches.listCommitsMissingFrom(
      context.repositoryPath,
      releaseCommit,
      sourceCommit,
    );
    const releaseCommits = new Set(
      missing
        .filter((entry) => this.isReleaseTitle(entry.subject, titlePattern))
        .map(({ commit }) => commit),
    );
    const foreign = missing.filter(
      (entry) =>
        !releaseCommits.has(entry.commit) &&
        !entry.parents.slice(1).some((parent) => releaseCommits.has(parent)),
    );
    if (foreign.length === 0) {
      return true;
    }
    this.reportDiverged(context, foreign);
    return false;
  }

  /**
   * Whether a commit subject is a release title, with or without GitHub's squash suffix.
   *
   * @param subject - the commit's first line.
   * @param titlePattern - the config's `pull-request-title-pattern`.
   * @returns whether it names a valid version by the pattern.
   */
  private isReleaseTitle(subject: string, titlePattern: string): boolean {
    const title = subject.replace(squashNumberSuffix, '');
    return this.titles.readReleasedVersion(title, titlePattern) !== null;
  }

  /**
   * Raises `Release/ReleaseBranchDiverged` (Error) naming the commits.
   *
   * @param context - the run's context.
   * @param foreign - the commits only on the release branch that are not the release's own.
   */
  private reportDiverged(context: IReleaseRunContext, foreign: readonly IBranchCommit[]): void {
    const { releaseBranch } = context.target;
    const named = foreign
      .slice(0, namedCommitLimit)
      .map(({ commit, subject }) => `${commit.slice(0, 12)} ${subject}`);
    const more =
      foreign.length > namedCommitLimit
        ? `, and ${String(foreign.length - namedCommitLimit)} more`
        : '';
    context.collector.add({
      code: 'Release/ReleaseBranchDiverged',
      severity: DiagnosticSeverity.error,
      message: `'${releaseBranch}' holds ${String(foreign.length)} commit(s) that ${releaseSourceBranch} does not and that no release made: ${named.join('; ')}${more}. Merging a release PR built from ${releaseSourceBranch} would undo them, so no release PR was built or updated and nothing was pushed.`,
      location: { spec: null, config: null, surface: null },
      target: null,
      fix: `Bring those commits into ${releaseSourceBranch} first (merge '${releaseBranch}' into ${releaseSourceBranch}, or cherry-pick them), then run the release workflow again.`,
    });
  }
}
