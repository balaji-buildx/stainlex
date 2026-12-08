import type { IStainlexCore } from '@stainlex/core';

import type { IComputedCommitMessageBasis } from '../interfaces/i-computed-commit-message-basis.js';
import type { PreviewCommentService } from './preview-comment.service.js';

/**
 * Computes the commit message of each target a `build --integrate` is about to commit, from the
 * SDK-model diff between a base revision and the checkout (F38: "a deterministic message derived
 * from the SDK model diff"; task 574's `CommitMessageService`, through
 * {@link PreviewCommentService.writeCommitMessage}, so it is the message the preview proposes).
 *
 * @remarks
 * - The `build` mode diffs from the checkout's first parent and the `merge` mode from the merge
 *   commit's; each maps a missing base to its own typed refusal, because only it can name the fix.
 * - The diff is the preview's: `isBreaking` on, so an acknowledged break reaches the message as its
 *   `BREAKING CHANGE` footer, and each target's baseline compile check reads its own SDK repository.
 * - Which header a diff gives (`feat` for an added method or an empty diff, else `fix`, `!` for an
 *   acknowledged break) is `CommitMessageService`'s rule, not this service's.
 */
export class CommitMessageFromDiffService {
  /**
   * @param stainlexCore - the pipeline; only its `diff` is used.
   * @param previewCommentService - writes a target's message from the diff (574).
   */
  constructor(
    private readonly stainlexCore: Pick<IStainlexCore, 'diff'>,
    private readonly previewCommentService: Pick<PreviewCommentService, 'writeCommitMessage'>,
  ) {}

  /**
   * Diffs the base against the checkout once and writes every target's message from it.
   *
   * @param basis - the request, the built targets, the base and whether a message is the target's
   *   own.
   * @returns the message of every built target, by target, in the targets' order; none, with no
   *   diff, when no target was built (the pipeline asks even then).
   * @throws RevisionNotFoundException when the base is not in the checkout; the caller maps it.
   * @throws DiffBuildFailedException when a side of the diff does not build into an SDK.
   */
  async writeMessages(basis: IComputedCommitMessageBasis): Promise<Map<string, string>> {
    if (basis.targets.length === 0) {
      return new Map();
    }
    const outcome = await this.stainlexCore.diff({
      ...basis.request,
      base: basis.base,
      head: null,
      isBreaking: true,
      sdkRepository: null,
      sdkRepositoryByTarget: new Map(
        basis.targets.map(({ target, outputPath }) => [target, outputPath]),
      ),
    });
    return new Map(
      basis.targets.map(({ target }) => [
        target,
        this.previewCommentService.writeCommitMessage(outcome, basis.isPerTarget ? target : null),
      ]),
    );
  }
}
