import { readFile } from 'node:fs/promises';

import type { IBuildRequest, ITargetOutputPath } from '@stainlex/core';
import { DiagnosticSeverity, DomainException } from '@stainlex/diagnostics';
import { GithubGitHost, RevisionNotFoundException } from '@stainlex/repo';

import { eventPathVariable } from '../constants/build-mode.constant.js';
import { repositoryVariable } from '../constants/sync-mode.constant.js';
import {
  configBranchNotMergedNote,
  firstParentSuffix,
  mergeModeInputs,
} from '../constants/merge-mode.constant.js';
import { previewCommentMarker } from '../constants/preview-comment-markdown.constant.js';
import { ActionMode } from '../enums/action-mode.enum.js';
import { MergeBaseMissingException } from '../exceptions/merge-base-missing.exception.js';
import { MergeSettingMissingException } from '../exceptions/merge-setting-missing.exception.js';
import { PreviewCommentBlockMalformedException } from '../exceptions/preview-comment-block-malformed.exception.js';
import type { IActionInputs } from '../interfaces/i-action-inputs.js';
import type { IActionModeOutcome } from '../interfaces/i-action-mode-outcome.js';
import type { IActionModeRunner } from '../interfaces/i-action-mode-runner.js';
import type { ICommitMessageBlock } from '../interfaces/i-commit-message-block.js';
import type { IEditedCommitMessages } from '../interfaces/i-edited-commit-messages.js';
import type { IMergeMessageBasis } from '../interfaces/i-merge-message-basis.js';
import type { IMergeModeParts } from '../interfaces/i-merge-mode-parts.js';
import type { IMergedPullRequestRunner } from '../interfaces/i-merged-pull-request-runner.js';
import type { IMergedPullRequest } from '../interfaces/i-merged-pull-request.js';
import type {
  IPullRequestEvent,
  IPullRequestEventPull,
} from '../interfaces/i-pull-request-event.js';

/**
 * The `merge` mode (F40; M6 design §3.2.9): after a previewed pull request merges, rebuilds at the
 * merge commit, reads the commit messages people edited in the preview comment, and runs
 * `build --integrate --push` with them, so `generated` and the integrated branch receive the edited
 * message (F40 acceptance 5).
 *
 * @remarks
 * - Each target's message is its own block, else the shared block, else the computed message
 *   (574): the one the preview proposed, from the SDK-model diff between the merge commit's first
 *   parent and the merge commit, with F41's acknowledged breaks. The diff runs only when a target
 *   needs it. A missing comment, a missing block (588 leaves out a message too large for the
 *   comment) and an emptied block all take the computed message, and none is an error.
 * - A comment whose blocks cannot be read, a duplicated block among them, raises one
 *   `Action/CommitMessageUnreadable` Warning naming the fault, and every target takes the computed
 *   message: half-trusting an edited comment could pair a message with the wrong SDK (P1).
 * - The `Stainlex-*` trailers are never taken from the edited text. The generated commit's three
 *   are written by the pipeline and the merge chain adds `Stainlex-Generated-Commit`; a trailer line
 *   a person typed is dropped and one they deleted changes nothing.
 * - Nothing is forced (P5): the push is the pipeline's fast-forward-only push.
 * - A `merge_branch` input names a config branch `<B>`: once each target's build is integrated, its
 *   own custom code is copied onto the integrated branch and vetted with the target's type check
 *   before that branch moves (F37, F40). A copy that conflicts or fails the check fails the run
 *   with `configBranchConflict` and opens no review (ON-61). The upstream `merge/action.yml`
 *   (stainless-api/upload-openapi-spec-action@60a7f887, pinned in
 *   `test/reference/upload-openapi-spec-action-60a7f887`) defaults `merge_branch` to
 *   `preview/<head ref>`, "the same as the preview action's `branch` input"; stainlex's preview
 *   builds no config branch, so it reads only a set input and merges no branch without one
 *   (UNCONFIRMED); an unset `merge_branch` raises the `Action/ConfigBranchNotMerged` Note (P1).
 * - It has two entries. The generated push workflow's `push` mode hands it the merged pull request
 *   it found from the pushed commit ({@link runMerged}, task 589), which merge takes as given. The
 *   standalone `merge` sub-action ({@link run}) reads it from a `pull_request` event with the
 *   `closed` action; one closed without merging builds nothing.
 * - The checkout must be the merge commit with its first parent fetched (a `fetch-depth` of at
 *   least 2). The comment is read with `github_token`, else `GITHUB_TOKEN`, and only a marked
 *   comment the `preview_comment_author` login wrote counts. The closed event's field names and
 *   the first parent being the base before the merge (not true of a rebase merge of several
 *   commits) are UNCONFIRMED.
 * - For a fork's pull request the edited messages are text the fork supplied. They are data only:
 *   each reaches git as one argument of a process spawned without a shell, never interpolated
 *   into a command. They still drive release versioning (F38), so the comment job's validation
 *   and the maintainer's review before merging are the only gates on them.
 */
