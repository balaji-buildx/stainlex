import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createDiagnosticsModule, type IDiagnostic } from '@stainlex/diagnostics';
import { GitlabReviewRequestHost, hostedStainlessApiKeyInput } from '@stainlex/repo';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { IScriptedGitlabApi } from '../../../../test/support/interfaces/i-scripted-gitlab-api.js';
import { startScriptedGitlabApi } from '../../../../test/support/scripted-gitlab-api.mjs';
import {
  forgeCommentMaxLength,
  previewCommentMarker,
} from '../constants/preview-comment-markdown.constant.js';
import { previewCommentFileName } from '../constants/preview-comment.constant.js';
import { ActionExitCode } from '../enums/action-exit-code.enum.js';
import { ActionMode } from '../enums/action-mode.enum.js';
import type { IPreviewComment } from '../interfaces/i-preview-comment.js';
import { ActionInputService } from './action-input.service.js';
import { CapturingActionReporter } from './action-reporter.spec-support.js';
import { ActionProgramService } from './action-program.service.js';
import { CommitMessageBlockService } from './commit-message-block.service.js';
import { GitlabPreviewNoteService } from './gitlab-preview-note.service.js';
import { PreviewCommentRendererService } from './preview-comment-renderer.service.js';
import {
  createRecordingPacker,
  createStubbedPreviewMode,
  prepareWorkspace,
} from './preview-mode.spec-support.js';

/**
 * M6b task 594: the preview entrypoint run as a GitLab CI job would run it, with the template's
 * upper-case variables and a merge request pipeline's predefined variables, against the scripted
 * GitLab API. Nothing reaches the network (the fake refuses a non-loopback base URL).
 */

const projectPath = 'acme/api';
const previewEntry = join('/action', 'dist', 'preview', 'index.mjs');

