import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { commentModeInputs } from '../constants/comment-mode.constant.js';
import { mergeWorkflowName, mergeWorkflowPath } from '../constants/merge-workflow.constant.js';
import {
  previewCommentArtefactName,
  previewCommentWorkflowName,
  previewCommentWorkflowPath,
  previewPackagesArtefactName,
  previewWorkflowName,
  previewWorkflowPath,
} from '../constants/preview-workflow.constant.js';
import type { IWorkflowFile, IWorkflowStep } from '../interfaces/i-workflow-file.js';

/**
 * M6 task 589: the generated workflows. The two of a fork-safe preview: the `pull_request` workflow
 * can only read and holds no secret; the `workflow_run` workflow may write a comment and never
 * checks out or runs the pull request's code. The merge workflow owns a merged pull request, and
 * every event has exactly one owning workflow.
 */

const generator = fileURLToPath(
  new URL('../../tools/generate-action-metadata.mjs', import.meta.url),
);

let distDirectory = '';
let previewText = '';
let preview: IWorkflowFile;
let comment: IWorkflowFile;
let merge: IWorkflowFile;

beforeAll(() => {
  distDirectory = mkdtempSync(join(tmpdir(), 'stainlex-589-workflows-'));
  const child = spawnSync(process.execPath, [generator, '--out', distDirectory], {
    encoding: 'utf8',
  });
  expect(child.status, child.stderr).toBe(0);
  previewText = readFileSync(join(distDirectory, previewWorkflowPath), 'utf8');
  preview = parse(previewText) as IWorkflowFile;
  comment = parse(
    readFileSync(join(distDirectory, previewCommentWorkflowPath), 'utf8'),
  ) as IWorkflowFile;
  merge = parse(readFileSync(join(distDirectory, mergeWorkflowPath), 'utf8')) as IWorkflowFile;
});

afterAll(() => {
  rmSync(distDirectory, { recursive: true, force: true });
});

/**
 * A workflow expression, as GitHub Actions writes one.
 *
 * @param body - what goes between the braces.
 */
function toExpression(body: string): string {
  return `\${{ ${body} }}`;
}

/** Every step of every job. */
function listSteps(workflow: IWorkflowFile): IWorkflowStep[] {
  return Object.values(workflow.jobs).flatMap((job) => job.steps);
}

describe('the generated preview workflow', () => {
  it('runs on pull_request, never pull_request_target, and may only read the contents', () => {
    expect(preview.name).toBe(previewWorkflowName);
    expect(preview.on).toEqual({
      pull_request: { types: ['opened', 'synchronize', 'reopened'] },
    });
    expect(preview.permissions).toEqual({ contents: 'read' });
    Object.values(preview.jobs).forEach((job) => {
      expect(job.permissions).toBeUndefined();
    });
  });

  it('names no secret and passes no token', () => {
    expect(previewText).not.toMatch(/secrets\./);
    expect(previewText).not.toMatch(/github_token|GITHUB_TOKEN/);
    const checkout = listSteps(preview).find(
      ({ uses }) => uses?.startsWith('actions/checkout@') === true,
    );
    expect(checkout?.with?.['persist-credentials']).toBe(false);
  });

  it('uploads the comment document on its own, and the packages, even when the preview failed', () => {
    const uploads = listSteps(preview).filter(
      ({ uses }) => uses?.startsWith('actions/upload-artifact@') === true,
    );

    expect(uploads.map((step) => step.with?.name)).toEqual([
      previewCommentArtefactName,
      previewPackagesArtefactName,
    ]);
    uploads.forEach((step) => {
      expect(step.if).toBe(toExpression('!cancelled()'));
    });
    expect(uploads[0]?.with?.path).toBe('stainlex-preview/preview-comment.json');
  });
});

describe('the generated comment workflow', () => {
  it('runs after the preview workflow completes, and only for a pull_request run', () => {
    expect(comment.name).toBe(previewCommentWorkflowName);
    expect(comment.on).toEqual({
      workflow_run: { workflows: [previewWorkflowName], types: ['completed'] },
    });
    Object.values(comment.jobs).forEach((job) => {
      expect(job.if).toBe(toExpression("github.event.workflow_run.event == 'pull_request'"));
    });
  });

  it('may read the run and write the comment, and nothing else', () => {
    expect(comment.permissions).toEqual({ actions: 'read', 'pull-requests': 'write' });
  });

  it('never checks out or runs code: it only downloads the document and runs the comment action', () => {
    const steps = listSteps(comment);

    steps.forEach((step) => {
      expect(step.run).toBeUndefined();
      expect(step.uses).not.toMatch(/^actions\/checkout@/);
    });
    expect(steps.map(({ uses }) => uses)).toEqual([
      'actions/download-artifact@v4',
      '<owner>/<repository>/comment@<ref>',
    ]);
  });

  it('downloads only the comment artefact of the run that completed, and hands the action its directory; no artefact (make_comment: false) is not a failure', () => {
    const [download, post] = listSteps(comment);

    expect(download?.['continue-on-error']).toBe(true);
    expect(download?.with).toEqual({
      name: previewCommentArtefactName,
      path: `${toExpression('runner.temp')}/${previewCommentArtefactName}`,
      'run-id': toExpression('github.event.workflow_run.id'),
      'github-token': toExpression('secrets.GITHUB_TOKEN'),
    });
    expect(post?.with).toEqual({
      output_dir: download?.with?.path,
      github_token: toExpression('secrets.GITHUB_TOKEN'),
    });
    expect(Object.keys(post?.with ?? {}).every((key) => commentModeInputs.includes(key))).toBe(
      true,
    );
  });
});

describe('the generated merge workflow', () => {
  it('runs on a closed pull request, only when it merged', () => {
    expect(merge.name).toBe(mergeWorkflowName);
    expect(merge.on).toEqual({ pull_request: { types: ['closed'] } });
    Object.values(merge.jobs).forEach((job) => {
      expect(job.if).toBe(toExpression('github.event.pull_request.merged == true'));
    });
  });

  it('may push the build and read the comment, and nothing else', () => {
    expect(merge.permissions).toEqual({ contents: 'write', 'pull-requests': 'read' });
  });

  it('checks out the merge commit with its first parent, then runs the merge action', () => {
    const [checkout, run] = listSteps(merge);

    expect(checkout?.uses).toBe('actions/checkout@v4');
    expect(checkout?.with?.ref).toBe(toExpression('github.event.pull_request.merge_commit_sha'));
    expect(Number(checkout?.with?.['fetch-depth'])).toBeGreaterThanOrEqual(2);
    expect(run?.uses).toBe('<owner>/<repository>/merge@<ref>');
    expect(run?.with).toEqual({ github_token: toExpression('secrets.GITHUB_TOKEN') });
  });
});

describe('the generated workflows together', () => {
  it('give each event exactly one owning workflow, and none runs build on the merge commit’s push', () => {
    const owners = [preview, comment, merge].flatMap((workflow) =>
      Object.entries(workflow.on).flatMap(([event, trigger]) =>
        (trigger?.types ?? ['*']).map((type) => `${event}:${type}`),
      ),
    );

    expect(new Set(owners).size).toBe(owners.length);
    expect(owners.some((owner) => owner.startsWith('push:'))).toBe(false);
  });
});
