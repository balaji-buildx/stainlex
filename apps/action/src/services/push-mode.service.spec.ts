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
 * M6 task 589 fix round 2: the one workflow on a push to the base branch. It looks up the pull
 * request the pushed commit came from, on the scripted GitHub API (567), and runs `merge` for a
 * merged, previewed pull request into that branch, else `build`.
 */

/** The commit the push brought to the base branch. */
const pushedCommit = 'c'.repeat(40);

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

  /** Writes a push event to `main` and returns the environment a runner would give the job. */
  function writeEvent(
    event: IPushEvent = { ref: 'refs/heads/main', after: pushedCommit },
  ): NodeJS.ProcessEnv {
    const eventPath = join(root, 'event.json');
    writeFileSync(eventPath, JSON.stringify(event));
    return { GITHUB_EVENT_PATH: eventPath, GITHUB_REPOSITORY: 'o/r', GITHUB_API_URL: api.origin };
  }

  /**
   * Opens a pull request into `base`, and merges it as the pushed commit when asked.
   *
   * @returns its number.
   */
  async function openPull(head: string, base: string, isMerged: boolean): Promise<number> {
    await fetch(`${api.origin}/repos/o/r/pulls`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title: 't', head, base }),
    });
    const number = api.listPulls('o', 'r').length;
    if (isMerged) {
      api.mergePull('o', 'r', number, pushedCommit);
    }
    return number;
  }

  /** Posts a comment on a pull request. */
  async function comment(pullNumber: number, body: string): Promise<void> {
    await fetch(`${api.origin}/repos/o/r/issues/${String(pullNumber)}/comments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ body }),
    });
  }

  beforeEach(async () => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-589-push-'));
    api = await startScriptedGithubApi();
    assertLoopbackBaseUrl(api.origin);
    build = new RecordingBuildRunner();
    merge = new RecordingMergeRunner();
    service = new PushModeService(actionInputService, build, merge);
  });

  afterEach(async () => {
    await api.stop();
    rmSync(root, { recursive: true, force: true });
  });

  it('runs merge for the merged, previewed pull request the pushed commit came from, and not build', async () => {
    const number = await openPull('add-endpoint', 'main', true);
    await comment(number, `<!-- ${previewCommentMarker} -->\nthe preview`);

    const outcome = await service.run(createInputs(), writeEvent());

    expect(outcome).toEqual(quietOutcome);
    expect(merge.calls).toEqual([{ id: String(number), mergeCommit: pushedCommit }]);
    expect(build.calls).toEqual([]);
  });

  it.each([
    ['a merged pull request with no preview comment', true, 'main', 'a person wrote this'],
    ['an open pull request only', false, 'main', `<!-- ${previewCommentMarker} -->\npreview`],
    [
      'a pull request merged into another branch',
      true,
      'release',
      `<!-- ${previewCommentMarker} -->\np`,
    ],
  ])('runs build for %s', async (_name, isMerged, base, body) => {
    const number = await openPull('add-endpoint', base, isMerged);
    await comment(number, body);
    if (!isMerged) {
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

  it('runs build with no lookup when no push started the run', async () => {
    await service.run(createInputs(), {});

    expect(build.calls).toHaveLength(1);
    expect(api.listRecordedRequests()).toEqual([]);
  });

  it('refuses two merged, previewed pull requests at the pushed commit, running neither mode', async () => {
    for (const head of ['one', 'two']) {
      const number = await openPull(head, 'main', true);
      await comment(number, `<!-- ${previewCommentMarker} -->\npreview`);
    }

    const outcome = await service.run(createInputs(), writeEvent());

    expect(outcome.error).toBeInstanceOf(PushModeRefusedException);
    expect([build.calls, merge.calls]).toEqual([[], []]);
  });

  it('refuses a merge it has no merge runner for, running no build', async () => {
    const number = await openPull('add-endpoint', 'main', true);
    await comment(number, `<!-- ${previewCommentMarker} -->\npreview`);
    const withoutMerge = new PushModeService(actionInputService, build, null);

    const outcome = await withoutMerge.run(createInputs(), writeEvent());

    expect(outcome.error).toEqual(new ActionModeNotYetAvailableException(ActionMode.merge));
    expect(build.calls).toEqual([]);
  });
});
