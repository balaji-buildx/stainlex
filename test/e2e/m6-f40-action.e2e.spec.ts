import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import type { IDiagnostic } from '@stainlex/diagnostics';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { previewCommentAuthor } from '../../apps/action/src/constants/comment-mode.constant.js';
import { previewCommentFileName } from '../../apps/action/src/constants/preview-comment.constant.js';
import type {
  IGithubPull,
  IScriptedGithubApi,
} from '../support/interfaces/i-scripted-github-api.js';
import { startScriptedGithubApi } from '../support/scripted-github-api.mjs';
import { repositoryRoot, testTimeoutMs } from './e2e-support.js';
import type { IF40ActionRun } from './interfaces/i-f40-action-run.js';
import type { IF40Workspace } from './interfaces/i-f40-workspace.js';
import {
  addEndpointBranch,
  git,
  installTarball,
  linkToolchain,
  listFileHashes,
  prepareF40Workspace,
  runReleasedMode,
  warningBranch,
  writeEvent,
} from './m6-f40-action-support.js';

/**
 * F40's acceptance (M6 task 596), end to end through the released action: `apps/action/dist`
 * committed as the root of a release ref and cloned at depth 1, as a runner checks it out, with no
 * `node_modules` beside it or above it (carry 2). Each sub-action runs as `node <mode>/index.mjs`
 * with its inputs as `INPUT_*` variables, against local repositories and the scripted GitHub API;
 * nothing is pushed or published anywhere else. The check toolchain is a directory of links to this
 * checkout's packages named by `STAINLEX_TOOLCHAIN_NODE_MODULES`, as the generated workflows' install
 * step lays it out (carry 1). TypeScript is the one target `build` ships, so it is the target checked.
 * The tests run in order: the merge (5) reads the comment the first preview (1) posted. In the `rest`
 * shard, whose seeded pnpm store packs the readme SDK offline.
 */

/** The token the comment and push jobs pass, which the forge attributes to the workflow's bot. */
const botToken = 'workflow-token';

/** The repository the action runs in, on the scripted forge. */
const repository = { owner: 'o', name: 'r' };

/** The Stainless preview job's inputs, unchanged (F40's list; the upstream example's exact set is UNCONFIRMED). */
const stainlessPreviewInputs: Readonly<Record<string, string>> = {
  INPUT_STAINLESS_API_KEY: 'unused-key',
  INPUT_ORG: 'acme',
  INPUT_PROJECT: 'acme',
  INPUT_OAS_PATH: 'openapi.yml',
  INPUT_CONFIG_PATH: 'stainless.yml',
  INPUT_GITHUB_TOKEN: botToken,
  INPUT_MAKE_COMMENT: 'true',
  INPUT_MULTIPLE_COMMIT_MESSAGES: 'true',
  INPUT_FAIL_ON: 'error',
};

/** Reads a run's diagnostics from its standard output, failing with everything it printed. */
function readDiagnostics(run: IF40ActionRun): IDiagnostic[] {
  expect(run.stdout.trim().startsWith('['), `${run.stdout}\n${run.stderr}`).toBe(true);
  return JSON.parse(run.stdout) as IDiagnostic[];
}

