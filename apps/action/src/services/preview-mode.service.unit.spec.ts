import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  ChildProcessService,
  childProcessKillGraceMs,
  DiffBuildFailedException,
  DiffReportService,
  EnvService,
  type IBuildRequest,
  type IDiffOutcome,
  type IDiffRequest,
  type IStainlexCore,
  type IWorkspaceStatus,
  ToolchainService,
} from '@stainlex/core';
import { createDiagnosticsModule, FailOnThreshold } from '@stainlex/diagnostics';
import { CommitMessageService } from '@stainlex/release';
import { GeneratedBranchService, GitBranchService, GitRepositoryService } from '@stainlex/repo';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  assertLoopbackBaseUrl,
  startScriptedGithubApi,
} from '../../../../test/support/scripted-github-api.mjs';

import { honouredActionInputs } from '../constants/action-inputs.constant.js';
import { previewCommentFileName } from '../constants/preview-comment.constant.js';
import { PreviewRefMissingException } from '../exceptions/preview-ref-missing.exception.js';
import type { IActionInputs } from '../interfaces/i-action-inputs.js';
import type { IArtefactPackOutcome } from '../interfaces/i-artefact-pack-outcome.js';
import type { IArtefactPackRequest } from '../interfaces/i-artefact-pack-request.js';
import type { IPreviewComment } from '../interfaces/i-preview-comment.js';
import type { IPullRequestEvent } from '../interfaces/i-pull-request-event.js';
import { ActionInputService } from './action-input.service.js';
import { ArtefactPackService } from './artefact-pack.service.js';
import { PreviewCommentService } from './preview-comment.service.js';
import { PreviewModeService } from './preview-mode.service.js';

/**
 * M6 task 587's preview mode with the pipeline and the packer stubbed: which inputs it notes as
 * unused, how `multiple_commit_messages` shapes the comment, which SDK repository each target's
 * baseline reads, where output paths are resolved from, and how a refusal comes back.
 */

const runner = new ChildProcessService(new EnvService(), childProcessKillGraceMs);

/** A pipeline that records the diff request and answers from a fixed workspace and outcome. */
class StubCore implements Pick<IStainlexCore, 'diff' | 'describeWorkspace'> {
  readonly diffRequests: IDiffRequest[] = [];

  /** What the diff throws, when set: a side that does not build. */
  diffFailure: DiffBuildFailedException | null = null;

  constructor(private readonly status: IWorkspaceStatus) {}

  diff(request: IDiffRequest): Promise<IDiffOutcome> {
    this.diffRequests.push(request);
    if (this.diffFailure !== null) {
      return Promise.reject(this.diffFailure);
    }
    return Promise.resolve({
      base: request.base,
      head: request.head,
      targets: ['go', 'python', 'typescript'].map((target) => ({ target, changes: [] })),
      modelDiff: { addedMethods: [], removedMethods: [], changedMethods: [], changedDefaults: [] },
      baselines: [],
      diagnostics: [],
      acknowledged: [],
      isFailing: false,
      baseBuildDiagnostics: [],
      headBuildDiagnostics: [],
    });
  }

  describeWorkspace(request: IBuildRequest): IWorkspaceStatus {
    expect(request.startDirectory).toBeTruthy();
    return this.status;
  }
}

/** A packer that records each request and packs nothing. */
class RecordingPacker extends ArtefactPackService {
  readonly requests: IArtefactPackRequest[] = [];

  override pack(request: IArtefactPackRequest): Promise<IArtefactPackOutcome> {
    this.requests.push(request);
    return Promise.resolve({ artefact: null, diagnostics: [] });
  }
}

