import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  DiffReportService,
  type IBuildOutcome,
  type IBuildRequest,
  type IDiffOutcome,
  type IDiffRequest,
  type IStainlexCore,
  type IWorkspaceStatus,
} from '@stainlex/core';
import {
  createDiagnosticsModule,
  DiagnosticSeverity,
  FailOnThreshold,
} from '@stainlex/diagnostics';
import { CommitMessageService } from '@stainlex/release';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { GithubFakeClient } from '../../../../test/support/github-fake-client.mjs';
import type { IScriptedGithubApi } from '../../../../test/support/interfaces/i-scripted-github-api.js';
import {
  assertLoopbackBaseUrl,
  startScriptedGithubApi,
} from '../../../../test/support/scripted-github-api.mjs';
import { eventPathVariable } from '../constants/build-mode.constant.js';
import { apiUrlVariable, repositoryVariable } from '../constants/github-environment.constant.js';
import { previewCommentMarker } from '../constants/preview-comment-markdown.constant.js';
import { MergeSettingMissingException } from '../exceptions/merge-setting-missing.exception.js';
import type { IActionInputs } from '../interfaces/i-action-inputs.js';
import type { IActionModeOutcome } from '../interfaces/i-action-mode-outcome.js';
import type { IPullRequestEventPullRequest } from '../interfaces/i-pull-request-event.js';
import { ActionInputService } from './action-input.service.js';
import { CommitMessageBlockService } from './commit-message-block.service.js';
import { MergeModeService } from './merge-mode.service.js';
import { PreviewCommentService } from './preview-comment.service.js';

/**
 * M6 task 590's merge mode with the pipeline stubbed and the preview comment on the scripted GitHub
 * API (567): which message each target's generated commit gets, and when the computed one is used.
 */

/** The message 574 computes from an empty SDK-model diff: Stainless's own default. */
const computedMessage = 'feat(api): api update';

const mergeCommit = 'a'.repeat(40);

/** A pipeline that records its requests and answers from a fixed workspace of two targets. */
class StubCore implements Pick<IStainlexCore, 'build' | 'diff' | 'describeWorkspace'> {
  readonly buildRequests: IBuildRequest[] = [];
  readonly diffRequests: IDiffRequest[] = [];

  build(request: IBuildRequest): Promise<IBuildOutcome> {
    this.buildRequests.push(request);
    return Promise.resolve({
      diagnostics: [],
      isFailing: false,
      writtenTargets: [],
      failedTargets: [],
      error: null,
    });
  }

  diff(request: IDiffRequest): Promise<IDiffOutcome> {
    this.diffRequests.push(request);
    return Promise.resolve({
      base: request.base,
      head: request.head,
      targets: [],
      modelDiff: { addedMethods: [], removedMethods: [], changedMethods: [], changedDefaults: [] },
      baselines: [],
      diagnostics: [],
      acknowledged: [],
      isFailing: false,
      baseBuildDiagnostics: [],
      headBuildDiagnostics: [],
    });
  }

  describeWorkspace(): IWorkspaceStatus {
    return {
      workspace: {
        workspaceFilePath: null,
        configPath: 'stainless.yml',
        specPaths: ['openapi.yml'],
        targetOutputPaths: ['typescript', 'python'].map((target) => ({
          target,
          outputPath: `sdks/${target}`,
        })),
        generatorVersion: null,
      },
      rootDirectory: '/workspace',
      diagnostics: [],
    };
  }
}

function inputsOf(values: Record<string, string>): IActionInputs {
  return {
    values: new Map(Object.entries(values)),
    failOn: FailOnThreshold.error,
    guessConfig: false,
    multipleCommitMessages: null,
    ignoredInputs: [],
  };
}

const blocks = new CommitMessageBlockService();
const fake = new GithubFakeClient();
let api: IScriptedGithubApi;
let root: string;
let core: StubCore;
let service: MergeModeService;
let environment: NodeJS.ProcessEnv;

/** The comment service, recording which target each computed message was written for. */
class RecordingPreviewCommentService extends PreviewCommentService {
  readonly messageTargets: Array<string | null> = [];

  override writeCommitMessage(outcome: IDiffOutcome, target: string | null): string {
    this.messageTargets.push(target);
    return super.writeCommitMessage(outcome, target);
  }
}

let previewCommentService: RecordingPreviewCommentService;

/** Writes the event file of a closed pull request. */
function writeEvent(pullRequest: IPullRequestEventPullRequest | null): void {
  const eventPath = join(root, 'event.json');
  writeFileSync(
    eventPath,
    JSON.stringify(pullRequest === null ? {} : { pull_request: pullRequest }),
  );
  environment = {
    [eventPathVariable]: eventPath,
    [repositoryVariable]: 'o/r',
    [apiUrlVariable]: api.origin,
  };
}

/** Posts the preview comment on pull request 7 as the privileged job would, then as edited. */
async function postComment(body: string): Promise<void> {
  await fake.send('POST', '/repos/o/r/issues/7/comments', {
    body: `<!-- ${previewCommentMarker} -->\n${body}`,
  });
}

/** Runs the mode with these inputs. */
function runMerge(
  values: Record<string, string> = { github_token: 't' },
): Promise<IActionModeOutcome> {
  return service.run(inputsOf(values), environment);
}