export class MergeModeService implements IActionModeRunner, IMergedPullRequestRunner {
  /**
   * @param parts - the pipeline, the input, block and comment services, and the checkout.
   */
  constructor(private readonly parts: IMergeModeParts) {}

  /**
   * The standalone `merge` sub-action: reads the merged pull request from a `pull_request` event
   * with the `closed` action, then runs as {@link runMerged}. One closed without merging builds
   * nothing.
   *
   * @inheritDoc IActionModeRunner.run
   */
  run(inputs: IActionInputs, environment: NodeJS.ProcessEnv): Promise<IActionModeOutcome> {
    return this.runWithNotes(inputs, async () => {
      const pullRequest = await this.readMergedPullRequest(environment);
      return pullRequest === null
        ? { diagnostics: [], error: null }
        : this.merge(inputs, environment, pullRequest);
    });
  }

  /**
   * Push mode's hand-off: integrates the merged pull request push mode found from the pushed commit,
   * taking it as given rather than looking it up again.
   *
   * @inheritDoc IMergedPullRequestRunner.runMerged
   */
  runMerged(
    inputs: IActionInputs,
    environment: NodeJS.ProcessEnv,
    pullRequest: IMergedPullRequest,
  ): Promise<IActionModeOutcome> {
    return this.runWithNotes(inputs, () => this.merge(inputs, environment, pullRequest));
  }

  /**
   * Runs one merge, the Notes for set inputs merge does not use first, with a typed domain failure
   * returned as the outcome's error.
   *
   * @param inputs - the action's inputs.
   * @param work - the merge itself.
   * @returns the Notes, then the merge's diagnostics and failure.
   */
  private async runWithNotes(
    inputs: IActionInputs,
    work: () => Promise<IActionModeOutcome>,
  ): Promise<IActionModeOutcome> {
    const notes = this.parts.actionInputService.toUnusedInputNotes(
      inputs,
      ActionMode.merge,
      mergeModeInputs,
    );
    try {
      const outcome = await work();
      return { diagnostics: [...notes, ...outcome.diagnostics], error: outcome.error };
    } catch (error) {
      if (error instanceof DomainException) {
        return { diagnostics: notes, error };
      }
      throw error;
    }
  }

  /**
   * Reads the edited messages from the pull request's preview comment and integrates with them.
   *
   * @param pullRequest - the merged pull request and its merge commit.
   * @returns the Warning for an unreadable comment, then the build's own diagnostics and failure.
   * @throws MergeSettingMissingException when `GITHUB_REPOSITORY` is not set.
   */
  private async merge(
    inputs: IActionInputs,
    environment: NodeJS.ProcessEnv,
    pullRequest: IMergedPullRequest,
  ): Promise<IActionModeOutcome> {
    const repository = environment[repositoryVariable] ?? '';
    if (repository === '') {
      throw new MergeSettingMissingException(repositoryVariable);
    }
    const host = new GithubGitHost(
      this.parts.actionInputService.toGithubHostSettings(repository, inputs, environment),
    );
    const comment = await host.findComment(pullRequest.id, previewCommentMarker);
    const edited = this.readEditedMessages(comment?.body ?? '');
    const request = this.createRequest(inputs);
    const basis: IMergeMessageBasis = {
      request,
      blocks: edited.blocks,
      mergeCommit: pullRequest.mergeCommit,
      isPerTarget: inputs.multipleCommitMessages ?? true,
    };
    const outcome = await this.parts.stainlexCore.build({
      ...request,
      commitMessageSource: { resolveMessages: (targets) => this.resolveMessages(targets, basis) },
    });
    const mergeNotes = inputs.values.has('merge_branch') ? [] : [configBranchNotMergedNote];
    return {
      diagnostics: [...edited.diagnostics, ...mergeNotes, ...outcome.diagnostics],
      error: outcome.error,
    };
  }

  /**
   * Picks the message of each target the build is about to commit: its own block, the shared block,
   * or the computed one. The pipeline asks once the targets are built, so a target that is skipped,
   * blocked or not shipped is never asked about and never forces the diff.
   *
   * @param targets - the built targets, each with its clone, which is its own SDK repository.
   * @param basis - the request, the blocks, the merge commit and whether a computed message is the
   *   target's own.
   * @returns the message of every built target, by target.
   * @throws MergeBaseMissingException when a message must be computed and the merge commit's first
   *   parent is not in the checkout.
   */
  private async resolveMessages(
    targets: readonly ITargetOutputPath[],
    basis: IMergeMessageBasis,
  ): Promise<ReadonlyMap<string, string>> {
    const names = targets.map(({ target }) => target);
    const messageByTarget = this.pickEditedMessages(names, basis.blocks);
    if (names.every((target) => messageByTarget.has(target))) {
      return messageByTarget;
    }
    const computed = await this.computeFromMergeBase(targets, basis);
    for (const [target, message] of computed) {
      if (!messageByTarget.has(target)) {
        messageByTarget.set(target, message);
      }
    }
    return messageByTarget;
  }

