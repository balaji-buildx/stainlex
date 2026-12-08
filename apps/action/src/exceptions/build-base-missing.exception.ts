import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when the build mode computes its commit message (F38) but the checkout's first parent, the
 * base it is diffed from, is not in the checkout: a shallow clone of depth 1, which is what
 * `actions/checkout` makes by default. A full checkout of the repository's first commit, which has
 * no parent, is not refused: it raises `Action/CommitMessageNotComputed` and builds.
 *
 * @remarks
 * Exit `2`, invalid usage: nothing was committed, and the same run works once the workflow fetches
 * the parent. The generated push workflow fetches two commits and the GitLab template the whole
 * history, so only a hand-written workflow meets it.
 */
export class BuildBaseMissingException extends DomainException {
  readonly code = 'buildBaseMissing';

  readonly exitCode = 2;

  /**
   * @param revision - the first parent as the diff named it, `HEAD^1`.
   */
  constructor(readonly revision: string) {
    super(
      `The build mode needs the checkout's first parent ${revision} to compute a commit message from the SDK model diff, ` +
        'and the checkout does not have it. Set `fetch-depth: 2` on the checkout step (a `GIT_DEPTH` of at least 2 under GitLab CI).',
    );
  }
}
