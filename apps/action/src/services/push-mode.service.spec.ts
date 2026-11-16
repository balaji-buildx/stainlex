import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { IScriptedGithubApi } from '../../../../test/support/interfaces/i-scripted-github-api.js';
import {
  assertLoopbackBaseUrl,
  startScriptedGithubApi,
} from '../../../../test/support/scripted-github-api.mjs';
import { previewCommentMarker } from '../constants/preview-comment-markdown.constant.js';
import { ActionMode } from '../enums/action-mode.enum.js';
import { ActionModeNotYetAvailableException } from '../exceptions/action-mode-not-yet-available.exception.js';
import { PushModeRefusedException } from '../exceptions/push-mode-refused.exception.js';
import type { IActionInputs } from '../interfaces/i-action-inputs.js';
import type { IActionModeOutcome } from '../interfaces/i-action-mode-outcome.js';
import type { IActionModeRunner } from '../interfaces/i-action-mode-runner.js';
import type { IMergedPullRequest } from '../interfaces/i-merged-pull-request.js';
import type { IMergedPullRequestRunner } from '../interfaces/i-merged-pull-request-runner.js';
import type { IPushEvent } from '../interfaces/i-push-event.js';
import { ActionInputService } from './action-input.service.js';
import { PushModeService } from './push-mode.service.js';

/**
 * M6 task 589, fix rounds 2 and 3: the one workflow on a push to the base branch. It looks up the
 * pull requests whose merge made a commit the push carries, on the scripted GitHub API (567), and
 * runs `merge` for the one merged, previewed pull request whose merge is the pushed tip, `build`
 * when there is none, and refuses anything else.
 */

/** The commit the push brought to the base branch. */
const pushedCommit = 'c'.repeat(40);

/** A commit the push carried before its tip. */
const earlierCommit = 'b'.repeat(40);

/** The login the generated workflows' token comments as (UNCONFIRMED). */
const botLogin = 'github-actions[bot]';

/** What a stub runner returns. */
const quietOutcome: IActionModeOutcome = { diagnostics: [], error: null };

/** Records the calls a mode runner received. */
class RecordingBuildRunner implements IActionModeRunner {
  readonly calls: IActionInputs[] = [];

  /** {@inheritDoc IActionModeRunner.run} */
  run(inputs: IActionInputs): Promise<IActionModeOutcome> {
    this.calls.push(inputs);
    return Promise.resolve(quietOutcome);
  }
}

/** Records the merged pull requests the merge runner was handed. */
class RecordingMergeRunner implements IMergedPullRequestRunner {
  readonly calls: IMergedPullRequest[] = [];

  /** {@inheritDoc IMergedPullRequestRunner.runMerged} */
  runMerged(
    _inputs: IActionInputs,
    _environment: NodeJS.ProcessEnv,
    pullRequest: IMergedPullRequest,
  ): Promise<IActionModeOutcome> {
    this.calls.push(pullRequest);
    return Promise.resolve(quietOutcome);
  }
}

/**
 * A push of `commits` to `main`, whose tip is the last one.
 *
 * @param commits - the commits the push carries, oldest first.
 */
function buildEvent(commits: readonly string[] = [pushedCommit]): IPushEvent {
  return { ref: 'refs/heads/main', after: pushedCommit, commits: commits.map((id) => ({ id })) };
}

