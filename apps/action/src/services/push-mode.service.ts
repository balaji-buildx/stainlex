import { readFile } from 'node:fs/promises';

import { DomainException } from '@stainlex/diagnostics';
import { GithubGitHost, ReviewRequestState, type IReviewRequest } from '@stainlex/repo';

import { eventPathVariable } from '../constants/build-mode.constant.js';
import { previewCommentMarker } from '../constants/preview-comment-markdown.constant.js';
import { branchRefPrefix, pushLookupInput } from '../constants/push-mode.constant.js';
import { repositoryVariable } from '../constants/sync-mode.constant.js';
import { ActionMode } from '../enums/action-mode.enum.js';
import { ActionModeNotYetAvailableException } from '../exceptions/action-mode-not-yet-available.exception.js';
import { PushModeRefusedException } from '../exceptions/push-mode-refused.exception.js';
import type { IActionInputs } from '../interfaces/i-action-inputs.js';
import type { IActionModeOutcome } from '../interfaces/i-action-mode-outcome.js';
import type { IActionModeRunner } from '../interfaces/i-action-mode-runner.js';
import type { IMergedPullRequest } from '../interfaces/i-merged-pull-request.js';
import type { IMergedPullRequestRunner } from '../interfaces/i-merged-pull-request-runner.js';
import type { IPushEvent } from '../interfaces/i-push-event.js';
import type { ActionInputService } from './action-input.service.js';

/**
 * The action's `push` mode (F40; M6 task 589, fix round 2): the one generated workflow on a push to
 * the base branch runs it, so a push has exactly one owner. It runs `merge` when the pushed commit
 * is a merged pull request with a preview comment, and `build` otherwise.
 *
 * @remarks
 * - The pull request comes from `repos/list-pull-requests-associated-with-commit` for the event's
 *   `after` (pinned description `e4d3628f`: on the default branch it lists the merged pull request
 *   that introduced the commit). It matches when it is merged into the pushed branch and holds the
 *   comment `previewCommentMarker` names. Its head is not compared with the commit: a merge or squash
 *   commit is not the pull request's head.
 * - A direct push, a pull request merged without a preview, or a run no push started (no event file,
 *   or no `after`) runs `build`. `github_token` is taken out of build's inputs, because push mode
 *   used it for the lookup and build would otherwise raise `Action/InputNotUsed` for it (P1).
 * - Two matching pull requests raise `PushModeRefusedException` and run neither mode.
 * - The merge runner is task 590's; until it is wired, a merged, previewed push raises
 *   `ActionModeNotYetAvailableException` for `merge` rather than falling back to `build`, which
 *   would lose the edited commit messages.
 */
export class PushModeService implements IActionModeRunner {
  /**
   * @param actionInputService - builds the GitHub host settings.
   * @param buildRunner - the `build` mode.
   * @param mergeRunner - the `merge` mode, or `null` while it has not landed.
   */
  constructor(
    private readonly actionInputService: ActionInputService,
    private readonly buildRunner: IActionModeRunner,
    private readonly mergeRunner: IMergedPullRequestRunner | null,
  ) {}

  /** {@inheritDoc IActionModeRunner.run} */
  async run(inputs: IActionInputs, environment: NodeJS.ProcessEnv): Promise<IActionModeOutcome> {
    try {
      const pullRequest = await this.resolveMergedPullRequest(inputs, environment);
      if (pullRequest === null) {
        return await this.buildRunner.run(this.toBuildInputs(inputs), environment);
      }
      if (this.mergeRunner === null) {
        throw new ActionModeNotYetAvailableException(ActionMode.merge);
      }
      return await this.mergeRunner.runMerged(inputs, environment, pullRequest);
    } catch (error) {
      if (error instanceof DomainException) {
        return { diagnostics: [], error };
      }
      throw error;
    }
  }

  /**
   * Finds the merged, previewed pull request the pushed commit came from.
   *
   * @returns it, or `null` when the push is not one (a direct push, or no push at all).
   * @throws PushModeRefusedException when more than one matches, or the repository is unknown.
   */
  private async resolveMergedPullRequest(
    inputs: IActionInputs,
    environment: NodeJS.ProcessEnv,
  ): Promise<IMergedPullRequest | null> {
    const event = await this.readEvent(environment);
    if (event?.after === undefined || event.ref === undefined) {
      return null;
    }
    const repository = environment[repositoryVariable] ?? '';
    if (repository === '') {
      throw new PushModeRefusedException(`\`${repositoryVariable}\` is not set`);
    }
    const host = new GithubGitHost(
      this.actionInputService.toGithubHostSettings(repository, inputs, environment),
    );
    const branch = event.ref.replace(branchRefPrefix, '');
    const merged = (await host.listReviewRequestsForCommit(event.after)).filter(
      (request) => request.state === ReviewRequestState.merged && request.base === branch,
    );
    const previewed = await this.filterPreviewed(host, merged);
    if (previewed.length > 1) {
      throw new PushModeRefusedException(
        `more than one merged pull request with a preview comment came in as ${event.after}`,
      );
    }
    const [request] = previewed;
    return request === undefined ? null : { id: request.id, mergeCommit: event.after };
  }

  /**
   * Keeps the pull requests that hold a preview comment.
   *
   * @param host - the forge.
   * @param requests - the merged pull requests.
   */
  private async filterPreviewed(
    host: GithubGitHost,
    requests: readonly IReviewRequest[],
  ): Promise<IReviewRequest[]> {
    const comments = await Promise.all(
      requests.map((request) => host.findComment(request.id, previewCommentMarker)),
    );
    return requests.filter((_request, index) => comments[index] !== null);
  }

  /**
   * Reads the push event, or `null` when no event file names one (a manual run).
   *
   * @param environment - the process environment.
   */
  private async readEvent(environment: NodeJS.ProcessEnv): Promise<IPushEvent | null> {
    const eventPath = environment[eventPathVariable] ?? '';
    return eventPath === '' ? null : (JSON.parse(await readFile(eventPath, 'utf8')) as IPushEvent);
  }

  /**
   * Build's inputs: push mode's own, without the token it used for the lookup.
   *
   * @param inputs - the action's inputs.
   */
  private toBuildInputs(inputs: IActionInputs): IActionInputs {
    const values = new Map(inputs.values);
    values.delete(pushLookupInput);
    return { ...inputs, values };
  }
}