/** The commit message each target's build was given, by target. */
function readBuiltMessages(): Record<string, string> {
  return Object.fromEntries(core.buildRequests[0]?.commitMessageByTarget ?? []);
}

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'stainlex-merge-mode-spec-'));
  api = await startScriptedGithubApi();
  fake.api = api;
  assertLoopbackBaseUrl(api.origin);
  core = new StubCore();
  const { diagnosticJsonService } = createDiagnosticsModule();
  previewCommentService = new RecordingPreviewCommentService(
    diagnosticJsonService,
    new DiffReportService(diagnosticJsonService),
    new CommitMessageService(),
  );
  service = new MergeModeService({
    stainlexCore: core,
    actionInputService: new ActionInputService(),
    commitMessageBlockService: blocks,
    previewCommentService,
    startDirectory: root,
  });
  writeEvent({ number: 7, merged: true, merge_commit_sha: mergeCommit });
});

afterEach(async () => {
  await fake.stop();
  rmSync(root, { recursive: true, force: true });
});

describe('MergeModeService: the edited messages', () => {
  it('builds, integrates and pushes with each target block as edited, without a diff', async () => {
    await postComment(
      [
        'prose',
        blocks.writeBlock('typescript', 'feat(typescript): edited'),
        blocks.writeBlock('python', 'fix(python): edited too'),
      ].join('\n'),
    );

    const outcome = await runMerge();
    const messages = readBuiltMessages();

    expect(outcome).toEqual({ diagnostics: [], error: null });
    expect(messages).toEqual({
      typescript: 'feat(typescript): edited',
      python: 'fix(python): edited too',
    });
    expect(core.buildRequests[0]).toMatchObject({
      startDirectory: root,
      isIntegrating: true,
      isPushing: true,
      isResuming: false,
      isTestStepSkipped: false,
    });
    expect(core.diffRequests).toEqual([]);
  });

  it('gives the shared block to every target that has no block of its own', async () => {
    await postComment(
      `${blocks.writeBlock(null, 'feat: shared')}\n${blocks.writeBlock('python', 'fix: own')}`,
    );

    await runMerge();
    expect(readBuiltMessages()).toEqual({ typescript: 'feat: shared', python: 'fix: own' });
  });

  it('computes the message for a target with no block or an emptied one, diffing from the merge commit first parent', async () => {
    await postComment(
      `${blocks.writeBlock('typescript', '')}\n${blocks.writeBlock('python', 'fix: kept')}`,
    );

    const outcome = await runMerge();
    const messages = readBuiltMessages();

    expect(outcome.diagnostics).toEqual([]);
    expect(messages).toEqual({ typescript: computedMessage, python: 'fix: kept' });
    expect(core.diffRequests).toHaveLength(1);
    expect(core.diffRequests[0]).toMatchObject({
      startDirectory: root,
      base: `${mergeCommit}^1`,
      head: null,
      isBreaking: true,
    });
  });

  it('computes every message, with no Warning, when the pull request has no preview comment', async () => {
    await fake.send('POST', '/repos/o/r/issues/7/comments', { body: 'a person wrote this' });

    const outcome = await runMerge();
    const messages = readBuiltMessages();

    expect(outcome).toEqual({ diagnostics: [], error: null });
    expect(messages).toEqual({ typescript: computedMessage, python: computedMessage });
    expect(previewCommentService.messageTargets).toEqual(['typescript', 'python']);
  });
});

describe('MergeModeService: an unreadable block', () => {
  it.each([
    [
      'a fence that never closes',
      '<!-- stainlex:commit-message target=python -->\n```text\nfix: open',
      5,
    ],
    [
      'two blocks for one target',
      `${blocks.writeBlock('python', 'a')}\n${blocks.writeBlock('python', 'b')}`,
      9,
    ],
  ])(
    'raises the Warning and uses the computed message for every target: %s',
    async (_case, body, line) => {
      await postComment(`${blocks.writeBlock('typescript', 'feat: edited')}\n${body}`);

      const outcome = await runMerge();
      const messages = readBuiltMessages();

      expect(outcome.error).toBeNull();
      expect(outcome.diagnostics).toEqual([
        expect.objectContaining({
          code: 'Action/CommitMessageUnreadable',
          severity: DiagnosticSeverity.warning,
          message: expect.stringContaining(
            `The commit-message block at line ${String(line)} of the preview comment`,
          ) as string,
        }),
      ]);
      expect(messages).toEqual({ typescript: computedMessage, python: computedMessage });
    },
  );
});

describe('MergeModeService: the run', () => {
  it('builds nothing for a pull request closed without merging, and still notes an unused input', async () => {
    writeEvent({ number: 7, merged: false, merge_commit_sha: null });

    const outcome = await runMerge({ github_token: 't', base_branch: 'main' });

    expect(core.buildRequests).toEqual([]);
    expect(outcome.error).toBeNull();
    expect(outcome.diagnostics.map(({ code, message }) => [code, message])).toEqual([
      [
        'Action/InputNotUsed',
        '`base_branch` is set but merge mode does not use it, so it had no effect.',
      ],
    ]);
  });

  it('refuses a run that no pull_request event started, building nothing', async () => {
    writeEvent(null);

    const outcome = await runMerge();

    expect(outcome.error).toBeInstanceOf(MergeSettingMissingException);
    expect(core.buildRequests).toEqual([]);
  });

  it('refuses a run with no repository variable, building nothing', async () => {
    delete environment[repositoryVariable];

    const outcome = await runMerge();

    expect(outcome.error).toMatchObject({ setting: repositoryVariable });
    expect(core.buildRequests).toEqual([]);
  });

  it('computes one shared message when multiple_commit_messages is false', async () => {
    const outcome = await service.run(
      { ...inputsOf({ github_token: 't' }), multipleCommitMessages: false },
      environment,
    );

    expect(outcome.error).toBeNull();
    expect(Object.fromEntries(core.buildRequests[0]?.commitMessageByTarget ?? [])).toEqual({
      typescript: computedMessage,
      python: computedMessage,
    });
    expect(previewCommentService.messageTargets).toEqual([null, null]);
  });
});