describe('PushModeService', () => {
  const actionInputService = new ActionInputService();
  let api: IScriptedGithubApi;
  let root = '';
  let build: RecordingBuildRunner;
  let merge: RecordingMergeRunner;
  let service: PushModeService;

  /** The inputs the generated push workflow passes. */
  function createInputs(): IActionInputs {
    return actionInputService.readInputs({ INPUT_GITHUB_TOKEN: 'token', INPUT_OAS_PATH: 'o.yml' });
  }

  /** Writes a push event and returns the environment a runner would give the job. */
  function writeEvent(event: IPushEvent = buildEvent()): NodeJS.ProcessEnv {
    const eventPath = join(root, 'event.json');
    writeFileSync(eventPath, JSON.stringify(event));
    return { GITHUB_EVENT_PATH: eventPath, GITHUB_REPOSITORY: 'o/r', GITHUB_API_URL: api.origin };
  }

  /**
   * Opens a pull request into `base`, and merges it as `mergeCommit` unless that is `null`.
   *
   * @returns its number.
   */
  async function openPull(
    head: string,
    base: string,
    mergeCommit: string | null = pushedCommit,
  ): Promise<number> {
    await fetch(`${api.origin}/repos/o/r/pulls`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title: 't', head, base }),
    });
    const number = api.listPulls('o', 'r').length;
    if (mergeCommit !== null) {
      api.mergePull('o', 'r', number, mergeCommit);
    }
    return number;
  }

  /** Comments on a pull request with a token: `bot-token` writes as the bot, any other as `o`. */
  async function comment(pullNumber: number, body: string, token = 'bot-token'): Promise<void> {
    await fetch(`${api.origin}/repos/o/r/issues/${String(pullNumber)}/comments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ body }),
    });
  }

  /** Opens a pull request, merges it as `mergeCommit` and gives it the bot's preview comment. */
  async function openPreviewedPull(head: string, mergeCommit = pushedCommit): Promise<number> {
    const number = await openPull(head, 'main', mergeCommit);
    await comment(number, `<!-- ${previewCommentMarker} -->\nthe preview`);
    return number;
  }

  beforeEach(async () => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-589-push-'));
    api = await startScriptedGithubApi();
    assertLoopbackBaseUrl(api.origin);
    api.authenticateAs('bot-token', botLogin);
    build = new RecordingBuildRunner();
    merge = new RecordingMergeRunner();
    service = new PushModeService(actionInputService, build, merge);
  });

  afterEach(async () => {
    await api.stop();
    rmSync(root, { recursive: true, force: true });
  });

  it('runs merge for the merged, previewed pull request whose merge is the pushed tip, and not build', async () => {
    const number = await openPreviewedPull('add-endpoint');

    const outcome = await service.run(
      createInputs(),
      writeEvent(buildEvent([earlierCommit, pushedCommit])),
    );

    expect(outcome).toEqual(quietOutcome);
    expect(merge.calls).toEqual([{ id: String(number), mergeCommit: pushedCommit }]);
    expect(build.calls).toEqual([]);
  });

  const marked = `<!-- ${previewCommentMarker} -->\np`;
  it.each([
    [
      'a merged pull request with no preview comment',
      'main',
      pushedCommit,
      ['a note', 'bot-token'],
    ],
    ['an open pull request only', 'main', null, [marked, 'bot-token']],
    ['a pull request merged into another branch', 'release', pushedCommit, [marked, 'bot-token']],
    [
      'a merged pull request whose marked comment a person wrote',
      'main',
      pushedCommit,
      [marked, 'person-token'],
    ],
  ])('runs build for %s', async (_name, base, mergeCommit, [body, token]) => {
    const number = await openPull('add-endpoint', base, mergeCommit);
    await comment(number, body ?? '', token);
    if (mergeCommit === null) {
      api.trackBranchTips(() => pushedCommit);
    }

    await service.run(createInputs(), writeEvent());

    expect(build.calls).toHaveLength(1);
    expect(merge.calls).toEqual([]);
  });

  it('runs build for a direct push, with no github_token for build to note as unused', async () => {
    const outcome = await service.run(createInputs(), writeEvent());

    expect(outcome).toEqual(quietOutcome);
    expect(merge.calls).toEqual([]);
    expect([...(build.calls[0]?.values.keys() ?? [])]).toEqual(['oas_path']);
  });

  it('runs build with no lookup when no push started the run, or the push carries no commit', async () => {
    await openPreviewedPull('add-endpoint');
    const setupCount = api.listRecordedRequests().length;

    await service.run(createInputs(), {});
    await service.run(createInputs(), writeEvent(buildEvent([])));

    expect(build.calls).toHaveLength(2);
    expect(merge.calls).toEqual([]);
    expect(api.listRecordedRequests()).toHaveLength(setupCount);
  });

  it('refuses a push carrying several merged, previewed pull requests, naming them in commit order, and runs neither mode', async () => {
    const earlier = await openPreviewedPull('first', earlierCommit);
    const tip = await openPreviewedPull('second', pushedCommit);

    const outcome = await service.run(
      createInputs(),
      writeEvent(buildEvent([earlierCommit, pushedCommit])),
    );

    expect(outcome.error).toBeInstanceOf(PushModeRefusedException);
    expect(outcome.diagnostics.map(({ code, severity }) => [code, severity])).toEqual([
      ['Action/PushMergesRefused', 'note'],
    ]);
    expect(outcome.diagnostics[0]?.message).toContain(`#${String(earlier)}, #${String(tip)}`);
    expect([build.calls, merge.calls]).toEqual([[], []]);
  });

  it('refuses a merged, previewed pull request the push carries below its tip, and runs neither mode', async () => {
    const number = await openPreviewedPull('add-endpoint', earlierCommit);

    const outcome = await service.run(
      createInputs(),
      writeEvent(buildEvent([earlierCommit, pushedCommit])),
    );

    expect(outcome.error).toBeInstanceOf(PushModeRefusedException);
    expect(outcome.diagnostics[0]?.message).toContain(`#${String(number)}`);
    expect([build.calls, merge.calls]).toEqual([[], []]);
  });

  it('refuses a merge it has no merge runner for, running no build', async () => {
    await openPreviewedPull('add-endpoint');
    const withoutMerge = new PushModeService(actionInputService, build, null);

    const outcome = await withoutMerge.run(createInputs(), writeEvent());

    expect(outcome.error).toEqual(new ActionModeNotYetAvailableException(ActionMode.merge));
    expect(build.calls).toEqual([]);
  });

  it('refuses a push when GITHUB_REPOSITORY is not set, before any request, running neither mode', async () => {
    const environment = { ...writeEvent(), GITHUB_REPOSITORY: '' };

    const outcome = await service.run(createInputs(), environment);

    expect(outcome.error).toBeInstanceOf(PushModeRefusedException);
    expect(api.listRecordedRequests()).toEqual([]);
    expect([build.calls, merge.calls]).toEqual([[], []]);
  });
});