describe('PreviewModeService', () => {
  let root = '';
  let core: StubCore;
  let packer: RecordingPacker;
  let service: PreviewModeService;

  /**
   * The inputs, read as the action reads them from `INPUT_*`.
   *
   * @param values - each set input by name.
   */
  function createInputs(values: Readonly<Record<string, string>> = {}): IActionInputs {
    const environment = Object.fromEntries(
      Object.entries({ output_dir: join(root, 'preview'), ...values }).map(([name, value]) => [
        `INPUT_${name.toUpperCase()}`,
        value,
      ]),
    );
    return new ActionInputService().readInputs(environment);
  }

  /** GitHub's pull-request variables, the workspace a subdirectory of the workspace root. */
  function pullRequestEnvironment(): NodeJS.ProcessEnv {
    return {
      GITHUB_WORKSPACE: join(root, 'repository/api'),
      GITHUB_BASE_REF: 'main',
      GITHUB_HEAD_REF: 'add-note',
    };
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-587-preview-unit-'));
    // Two SDK clones and one plain output directory, under a workspace root above the start directory.
    for (const target of ['typescript', 'python']) {
      mkdirSync(join(root, 'repository/sdks', target, '.git'), { recursive: true });
    }
    mkdirSync(join(root, 'repository/sdks/go'), { recursive: true });
    core = new StubCore({
      workspace: {
        workspaceFilePath: '.stainless/workspace.json',
        configPath: 'stainless.yml',
        specPaths: ['openapi.yml'],
        targetOutputPaths: ['typescript', 'python', 'go'].map((target) => ({
          target,
          outputPath: `sdks/${target}`,
        })),
        generatorVersion: null,
      },
      rootDirectory: join(root, 'repository'),
      diagnostics: [],
    });
    packer = new RecordingPacker({
      childProcessService: runner,
      toolchain: new ToolchainService(new EnvService()),
      gitBranchService: new GitBranchService(runner, 'git'),
      gitRepositoryService: new GitRepositoryService(runner, 'git'),
      generatedBranchService: new GeneratedBranchService(runner, 'git'),
    });
    const { diagnosticJsonService } = createDiagnosticsModule();
    const diffReportService = new DiffReportService(diagnosticJsonService);
    service = new PreviewModeService({
      stainlexCore: core,
      diffReportService,
      previewCommentService: new PreviewCommentService(
        diagnosticJsonService,
        diffReportService,
        new CommitMessageService(),
      ),
      artefactPackService: packer,
      actionInputService: new ActionInputService(),
    });
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  /** Reads the comment the last run wrote. */
  function readComment(): IPreviewComment {
    const text = readFileSync(join(root, 'preview', previewCommentFileName), 'utf8');
    return JSON.parse(text) as IPreviewComment;
  }

  it('raises one Action/InputNotUsed Note for every set input preview does not use', async () => {
    const used = ['config_path', 'oas_path', 'base_revision', 'base_branch', 'output_dir'];
    const flags = ['fail_on', 'guess_config', 'multiple_commit_messages', 'make_comment'];
    const unused = honouredActionInputs
      .map(({ name }) => name)
      .filter((name) => !used.includes(name) && !flags.includes(name));
    const values = Object.fromEntries(unused.map((name) => [name, 'set']));

    const outcome = await service.run(createInputs(values), pullRequestEnvironment());

    const notes = outcome.diagnostics.filter(({ code }) => code === 'Action/InputNotUsed');
    expect(notes.map(({ message }) => message)).toEqual(
      unused.map(
        (name) => `\`${name}\` is set but preview mode does not use it, so it had no effect.`,
      ),
    );
    expect(unused).toEqual(expect.arrayContaining(['spec_url', 'commit_message', 'github_token']));
  });

  it('notes nothing for the inputs preview uses', async () => {
    const outcome = await service.run(
      createInputs({
        base_revision: 'v1',
        config_path: 'stainless.yml',
        multiple_commit_messages: 'true',
      }),
      pullRequestEnvironment(),
    );

    expect(outcome.diagnostics).toEqual([]);
    expect(core.diffRequests[0]?.base).toBe('v1');
  });

  it('diffs once, each target against its own SDK repository and a target with none against its own base build', async () => {
    await service.run(createInputs(), pullRequestEnvironment());

    expect(core.diffRequests).toHaveLength(1);
    expect(core.diffRequests[0]?.sdkRepository).toBeNull();
    expect([...(core.diffRequests[0]?.sdkRepositoryByTarget ?? new Map())]).toEqual([
      ['typescript', join(root, 'repository/sdks/typescript')],
      ['python', join(root, 'repository/sdks/python')],
    ]);
  });

  it('resolves output paths against the workspace root, not the start directory', async () => {
    await service.run(createInputs(), pullRequestEnvironment());

    expect(packer.requests.map(({ target, repositoryPath }) => [target, repositoryPath])).toEqual([
      ['go', join(root, 'repository/sdks/go')],
      ['python', join(root, 'repository/sdks/python')],
      ['typescript', join(root, 'repository/sdks/typescript')],
    ]);
  });

  it('writes one block per target by default and under multiple_commit_messages: true', async () => {
    await service.run(createInputs({ multiple_commit_messages: 'true' }), pullRequestEnvironment());

    const comment = readComment();
    expect(comment.commitMessage).toBeNull();
    expect(comment.targets.map(({ commitMessage }) => commitMessage)).toEqual([
      'feat(api): api update',
      'feat(api): api update',
      'feat(api): api update',
    ]);
  });

  it.each([
    ['unset', {}, true],
    ['true', { make_comment: 'true' }, true],
    ['false', { make_comment: 'false' }, false],
  ])(
    'writes the comment document for the comment job only when make_comment is not false (%s), noting nothing',
    async (_name, values, isWritten) => {
      const outcome = await service.run(createInputs(values), pullRequestEnvironment());

      expect(existsSync(join(root, 'preview', previewCommentFileName))).toBe(isWritten);
      expect(outcome).toEqual({ diagnostics: [], error: null });
    },
  );

  it('writes one block for every SDK under multiple_commit_messages: false', async () => {
    await service.run(
      createInputs({ multiple_commit_messages: 'false' }),
      pullRequestEnvironment(),
    );

    const comment = readComment();
    expect(comment.commitMessage).toBe('feat(api): api update');
    expect(comment.targets.map(({ commitMessage }) => commitMessage)).toEqual([null, null, null]);
    expect(packer.requests.map(({ commitMessage }) => commitMessage)).toEqual([
      'feat(api): api update',
      'feat(api): api update',
      'feat(api): api update',
    ]);
  });

  it('returns a missing base revision as the outcome error, with the Notes collected so far', async () => {
    const environment = { ...pullRequestEnvironment(), GITHUB_BASE_REF: '' };

    const outcome = await service.run(createInputs({ commit_message: 'set' }), environment);

    expect(outcome.error).toBeInstanceOf(PreviewRefMissingException);
    expect(outcome.diagnostics.map(({ code }) => code)).toEqual(['Action/InputNotUsed']);
    expect(core.diffRequests).toEqual([]);
  });

  it('returns a diff that fails as the outcome error, with the Notes collected so far, and packs nothing', async () => {
    const failure = new DiffBuildFailedException('head', null, ['the spec does not parse']);
    core.diffFailure = failure;

    const outcome = await service.run(
      createInputs({ github_token: 'set' }),
      pullRequestEnvironment(),
    );

    expect(outcome.error).toBe(failure);
    expect(outcome.diagnostics.map(({ code }) => code)).toEqual(['Action/InputNotUsed']);
    expect(packer.requests).toEqual([]);
  });

  it('reads fail_on into the diff, so the breaks it returns are judged at the same threshold', async () => {
    await service.run(createInputs({ fail_on: 'warning' }), pullRequestEnvironment());

    expect(core.diffRequests[0]?.failOn).toBe(FailOnThreshold.warning);
  });

  /**
   * Writes a `pull_request` event from `headRepository` into `o/r` and returns the variables a
   * runner gives the preview job.
   *
   * @param headRepository - the repository that holds the head branch.
   */
  function writePullRequestEvent(headRepository: string): NodeJS.ProcessEnv {
    const event: IPullRequestEvent = {
      pull_request: {
        head: { repo: { full_name: headRepository } },
        base: { repo: { full_name: 'o/r' } },
      },
    };
    const eventPath = join(root, 'event.json');
    writeFileSync(eventPath, JSON.stringify(event));
    return { ...pullRequestEnvironment(), GITHUB_EVENT_PATH: eventPath };
  }

  it("raises Action/ForkPreviewReadOnly on a fork's pull request and records zero write calls", async () => {
    const api = await startScriptedGithubApi();
    try {
      assertLoopbackBaseUrl(api.origin);
      const environment = {
        ...writePullRequestEvent('fork-owner/r'),
        GITHUB_REPOSITORY: 'o/r',
        GITHUB_API_URL: api.origin,
      };

      const outcome = await service.run(createInputs(), environment);

      expect(outcome.error).toBeNull();
      expect(outcome.diagnostics.map(({ code, severity }) => [code, severity])).toEqual([
        ['Action/ForkPreviewReadOnly', 'note'],
      ]);
      expect(readComment().headRef).toBe('add-note');
      expect(api.listRecordedRequests()).toEqual([]);
    } finally {
      await api.stop();
    }
  });

  it('raises nothing for a pull request from the same repository, or a run with no event', async () => {
    const sameRepository = await service.run(createInputs(), writePullRequestEvent('o/r'));
    const noEvent = await service.run(createInputs(), pullRequestEnvironment());

    expect(sameRepository.diagnostics).toEqual([]);
    expect(noEvent.diagnostics).toEqual([]);
  });
});
