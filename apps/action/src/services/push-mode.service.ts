import { readFile } from 'node:fs/promises';

import { DiagnosticSeverity, DomainException, type IDiagnostic } from '@stainlex/diagnostics';
import { GithubGitHost } from '@stainlex/repo';

import { eventPathVariable } from '../constants/build-mode.constant.js';
import { previewCommentMarker } from '../constants/preview-comment-markdown.constant.js';
import {
  branchRefPrefix,
  pushLookupBatchSize,
  pushLookupInput,
} from '../constants/push-mode.constant.js';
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
import type { IPushedMerges } from '../interfaces/i-pushed-merges.js';
import type { ActionInputService } from './action-input.service.js';

/**
 * The action's `push` mode (F40; M6 task 589, fix rounds 2 and 3): the one generated workflow on a
 * push to the base branch runs it, so a push has exactly one owner. It runs `merge` when the push
 * brought exactly one merged, previewed pull request and its merge is the pushed tip, `build` when
 * it brought none, and refuses anything else.
 *
 * @remarks
 * - The candidates are the commits the push carried (`commits[].id`, pinned `webhook-push`, at most
 *   2048). For each, `repos/list-pull-requests-associated-with-commit` (pinned `e4d3628f`) gives the
 *   merged pull requests whose `merge_commit_sha` is that commit, kept when merged into the pushed
 *   branch and holding a preview comment `previewCommentAuthor` wrote. A push that carries no commit
 *   (a reset back to an old merge commit) has no candidate and builds, so an old merge is never run
 *   again. The lookups run `pushLookupBatchSize` at a time.
 * - A direct push, a merge without a preview, or a run no push started (no event file, or no `after`)
 *   runs `build`, with `github_token` taken out of build's inputs: push mode used it for the lookup,
 *   and build would otherwise raise `Action/InputNotUsed` for it (P1).
 * - Several previewed merges in one push (a merge queue's batch, or a push of several merge
 *   commits), or one below the tip, cannot be integrated one by one: `merge` rebuilds at the
 *   checked-out tip, and the checkout holds only the tip and its first parent. So push mode raises
 *   the `Action/PushMergesRefused` Note naming them in the push's commit order (oldest first,
 *   UNCONFIRMED), plus `PushModeRefusedException`, and runs neither mode.
 * - UNCONFIRMED: how soon after a push GitHub associates the merge commit with its pull request. A
 *   run that looks before then finds no pull request and builds without the edited messages.
 * - The merge runner is task 590's; until it is wired, a previewed merge raises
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
      const pushed = await this.collectPushedMerges(inputs, environment);
      if (pushed === null || pushed.pullRequests.length === 0) {
        return await this.buildRunner.run(this.toBuildInputs(inputs), environment);
      }
      return await this.runMerge(inputs, environment, pushed);
    } catch (error) {
      if (error instanceof DomainException) {
        return { diagnostics: [], error };
      }
      throw error;
    }
  }

  /**
   * Hands the one previewed merge at the pushed tip to `merge`; refuses any other set.
   *
   * @param inputs - the action's inputs, `github_token` included.
   * @param environment - the process environment.
   * @param pushed - the previewed merges, at least one, and the pushed tip.
   * @throws ActionModeNotYetAvailableException when `merge` has not landed.
   */
  private runMerge(
    inputs: IActionInputs,
    environment: NodeJS.ProcessEnv,
    pushed: IPushedMerges,
  ): Promise<IActionModeOutcome> {
    const [pullRequest] = pushed.pullRequests;
    if (
      pullRequest === undefined ||
      pushed.pullRequests.length > 1 ||
      pullRequest.mergeCommit !== pushed.after
    ) {
      return Promise.resolve(this.toRefusal(pushed));
    }
    if (this.mergeRunner === null) {
      throw new ActionModeNotYetAvailableException(ActionMode.merge);
    }
    return this.mergeRunner.runMerged(inputs, environment, pullRequest);
  }

  /**
   * Finds the merged, previewed pull requests whose merges the push carried, in commit order.
   *
   * @returns them with the pushed tip, or `null` when no push started the run.
   * @throws PushModeRefusedException when the repository is unknown, before any request.
   */
  private async collectPushedMerges(
    inputs: IActionInputs,
    environment: NodeJS.ProcessEnv,
  ): Promise<IPushedMerges | null> {
    const event = await this.readEvent(environment);
    if (event?.after === undefined || event.ref?.startsWith(branchRefPrefix) !== true) {
      return null;
    }
    const repository = environment[repositoryVariable] ?? '';
    if (repository === '') {
      throw new PushModeRefusedException(`\`${repositoryVariable}\` is not set`);
    }
    const host = new GithubGitHost(
      this.actionInputService.toGithubHostSettings(repository, inputs, environment),
    );
    const commits = (event.commits ?? []).map(({ id }) => id);
    return {
      after: event.after,
      pullRequests: await this.listPreviewedMerges(
        host,
        commits,
        event.ref.slice(branchRefPrefix.length),
      ),
    };
  }

  /**
   * Looks the commits up `pushLookupBatchSize` at a time, keeping their order.
   *
   * @param host - the forge.
   * @param commits - the commits the push carried, in its order.
   * @param branch - the pushed branch.
   * @returns the previewed merges, in commit order.
   */
  private async listPreviewedMerges(
    host: GithubGitHost,
    commits: readonly string[],
    branch: string,
  ): Promise<IMergedPullRequest[]> {
    const pullRequests: IMergedPullRequest[] = [];
    for (let start = 0; start < commits.length; start += pushLookupBatchSize) {
      const batch = commits.slice(start, start + pushLookupBatchSize);
      const found = await Promise.all(
        batch.map((commit) => this.findPreviewedMerges(host, commit, branch)),
      );
      pullRequests.push(...found.flat());
    }
    return pullRequests;
  }

  /**
   * The merged pull requests into `branch` whose merge made `commit` and that hold the preview
   * comment.
   *
   * @param host - the forge, which matches only the preview author's marked comment.
   * @param commit - a commit the push carried.
   * @param branch - the pushed branch.
   */
  private async findPreviewedMerges(
    host: GithubGitHost,
    commit: string,
    branch: string,
  ): Promise<IMergedPullRequest[]> {
    const merged = (await host.listReviewRequestsMergedAs(commit)).filter(
      (request) => request.base === branch,
    );
    const comments = await Promise.all(
      merged.map((request) => host.findComment(request.id, previewCommentMarker)),
    );
    return merged
      .filter((_request, index) => comments[index] !== null)
      .map((request) => ({ id: request.id, mergeCommit: commit }));
  }

  /**
   * The outcome of a push whose previewed merges cannot be integrated one by one: the Note naming
   * them, and the refusal.
   *
   * @param pushed - the previewed merges and the pushed tip.
   */
  private toRefusal(pushed: IPushedMerges): IActionModeOutcome {
    const names = pushed.pullRequests.map(({ id }) => `#${id}`).join(', ');
    const note: IDiagnostic = {
      code: 'Action/PushMergesRefused',
      severity: DiagnosticSeverity.note,
      message: `The push carries merged, previewed pull requests ${names} that cannot be integrated one by one: merge integrates only the pushed tip's own merge. Their edited commit messages were not used.`,
      location: { spec: null, config: null, surface: null },
      target: null,
      fix: null,
    };
    return {
      diagnostics: [note],
      error: new PushModeRefusedException(
        `it carries ${String(pushed.pullRequests.length)} previewed merge(s), ${names}, not one merge at its tip ${pushed.after}`,
      ),
    };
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