describe('the preview entrypoint under GitLab CI (M6b task 594)', () => {
  let root = '';
  let api: IScriptedGitlabApi;
  let reporter: CapturingActionReporter;
  let program: ActionProgramService;

  /** The variables a merge request pipeline carries, plus the template's own. */
  function mergeRequestEnvironment(
    extra: Readonly<Record<string, string>> = {},
  ): NodeJS.ProcessEnv {
    return {
      GITLAB_CI: 'true',
      CI_PROJECT_DIR: join(root, 'repository/api'),
      CI_PROJECT_PATH: projectPath,
      CI_API_V4_URL: `${api.origin}/api/v4`,
      CI_MERGE_REQUEST_IID: '1',
      CI_MERGE_REQUEST_SOURCE_BRANCH_NAME: 'add-note',
      CI_MERGE_REQUEST_TARGET_BRANCH_NAME: 'main',
      GITLAB_TOKEN: 'glpat-fixture',
      STAINLEX_OUTPUT_DIR: join(root, 'preview'),
      ...extra,
    };
  }

  /** Runs the entrypoint once and returns the diagnostics it reported. */
  async function runPreview(
    extra: Readonly<Record<string, string>> = {},
  ): Promise<{ exitCode: ActionExitCode; reported: IDiagnostic[] }> {
    reporter = new CapturingActionReporter();
    const diagnosticsModule = createDiagnosticsModule();
    program = new ActionProgramService(
      new ActionInputService(),
      diagnosticsModule,
      reporter,
      new Map([
        [
          ActionMode.preview,
          createStubbedPreviewMode(prepareWorkspace(root), createRecordingPacker()),
        ],
      ]),
    );
    const exitCode = await program.run(previewEntry, mergeRequestEnvironment(extra));
    return { exitCode, reported: JSON.parse(reporter.stdout) as IDiagnostic[] };
  }

  beforeEach(async () => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-594-gitlab-'));
    api = await startScriptedGitlabApi();
    await new GitlabReviewRequestHost({
      projectPath,
      tokenInput: undefined,
      environmentToken: 'glpat-fixture',
      apiBaseUrl: `${api.origin}/api/v4`,
    }).openReviewRequest({
      head: 'add-note',
      base: 'main',
      title: 'Add a note',
      body: 'A merge request.',
    });
  });

  afterEach(async () => {
    await api.stop();
    rmSync(root, { recursive: true, force: true });
  });

  it('posts one note on the merge request, and a second run updates it in place', async () => {
    const first = await runPreview();
    const second = await runPreview();

    const notes = api.listNotes(projectPath, 1);
    expect(first.exitCode).toBe(ActionExitCode.success);
    expect(second.exitCode).toBe(ActionExitCode.success);
    expect(notes).toHaveLength(1);
    expect(notes[0]?.body.startsWith(`<!-- ${previewCommentMarker} -->`)).toBe(true);
    expect(notes[0]?.body).toContain('`add-note`');
    const writes = api
      .listRecordedRequests()
      .filter(({ method, path }) => method !== 'GET' && path.includes('/notes'));
    expect(writes.map(({ method }) => method)).toEqual(['POST', 'PUT']);
    expect(writes.every(({ headers }) => headers['private-token'] === 'glpat-fixture')).toBe(true);
  });

  it('posts the document 588 renders, and the note stays within the size cap and inside code spans', async () => {
    await runPreview();
    const written = JSON.parse(
      readFileSync(join(root, 'preview', previewCommentFileName), 'utf8'),
    ) as IPreviewComment;
    const renderer = new PreviewCommentRendererService(new CommitMessageBlockService());
    const note = new GitlabPreviewNoteService(renderer);
    const comment: IPreviewComment = {
      ...written,
      headRef: '`</details>\n# forged\n@everyone',
      targets: Array.from({ length: 100 }, (_value, index) => ({
        target: `t${String(index)}`,
        commitMessage: 'm'.repeat(4000),
        artefact: null,
      })),
    };

    await note.upsertNote(mergeRequestEnvironment(), comment);

    const [posted] = api.listNotes(projectPath, 1);
    expect(api.listNotes(projectPath, 1)).toHaveLength(1);
    expect(posted?.body).toBe(`<!-- ${previewCommentMarker} -->\n${renderer.render(comment)}`);
    expect(Buffer.byteLength(posted?.body ?? '', 'utf8')).toBeLessThan(forgeCommentMaxLength);
    expect(posted?.body).not.toContain('\n# forged');
  });

  it('posts nothing under STAINLEX_MAKE_COMMENT=false, and the build still passes', async () => {
    const outcome = await runPreview({ STAINLEX_MAKE_COMMENT: 'false' });

    expect(outcome.exitCode).toBe(ActionExitCode.success);
    expect(api.listNotes(projectPath, 1)).toEqual([]);
    expect(outcome.reported.map(({ code }) => code)).not.toContain('Action/InputNotUsed');
  });

  it('notes that STAINLEX_GITHUB_TOKEN is not used, pointing at GITLAB_TOKEN, and a hosted-service variable is ignored with a Note', async () => {
    const outcome = await runPreview({
      STAINLEX_GITHUB_TOKEN: 'ghs_secret',
      [`STAINLEX_${hostedStainlessApiKeyInput.toUpperCase()}`]: 'set',
    });

    const notes = outcome.reported.map(({ code, message }) => [code, message]);
    expect(notes).toEqual([
      ['Action/InputNotUsed', expect.stringContaining('GITLAB_TOKEN')],
      ['Migration/HostedServiceKey', expect.stringContaining(hostedStainlessApiKeyInput)],
    ]);
    expect(reporter.stdout).not.toContain('ghs_secret');
    expect(api.listNotes(projectPath, 1)).toHaveLength(1);
  });

  it('notes every other set input preview does not use, as on GitHub', async () => {
    const outcome = await runPreview({ STAINLEX_COMMIT_MESSAGE: 'feat: x' });

    expect(outcome.reported.map(({ code }) => code)).toEqual(['Action/InputNotUsed']);
  });

  it('ignores a bare project variable such as BRANCH or ORG, with no Note and no effect', async () => {
    const outcome = await runPreview({
      BRANCH: 'release',
      ORG: 'acme',
      PROJECT: 'api',
      OUTPUT_DIR: 'elsewhere',
      FAIL_ON: 'sometimes',
      [hostedStainlessApiKeyInput.toUpperCase()]: 'set',
    });

    expect(outcome.exitCode).toBe(ActionExitCode.success);
    expect(outcome.reported).toEqual([]);
    expect(api.listNotes(projectPath, 1)).toHaveLength(1);
  });

  it('fails with invalid usage, and posts nothing, when GITLAB_TOKEN is not set', async () => {
    const outcome = await runPreview({ GITLAB_TOKEN: '' });

    expect(outcome.exitCode).not.toBe(ActionExitCode.success);
    expect(reporter.stderr).toContain('GITLAB_TOKEN');
    expect(api.listNotes(projectPath, 1)).toEqual([]);
  });
});