describe('F40 acceptance through the released action (M6 task 596)', () => {
  let workspace: IF40Workspace;
  let api: IScriptedGithubApi;
  let previewDirectory = '';
  let firstPreview: IF40ActionRun;

  /** The variables a `pull_request` run gets, for a pull request from `headOwner`'s branch. */
  function previewVariables(branch: string, headOwner: string): Record<string, string> {
    git(workspace.api, ['checkout', '--quiet', branch]);
    const eventPath = writeEvent(workspace.root, 'pull-request', {
      pull_request: {
        head: { repo: { full_name: `${headOwner}/${repository.name}` } },
        base: { repo: { full_name: `${repository.owner}/${repository.name}` } },
      },
    });
    return {
      GITHUB_WORKSPACE: workspace.api,
      GITHUB_REPOSITORY: `${repository.owner}/${repository.name}`,
      GITHUB_API_URL: api.origin,
      GITHUB_EVENT_PATH: eventPath,
      GITHUB_BASE_REF: 'main',
      GITHUB_HEAD_REF: branch,
      STAINLEX_TOOLCHAIN_NODE_MODULES: workspace.toolchain,
      INPUT_OUTPUT_DIR: mkdtempSync(join(workspace.root, 'preview-')),
    };
  }

  /** Opens a pull request on the forge and returns its number. */
  async function openPull(headOwner: string): Promise<number> {
    const response = await fetch(
      `${api.origin}/repos/${repository.owner}/${repository.name}/pulls`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title: 'Add cards.delete',
          head: `${headOwner}:${addEndpointBranch}`,
          base: 'main',
        }),
      },
    );
    return ((await response.json()) as IGithubPull).number;
  }

  /** Runs the privileged comment job for a completed preview run on `headOwner`'s branch. */
  function runComment(headOwner: string, documentDirectory: string): Promise<IF40ActionRun> {
    const eventPath = writeEvent(workspace.root, 'workflow-run', {
      workflow_run: {
        event: 'pull_request',
        head_branch: addEndpointBranch,
        head_sha: git(workspace.api, ['rev-parse', addEndpointBranch]),
        head_repository: {
          full_name: `${headOwner}/${repository.name}`,
          owner: { login: headOwner },
        },
      },
    });
    return runReleasedMode(workspace, 'comment', {
      GITHUB_REPOSITORY: `${repository.owner}/${repository.name}`,
      GITHUB_API_URL: api.origin,
      GITHUB_EVENT_PATH: eventPath,
      INPUT_OUTPUT_DIR: documentDirectory,
      INPUT_GITHUB_TOKEN: botToken,
    });
  }

  beforeAll(async () => {
    workspace = prepareF40Workspace();
    api = await startScriptedGithubApi();
    api.authenticateAs(botToken, previewCommentAuthor);
    api.trackBranchTips((branch) => git(workspace.api, ['rev-parse', branch]));
    const variables = previewVariables(addEndpointBranch, repository.owner);
    previewDirectory = variables.INPUT_OUTPUT_DIR ?? '';
    firstPreview = await runReleasedMode(workspace, 'preview', {
      ...variables,
      ...stainlessPreviewInputs,
    });
  }, testTimeoutMs);

  afterAll(async () => {
    await api.stop();
    rmSync(workspace.root, { recursive: true, force: true });
  }, testTimeoutMs);

  it(
    'runs from a clean checkout of the released dist/, and only with the toolchain directory (carries 1 and 2)',
    async () => {
      expect(listFileHashes(workspace.action)).toEqual(
        listFileHashes(join(repositoryRoot, 'apps/action/dist')),
      );
      const withoutToolchain = await runReleasedMode(workspace, 'preview', {
        ...previewVariables(addEndpointBranch, repository.owner),
        STAINLEX_TOOLCHAIN_NODE_MODULES: '',
      });
      expect(withoutToolchain.exitCode).toBe(1);
      expect(withoutToolchain.stderr).toMatch(/is not installed with stainlex/);
      const withoutTypes = await runReleasedMode(workspace, 'preview', {
        ...previewVariables(addEndpointBranch, repository.owner),
        STAINLEX_TOOLCHAIN_NODE_MODULES: linkToolchain(workspace.root, ['@types/jest']),
      });
      expect(withoutTypes.stderr).toMatch(/@types\/jest is not installed with stainlex nor in /);
    },
    testTimeoutMs,
  );

  it(
    'f40-acceptance-1: one comment with success, one new method, no break, and an artefact that installs',
    async () => {
      expect(firstPreview.exitCode, firstPreview.stderr).toBe(0);
      const pull = await openPull(repository.owner);
      const comment = await runComment(repository.owner, previewDirectory);
      expect(comment.exitCode, comment.stderr).toBe(0);

      const comments = api.listComments(repository.owner, repository.name, pull);
      expect(comments).toHaveLength(1);
      const body = comments[0]?.body ?? '';
      expect(comments[0]?.user.login).toBe(previewCommentAuthor);
      expect(body).toContain('Introduced: 0. Fixed: 0.');
      // One new method in the model diff; every surface change it makes to the SDK is additive.
      const sdkDiff = (/## SDK diff\n([\s\S]*?)\n\n/.exec(body)?.[1] ?? '').split('\n');
      const addedMethods = sdkDiff.filter((line) => line.startsWith('- added `'));
      const surfaceChanges = sdkDiff.filter((line) => line.startsWith('- `typescript` '));
      expect(addedMethods).toEqual(['- added `cards.delete`']);
      expect(surfaceChanges.length).toBeGreaterThan(0);
      expect(surfaceChanges.every((line) => line.endsWith(': additive'))).toBe(true);
      expect(addedMethods.length + surfaceChanges.length).toBe(sdkDiff.length);
      expect(body).toContain('The diff passes.\nAcknowledged breaks: 0.');
      const install =
        /`typescript`: `(artefacts\/typescript\/[^`]+\.tgz)`; install with `npm install <file>`/.exec(
          body,
        );
      expect(install, body).not.toBeNull();
      const installed = installTarball(workspace.root, join(previewDirectory, install?.[1] ?? ''));
      expect(installed.exitCode, installed.stderr).toBe(0);
      expect(JSON.parse(installed.stdout)).toMatchObject({ name: 'acme' });
    },
    testTimeoutMs,
  );

  // The run also names the toolchain directory, as the generated workflow's install step does: a
  // workflow that only swaps `uses:` has no such step, and its lint step fails (task 596 concern 1).
  it('f40-acceptance-2: the Stainless input set, unchanged, gives a working preview (given the check toolchain) and one Note per ignored input', () => {
    expect(firstPreview.exitCode, firstPreview.stderr).toBe(0);
    expect(readFileSync(join(previewDirectory, previewCommentFileName), 'utf8')).toContain(
      '"headRef": "add-endpoint"',
    );
    const notes = readDiagnostics(firstPreview).map(({ code, message }) => `${code} ${message}`);
    expect(notes.filter((note) => note.startsWith('Migration/HostedServiceKey'))).toEqual(
      ['stainless_api_key', 'org', 'project'].map(
        (name) =>
          `Migration/HostedServiceKey \`${name}\` is accepted and ignored: stainlex runs in your CI and has no hosted service.`,
      ),
    );
    expect(notes.filter((note) => note.startsWith('Action/InputNotUsed'))).toHaveLength(1);
    expect(notes.find((note) => note.startsWith('Action/InputNotUsed'))).toContain('github_token');
    expect(notes).toHaveLength(4);
  });

  it(
    'f40-acceptance-3: fail_on warning fails a pull request that introduces a Warning, and never does not',
    async () => {
      const failing = await runReleasedMode(workspace, 'preview', {
        ...previewVariables(warningBranch, repository.owner),
        INPUT_FAIL_ON: 'warning',
      });
      expect(failing.exitCode, failing.stderr).toBe(1);
      expect(readDiagnostics(failing).map(({ code, severity }) => `${code} ${severity}`)).toEqual([
        'Parameter/MissingSchema warning',
      ]);
      const passing = await runReleasedMode(workspace, 'preview', {
        ...previewVariables(warningBranch, repository.owner),
        INPUT_FAIL_ON: 'never',
      });
      expect(passing.exitCode, passing.stderr).toBe(0);
      expect(readDiagnostics(passing).map(({ code }) => code)).toEqual(['Parameter/MissingSchema']);
    },
    testTimeoutMs,
  );

  it(
    'f40-acceptance-4: a fork pull request is commented, and its preview makes no forge request and holds no token',
    async () => {
      const before = api.listRecordedRequests().length;
      const variables = previewVariables(addEndpointBranch, 'fork');
      const preview = await runReleasedMode(workspace, 'preview', variables);
      expect(preview.exitCode, preview.stderr).toBe(0);
      expect(api.listRecordedRequests().slice(before)).toEqual([]);
      expect(readDiagnostics(preview).map(({ code }) => code)).toEqual([
        'Action/ForkPreviewReadOnly',
      ]);
      const pull = await openPull('fork');
      const comment = await runComment('fork', variables.INPUT_OUTPUT_DIR ?? '');
      expect(comment.exitCode, comment.stderr).toBe(0);
      expect(api.listComments(repository.owner, repository.name, pull)).toHaveLength(1);
    },
    testTimeoutMs,
  );

  it(
    'f40-acceptance-5: after the merge, generated and next receive the commit message as edited in the comment',
    async () => {
      const [pull] = api.listPulls(repository.owner, repository.name);
      const [comment] = api.listComments(repository.owner, repository.name, pull?.number ?? 0);
      const edited = 'feat(api): add cards.delete, as a person edited it';
      await fetch(
        `${api.origin}/repos/${repository.owner}/${repository.name}/issues/comments/${String(comment?.id)}`,
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            body: (comment?.body ?? '').replace('feat(api): api update', edited),
          }),
        },
      );
      git(workspace.api, ['checkout', '--quiet', 'main']);
      git(workspace.api, [
        'merge',
        '--quiet',
        '--no-ff',
        addEndpointBranch,
        '-m',
        'Merge pull request #1',
      ]);
      const mergeCommit = git(workspace.api, ['rev-parse', 'HEAD']);
      api.mergePull(repository.owner, repository.name, pull?.number ?? 0, mergeCommit);
      const eventPath = writeEvent(workspace.root, 'push', {
        ref: 'refs/heads/main',
        after: mergeCommit,
        commits: [
          { id: git(workspace.api, ['rev-parse', addEndpointBranch]) },
          { id: mergeCommit },
        ],
      });

      const push = await runReleasedMode(workspace, 'push', {
        GITHUB_WORKSPACE: workspace.api,
        GITHUB_REPOSITORY: `${repository.owner}/${repository.name}`,
        GITHUB_API_URL: api.origin,
        GITHUB_EVENT_PATH: eventPath,
        STAINLEX_TOOLCHAIN_NODE_MODULES: workspace.toolchain,
        INPUT_GITHUB_TOKEN: botToken,
      });

      expect(push.exitCode, `${push.stdout}\n${push.stderr}`).toBe(0);
      for (const branch of ['generated', 'next']) {
        expect(git(workspace.sdkRemote, ['log', '-1', '--format=%s', branch])).toBe(edited);
      }
      expect(git(workspace.sdkRemote, ['ls-tree', '--name-only', 'next', '--', 'custom.ts'])).toBe(
        'custom.ts',
      );
    },
    testTimeoutMs,
  );
});
