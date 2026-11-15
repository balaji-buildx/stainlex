import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';
import { GithubGitHost, type IGithubHostSettings } from '@stainlex/repo';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { GithubFakeClient } from '../../../../test/support/github-fake-client.mjs';
import {
  assertLoopbackBaseUrl,
  startScriptedGithubApi,
} from '../../../../test/support/scripted-github-api.mjs';
import { previewCommentMarker } from '../constants/preview-comment-markdown.constant.js';
import { PreviewArtefactKind } from '../enums/preview-artefact-kind.enum.js';
import type { IPreviewComment } from '../interfaces/i-preview-comment.js';
import { CommitMessageBlockService } from './commit-message-block.service.js';
import { PreviewCommentRendererService } from './preview-comment-renderer.service.js';

/**
 * M6 task 588: the preview comment's Markdown, and the one comment per pull request, updated in
 * place, through the scripted GitHub fake (567) and `IReviewRequestHost.upsertComment` (568).
 */

const blockService = new CommitMessageBlockService();
const renderer = new PreviewCommentRendererService(blockService);
const fake = new GithubFakeClient();
let host: GithubGitHost;

const warning: IDiagnostic = {
  code: 'Schema/MissingDescription',
  severity: DiagnosticSeverity.warning,
  message: 'The schema has no description. <!-- stainlex:commit-message --> @octocat',
  location: {
    spec: { file: 'openapi.yml', line: 4, column: 7, jsonPointer: '/components/schemas/Account' },
    config: null,
    surface: null,
  },
  target: null,
  fix: null,
};

/**
 * A comment document with these blocks.
 *
 * @param overrides - the fields that differ from the one-target default.
 */
function buildComment(overrides: Partial<IPreviewComment> = {}): IPreviewComment {
  return {
    schemaVersion: 1,
    base: 'main',
    headRef: 'add-endpoint',
    diagnostics: { introduced: [warning], fixed: [] },
    breaking: {
      schemaVersion: 1,
      isFailing: false,
      base: 'main',
      head: null,
      targets: [],
      modelDiff: {
        addedMethods: [{ methodKey: 'accounts.list', configKeyPath: 'resources.accounts' }],
        removedMethods: [],
        changedMethods: [],
        changedDefaults: [],
      },
      baselines: [],
      diagnostics: [],
      acknowledged: [],
    },
    commitMessage: null,
    targets: [
      {
        target: 'typescript',
        commitMessage: 'feat(typescript): add accounts.list',
        artefact: {
          kind: PreviewArtefactKind.npmTarball,
          files: ['artefacts/typescript/acme-1.0.0.tgz'],
          branch: null,
          commit: null,
        },
      },
      { target: 'go', commitMessage: 'feat(go): add accounts.list', artefact: null },
    ],
    ...overrides,
  };
}

beforeEach(async () => {
  const api = await startScriptedGithubApi();
  fake.api = api;
  assertLoopbackBaseUrl(api.origin);
  const settings: IGithubHostSettings = {
    owner: 'o',
    repository: 'r',
    tokenInput: 'input-token',
    environmentToken: undefined,
    apiBaseUrl: api.origin,
    uploadBaseUrl: api.origin,
  };
  host = new GithubGitHost(settings);
});

afterEach(async () => {
  await fake.stop();
});

describe('PreviewCommentRendererService: the Markdown', () => {
  it('shows each target, the diagnostics, the SDK diff and the blocks, and is deterministic', () => {
    const body = renderer.render(buildComment());

    expect(body).toContain('`typescript`');
    expect(body).toContain('acme-1.0.0.tgz');
    expect(body).toContain('not packed');
    expect(body).toContain('Schema/MissingDescription');
    expect(body).toContain('accounts.list');
    expect(body).not.toContain('\r');
    expect(renderer.render(buildComment())).toBe(body);
  });

  it('round-trips the per-target commit messages through the parser the merge mode uses', () => {
    const comment = buildComment();

    const blocks = blockService.readBlocks(renderer.render(comment));

    expect(blocks).toEqual([
      { target: 'typescript', message: 'feat(typescript): add accounts.list' },
      { target: 'go', message: 'feat(go): add accounts.list' },
    ]);
  });

  it('round-trips the one shared message under multiple_commit_messages false', () => {
    const comment = buildComment({
      commitMessage: 'feat: add accounts.list\n',
      targets: buildComment().targets.map((entry) => ({ ...entry, commitMessage: null })),
    });

    const blocks = blockService.readBlocks(renderer.render(comment));

    expect(blocks).toEqual([{ target: null, message: 'feat: add accounts.list' }]);
  });

  it('keeps untrusted diagnostic text inert: no forged block, no live mention', () => {
    const blocks = blockService.readBlocks(renderer.render(buildComment()));

    expect(blocks.map((block) => block.target)).toEqual(['typescript', 'go']);
    expect(renderer.render(buildComment())).toContain('`The schema has no description.');
  });

  it('lists at most 25 diagnostics and says how many more there are', () => {
    const many = Array.from({ length: 30 }, (_value, index) => ({
      ...warning,
      message: `finding ${String(index)}`,
    }));

    const body = renderer.render(buildComment({ diagnostics: { introduced: many, fixed: [] } }));

    expect(body).toContain('finding 24');
    expect(body).not.toContain('finding 25');
    expect(body).toContain('and 5 more');
  });
});

describe('PreviewCommentRendererService: upsert', () => {
  it('leaves one comment after two runs, the second replacing the first', async () => {
    const request = await host.openReviewRequest({
      head: 'add-endpoint',
      base: 'main',
      title: 't',
      body: 'b',
    });

    const first = await renderer.upsert(host, request.id, buildComment());
    const second = await renderer.upsert(
      host,
      request.id,
      buildComment({ headRef: 'add-endpoint-v2' }),
    );

    const comments = fake.api?.listComments('o', 'r', Number(request.id)) ?? [];
    expect(comments).toHaveLength(1);
    expect(second.id).toBe(first.id);
    expect(comments[0]?.body).toContain('add-endpoint-v2');
    expect(comments[0]?.body).not.toContain('`add-endpoint`');
    expect(comments[0]?.body.startsWith(`<!-- ${previewCommentMarker} -->`)).toBe(true);
  });
});
