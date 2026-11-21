import { readFile } from 'node:fs/promises';

import { DiagnosticSeverity, DomainException, type IDiagnostic } from '@stainlex/diagnostics';
import { GithubGitHost } from '@stainlex/repo';

import { eventPathVariable } from '../constants/build-mode.constant.js';
import { previewCommentMarker } from '../constants/preview-comment-markdown.constant.js';
import {
  branchRefPrefix,
  pushCommitsCap,
  pushLookupBatchSize,
  pushModeInputs,
} from '../constants/push-mode.constant.js';
import { repositoryVariable } from '../constants/sync-mode.constant.js';
import { ActionMode } from '../enums/action-mode.enum.js';
import { ActionModeNotYetAvailableException } from '../exceptions/action-mode-not-yet-available.exception.js';
import { PushModeRefusedException } from '../exceptions/push-mode-refused.exception.js';
import type { IActionInputs } from '../interfaces/i-action-inputs.js';
import type { IActionModeOutcome } from '../interfaces/i-action-mode-outcome.js';
import type { IActionModeRunner } from '../interfaces/i-action-mode-runner.js';
import type { IMergedPullRequestRunner } from '../interfaces/i-merged-pull-request-runner.js';
import type { IPushEvent } from '../interfaces/i-push-event.js';
import type { IPushedCommits } from '../interfaces/i-pushed-commits.js';
import type { IPushedMerges } from '../interfaces/i-pushed-merges.js';
import type { IPushedPullRequest } from '../interfaces/i-pushed-pull-request.js';
import type { ActionInputService } from './action-input.service.js';