  /**
   * Computes every built target's message from the merge commit's first parent to the checkout, as
   * preview diffed the pull request, so a computed message matches the one the preview proposed.
   *
   * @param targets - the built targets and their clones.
   * @param basis - the request, the merge commit and whether a message is the target's own.
   * @returns the computed message of every built target, by target.
   * @throws MergeBaseMissingException when the first parent is not in the checkout, in place of the
   *   pipeline's own revision error, so the fix is named.
   */
  private async computeFromMergeBase(
    targets: readonly ITargetOutputPath[],
    basis: IMergeMessageBasis,
  ): Promise<ReadonlyMap<string, string>> {
    const base = `${basis.mergeCommit}${firstParentSuffix}`;
    try {
      return await this.parts.computedCommitMessageService.writeMessages({
        request: basis.request,
        targets,
        base,
        isPerTarget: basis.isPerTarget,
      });
    } catch (error) {
      if (error instanceof RevisionNotFoundException && error.revision === base) {
        throw new MergeBaseMissingException(base);
      }
      throw error;
    }
  }

  /**
   * Picks each target's edited message: its own block's, else the shared block's.
   *
   * @param targets - the built targets.
   * @param blocks - the blocks read from the comment.
   * @returns the edited message of each target that has a non-empty one, by target.
   */
  private pickEditedMessages(
    targets: readonly string[],
    blocks: readonly ICommitMessageBlock[],
  ): Map<string, string> {
    const shared = blocks.find(({ target }) => target === null)?.message ?? '';
    const messageByTarget = new Map<string, string>();
    for (const target of targets) {
      const own = blocks.find((block) => block.target === target)?.message ?? '';
      const message = own === '' ? shared : own;
      if (message !== '') {
        messageByTarget.set(target, message);
      }
    }
    return messageByTarget;
  }

  /**
   * Reads the comment's editable blocks.
   *
   * @param body - the comment's body without its marker line; empty when there is no comment.
   * @returns the blocks, or none and the Warning when they cannot be read.
   */
  private readEditedMessages(body: string): IEditedCommitMessages {
    try {
      return { blocks: this.parts.commitMessageBlockService.readBlocks(body), diagnostics: [] };
    } catch (error) {
      if (!(error instanceof PreviewCommentBlockMalformedException)) {
        throw error;
      }
      return {
        blocks: [],
        diagnostics: [
          {
            code: 'Action/CommitMessageUnreadable',
            severity: DiagnosticSeverity.warning,
            message: `${error.message} The computed commit message is used for every SDK.`,
            location: { spec: null, config: null, surface: null },
            target: null,
            fix: 'Keep each block as the preview wrote it: its marker line, then the message between its text fences, once per SDK.',
          },
        ],
      };
    }
  }

  /**
   * Reads the pull request from the event file.
   *
   * @returns its number and merge commit, or `null` when it was closed without merging.
   * @throws MergeSettingMissingException when there is no event file, no pull request in it, or a
   *   merged one without its number or merge commit.
   */
  private async readMergedPullRequest(
    environment: NodeJS.ProcessEnv,
  ): Promise<IMergedPullRequest | null> {
    const pullRequest = await this.readEventPullRequest(environment);
    if (pullRequest.merged !== true) {
      return null;
    }
    const mergeCommit = pullRequest.merge_commit_sha ?? '';
    if (pullRequest.number === undefined || mergeCommit === '') {
      throw new MergeSettingMissingException('the number and merge_commit_sha of the pull request');
    }
    return { id: String(pullRequest.number), mergeCommit };
  }

  /**
   * Reads the pull request out of the event file the runner names.
   *
   * @returns the event's pull request.
   * @throws MergeSettingMissingException when no event file is named or the event has no pull
   *   request.
   */
  private async readEventPullRequest(
    environment: NodeJS.ProcessEnv,
  ): Promise<IPullRequestEventPull> {
    const eventPath = environment[eventPathVariable] ?? '';
    if (eventPath === '') {
      throw new MergeSettingMissingException(eventPathVariable);
    }
    const event = JSON.parse(await readFile(eventPath, 'utf8')) as IPullRequestEvent;
    const pullRequest = event.pull_request;
    if (pullRequest === undefined) {
      throw new MergeSettingMissingException('the pull_request of the event');
    }
    return pullRequest;
  }

  /**
   * The request every pipeline call of the run shares: `build --integrate --push` from the checkout,
   * merging the `merge_branch` config branch, when set, into each integrated branch.
   *
   * @returns the request, with no commit messages yet.
   */
  private createRequest(inputs: IActionInputs): IBuildRequest {
    const specPath = inputs.values.get('oas_path');
    const mergedConfigBranch = inputs.values.get('merge_branch');
    return {
      startDirectory: this.parts.startDirectory,
      configOverride: inputs.values.get('config_path') ?? null,
      specOverrides: specPath === undefined ? [] : [specPath],
      isVerbose: false,
      allowRemoteRefs: false,
      failOn: inputs.failOn,
      isTestStepSkipped: false,
      isIntegrating: true,
      isPushing: true,
      isResuming: false,
      ...(mergedConfigBranch === undefined ? {} : { mergedConfigBranch }),
    };
  }
}