/**
 * The action's `push` mode (F40; M6 task 589, fix rounds 2 to 4): the one generated workflow on a
 * push to the base branch runs it, so a push has exactly one owner. It runs `merge` when the only
 * merged pull request the push brought is previewed and its merge is the pushed tip, `build` when
 * the push brought no previewed one, and refuses anything else.
 *
 * @remarks
 * - The candidates are the commits the push carried (`commits[].id`, pinned `webhook-push`), plus
 *   `after`, so the tip is looked up even when the list leaves it out. For each,
 *   `repos/list-pull-requests-associated-with-commit` (pinned `e4d3628f`) gives the merged pull
 *   requests whose `merge_commit_sha` is that commit, kept when merged into the pushed branch; each
 *   is previewed when it holds a preview comment the `preview_comment_author` login wrote. The
 *   lookups run `pushLookupBatchSize` at a time.
 * - A push that lists no commit (a reset back to an old merge commit, or a deletion) looks nothing
 *   up and builds, so an old merge is never run again. One that lists `pushCommitsCap` or more may
 *   be truncated (which commits the list keeps is not pinned), so it is refused before any request.
 * - A direct push, a merge without a preview, or a run no push started (no event file, or no `after`)
 *   runs `build`, with push mode's own inputs taken out of build's: build would otherwise raise
 *   `Action/InputNotUsed` for them (P1).
 * - A previewed merge alongside any other merged pull request (a merge queue's batch, or a push of
 *   several merge commits, previewed or not), or one below the tip, cannot be integrated one by one:
 *   `merge` rebuilds at the checked-out tip, so the other merges would go out under the tip's edited
 *   message. Push mode raises the `Action/PushMergesRefused` Note naming every one in the push's
 *   commit order (oldest first, UNCONFIRMED), plus `PushModeRefusedException`, and runs neither mode.
 * - Known limitation: a direct commit (from no pull request) pushed below a previewed tip merge has
 *   no pull request to find, so it is folded into that merge.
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
      const pushed = await this.readPush(environment);
      if (pushed === null) {
        return await this.buildRunner.run(this.toBuildInputs(inputs), environment);
      }
      if (pushed.commits.length >= pushCommitsCap) {
        return this.toRefusal(
          `The push lists ${String(pushed.commits.length)} commits, the most a push event holds, so it may have carried more and push mode cannot see every merge it brought. Neither merge nor build ran.`,
          `its event lists ${String(pushed.commits.length)} commits, at the ${String(pushCommitsCap)}-commit cap, so it may be truncated`,
        );
      }
      return await this.runPushed(inputs, environment, {
        after: pushed.after,
        pullRequests: await this.collectPushedMerges(inputs, environment, pushed),
      });
    } catch (error) {
      if (error instanceof DomainException) {
        return { diagnostics: [], error };
      }
      throw error;
    }
  }

  /**
   * Builds when no merge the push carried is previewed, hands the tip's previewed merge to `merge`
   * when it is the only merged pull request, and refuses any other set.
   *
   * @param inputs - the action's inputs, push mode's own included.
   * @param environment - the process environment.
   * @param pushed - every merged pull request the push carried, and the pushed tip.
   * @throws ActionModeNotYetAvailableException when `merge` has not landed.
   */
  private runPushed(
    inputs: IActionInputs,
    environment: NodeJS.ProcessEnv,
    pushed: IPushedMerges,
  ): Promise<IActionModeOutcome> {
    if (!pushed.pullRequests.some(({ isPreviewed }) => isPreviewed)) {
      return this.buildRunner.run(this.toBuildInputs(inputs), environment);
    }
    const [pullRequest] = pushed.pullRequests;
    if (
      pullRequest === undefined ||
      pushed.pullRequests.length > 1 ||
      pullRequest.mergeCommit !== pushed.after
    ) {
      return Promise.resolve(this.toMergesRefusal(pushed));
    }
    if (this.mergeRunner === null) {
      throw new ActionModeNotYetAvailableException(ActionMode.merge);
    }
    return this.mergeRunner.runMerged(inputs, environment, {
      id: pullRequest.id,
      mergeCommit: pullRequest.mergeCommit,
    });
  }

  /**
   * Finds every merged pull request into the pushed branch whose merge the push carried, in commit
   * order, the tip included.
   *
   * @throws PushModeRefusedException when the repository is unknown, before any request.
   */
  private async collectPushedMerges(
    inputs: IActionInputs,
    environment: NodeJS.ProcessEnv,
    pushed: IPushedCommits,
  ): Promise<IPushedPullRequest[]> {
    const repository = environment[repositoryVariable] ?? '';
    if (repository === '') {
      throw new PushModeRefusedException(`\`${repositoryVariable}\` is not set`);
    }
    const host = new GithubGitHost(
      this.actionInputService.toGithubHostSettings(repository, inputs, environment),
    );
    const commits = [...new Set([...pushed.commits, pushed.after])];
    const pullRequests: IPushedPullRequest[] = [];
    for (let start = 0; start < commits.length; start += pushLookupBatchSize) {
      const batch = commits.slice(start, start + pushLookupBatchSize);
      const found = await Promise.all(
        batch.map((commit) => this.findPushedMerges(host, commit, pushed.branch)),
      );
      pullRequests.push(...found.flat());
    }
    return pullRequests;
  }

  /**
   * The merged pull requests into `branch` whose merge made `commit`, each marked previewed when it
   * holds the preview comment.
   *
   * @param host - the forge, which matches only the preview author's marked comment.
   * @param commit - a commit the push carried.
   * @param branch - the pushed branch.
   */
  private async findPushedMerges(
    host: GithubGitHost,
    commit: string,
    branch: string,
  ): Promise<IPushedPullRequest[]> {
    const merged = (await host.listReviewRequestsMergedAs(commit)).filter(
      (request) => request.base === branch,
    );
    const comments = await Promise.all(
      merged.map((request) => host.findComment(request.id, previewCommentMarker)),
    );
    return merged.map((request, index) => ({
      id: request.id,
      mergeCommit: commit,
      isPreviewed: comments[index] !== null,
    }));
  }

  /**
   * The outcome of a push whose merges cannot be integrated one by one: the Note naming every merged
   * pull request it carried, previewed or not, and the refusal.
   *
   * @param pushed - the merged pull requests and the pushed tip.
   */
  private toMergesRefusal(pushed: IPushedMerges): IActionModeOutcome {
    const names = pushed.pullRequests
      .map(({ id, isPreviewed }) => (isPreviewed ? `#${id}` : `#${id} (not previewed)`))
      .join(', ');
    return this.toRefusal(
      `The push carries merged pull requests ${names} that cannot be integrated one by one: merge runs only when the push's one merged pull request is previewed and its merge is the pushed tip. Their edited commit messages were not used.`,
      `it carries ${String(pushed.pullRequests.length)} merged pull request(s), ${names}, not one previewed merge at its tip ${pushed.after}`,
    );
  }

  /**
   * The `Action/PushMergesRefused` Note and the refusal, with neither mode run.
   *
   * @param message - the Note's message.
   * @param reason - the refusal's reason.
   */
  private toRefusal(message: string, reason: string): IActionModeOutcome {
    const note: IDiagnostic = {
      code: 'Action/PushMergesRefused',
      severity: DiagnosticSeverity.note,
      message,
      location: { spec: null, config: null, surface: null },
      target: null,
      fix: null,
    };
    return { diagnostics: [note], error: new PushModeRefusedException(reason) };
  }

  /**
   * Reads the push to a branch that listed at least one commit, or `null` when no push started the
   * run (no event file, or no `after`), the ref is not a branch, or it listed no commit.
   *
   * @param environment - the process environment.
   */
  private async readPush(environment: NodeJS.ProcessEnv): Promise<IPushedCommits | null> {
    const eventPath = environment[eventPathVariable] ?? '';
    if (eventPath === '') {
      return null;
    }
    const event = JSON.parse(await readFile(eventPath, 'utf8')) as IPushEvent;
    const commits = (event.commits ?? []).map(({ id }) => id);
    if (event.after === undefined || event.ref?.startsWith(branchRefPrefix) !== true) {
      return null;
    }
    return commits.length === 0
      ? null
      : { after: event.after, branch: event.ref.slice(branchRefPrefix.length), commits };
  }

  /**
   * Build's inputs: push mode's own, without the inputs it consumed itself.
   *
   * @param inputs - the action's inputs.
   */
  private toBuildInputs(inputs: IActionInputs): IActionInputs {
    const values = new Map(inputs.values);
    pushModeInputs.forEach((name) => values.delete(name));
    return { ...inputs, values };
  }
}
