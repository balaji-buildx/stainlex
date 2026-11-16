// Renders the generated workflows (F40 "Safety" and "Merge"; M6 design §3.2.9; task 589), which
// `generate-action-metadata.mjs` writes under `dist/workflows/`. Each event has exactly one owning
// workflow, so no two stainlex modes ever run on the same event.
//
// - `stainlex-preview.yml` runs on `pull_request` (`opened`, `synchronize`, `reopened`) with
//   `contents: read` and names no secret. It checks out the pull request, runs the `preview`
//   sub-action, and uploads the comment document as its own artefact and the packed SDKs as another,
//   even when the preview failed `fail_on`, because a breaking change is when the comment matters
//   most. Under `make_comment: false` there is no document, so nothing is uploaded for it.
// - `stainlex-preview-comment.yml` runs on `workflow_run` when that workflow completes, only for a run
//   a `pull_request` started. It downloads the comment artefact alone into the runner's temporary
//   directory and runs the `comment` sub-action, which validates the document and posts it. It has no
//   checkout and no `run:` step, so it never checks out or runs the pull request's code. The download
//   step may fail without failing the job: with no artefact (`make_comment: false`) the `comment`
//   sub-action finds no document, posts nothing and raises a Note.
// - `stainlex-merge.yml` runs on `pull_request` `closed`, only for a merged pull request. It checks
//   out the merge commit with its first parent (`fetch-depth: 2`), which `merge` diffs against when a
//   target needs its computed message, and runs the `merge` sub-action. No generated workflow runs
//   `build` on `push`, so the merge commit's push never starts a second build that would commit first
//   and turn merge's edited message into a no-op.
//
// The event payload fields the action reads are typed from the pinned REST description
// (`github/rest-api-description` at `e4d3628f`). Everything below about how GitHub runs these files
// is UNCONFIRMED, not a pinned read of GitHub's docs: the `permissions` keys and that they cap the
// `GITHUB_TOKEN`; that a `pull_request` run from a fork gets a read-only token and no secrets; that a
// `workflow_run` workflow runs from the default branch with a token that can write; the
// `pull_request` activity types, and that `closed` with `merged` is a merge; the
// `workflow_run.workflows` and `types` filters; the `actions/checkout`, `actions/upload-artifact` and
// `actions/download-artifact` versions and inputs (`persist-credentials`, `fetch-depth`, `ref`,
// `if-no-files-found`, `run-id`, `github-token`); that downloading a missing artefact fails the step
// and that `continue-on-error` keeps the job green; `actions: read` being what a cross-run download
// needs; `pull-requests: write` being enough to comment; `runner.temp`; and `cancelled()`.

import {
  defaultPreviewDirectoryName,
  previewArtefactsDirectoryName,
  previewCommentFileName,
} from '../src/constants/preview-comment.constant.ts';
import { mergeWorkflowName, mergeWorkflowPath } from '../src/constants/merge-workflow.constant.ts';
import {
  previewCommentArtefactName,
  previewCommentWorkflowName,
  previewCommentWorkflowPath,
  previewPackagesArtefactName,
  previewWorkflowName,
  previewWorkflowPath,
} from '../src/constants/preview-workflow.constant.ts';

/** Where the comment job downloads the document: a fresh directory outside the workspace. */
const downloadDirectory = `\${{ runner.temp }}/${previewCommentArtefactName}`;

/** The workflow's token, which the comment job passes to the download and the comment action. */
const workflowToken = `\${{ secrets.GITHUB_TOKEN }}`;

/** Where a copied workflow names the published action. */
const actionReference = (mode) => `<owner>/<repository>/${mode}@<ref>`;

/**
 * Renders one step. Every scalar is a JSON string, which is also a valid YAML scalar.
 *
 * @param {string} uses the action the step runs
 * @param {ReadonlyArray<[string, string | boolean]>} inputs the step's `with:` entries
 * @param {string | null} condition the step's `if:`, or `null`
 * @param {boolean} isFailureTolerated whether the step sets `continue-on-error: true`
 * @returns {string[]} the step's lines, indented for a job's `steps:`
 */
function renderStep(uses, inputs, condition = null, isFailureTolerated = false) {
  const lines = condition === null ? [] : [`      - if: ${JSON.stringify(condition)}`];
  lines.push(`      ${condition === null ? '- ' : '  '}uses: ${JSON.stringify(uses)}`);
  if (isFailureTolerated) {
    lines.push('        continue-on-error: true');
  }
  lines.push('        with:');
  for (const [name, value] of inputs) {
    lines.push(`          ${name}: ${JSON.stringify(value)}`);
  }
  return lines;
}

/**
 * Renders the unprivileged `pull_request` workflow.
 *
 * @param {string} header the generated-file line
 * @returns {string} the file's text, LF-terminated
 */
function renderPreviewWorkflow(header) {
  const uploadCondition = `\${{ !cancelled() }}`;
  return [
    header,
    '# Fork-safe preview, part 1 of 2: builds the preview with a read-only token and no secrets, and',
    `# uploads the comment document for "${previewCommentWorkflowName}" to post. Copy both files into`,
    '# `.github/workflows/` and replace `<owner>/<repository>` and `<ref>` with where you publish the',
    "# action. UNCONFIRMED, not a pinned read of GitHub's docs: the `permissions` keys, that a run",
    "# from a fork gets a read-only token and no secrets, and the actions' versions and inputs.",
    `name: ${JSON.stringify(previewWorkflowName)}`,
    'on:',
    '  pull_request:',
    '    types: [opened, synchronize, reopened]',
    'permissions:',
    '  contents: read',
    'jobs:',
    '  preview:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    ...renderStep('actions/checkout@v4', [
      ['fetch-depth', '0'],
      ['persist-credentials', false],
    ]),
    ...renderStep(actionReference('preview'), [['output_dir', defaultPreviewDirectoryName]]),
    ...renderStep(
      'actions/upload-artifact@v4',
      [
        ['name', previewCommentArtefactName],
        ['path', `${defaultPreviewDirectoryName}/${previewCommentFileName}`],
        ['if-no-files-found', 'ignore'],
      ],
      uploadCondition,
    ),
    ...renderStep(
      'actions/upload-artifact@v4',
      [
        ['name', previewPackagesArtefactName],
        ['path', `${defaultPreviewDirectoryName}/${previewArtefactsDirectoryName}/`],
        ['if-no-files-found', 'ignore'],
      ],
      uploadCondition,
    ),
    '',
  ].join('\n');
}

/**
 * Renders the privileged `workflow_run` workflow.
 *
 * @param {string} header the generated-file line
 * @returns {string} the file's text, LF-terminated
 */
function renderCommentWorkflow(header) {
  return [
    header,
    '# Fork-safe preview, part 2 of 2: after the preview completes, downloads its comment document and',
    "# posts it. It never checks out or runs the pull request's code: the comment action validates the",
    '# document against its schema and a size cap before anything is posted. UNCONFIRMED, not a pinned',
    "# read of GitHub's docs: the `workflow_run` trigger running from the default branch with a token",
    "# that can write, the `permissions` keys, and the actions' versions and inputs. A run that uploaded",
    '# no document (`make_comment: false`) fails only the download step, and the comment action then',
    '# posts nothing.',
    `name: ${JSON.stringify(previewCommentWorkflowName)}`,
    'on:',
    '  workflow_run:',
    `    workflows: [${JSON.stringify(previewWorkflowName)}]`,
    '    types: [completed]',
    'permissions:',
    '  actions: read',
    '  pull-requests: write',
    'jobs:',
    '  comment:',
    `    if: ${JSON.stringify(`\${{ github.event.workflow_run.event == 'pull_request' }}`)}`,
    '    runs-on: ubuntu-latest',
    '    steps:',
    ...renderStep(
      'actions/download-artifact@v4',
      [
        ['name', previewCommentArtefactName],
        ['path', downloadDirectory],
        ['run-id', `\${{ github.event.workflow_run.id }}`],
        ['github-token', workflowToken],
      ],
      null,
      true,
    ),
    ...renderStep(actionReference('comment'), [
      ['output_dir', downloadDirectory],
      ['github_token', workflowToken],
    ]),
    '',
  ].join('\n');
}

/**
 * Renders the `merge` workflow, the one owner of a merged pull request.
 *
 * @param {string} header the generated-file line
 * @returns {string} the file's text, LF-terminated
 */
function renderMergeWorkflow(header) {
  return [
    header,
    '# Merge: when a previewed pull request merges, rebuilds at the merge commit and integrates with',
    '# the commit messages edited in the preview comment. It is the only workflow that runs on that',
    '# merge: do not also run `build` on `push` to the same branch, or `build` can commit first and the',
    "# edited message is lost. UNCONFIRMED, not a pinned read of GitHub's docs: the `closed` type and",
    "# `merged`, the `permissions` keys, that a fork's merged pull request gets a token that can push,",
    "# and the actions' versions and inputs.",
    `name: ${JSON.stringify(mergeWorkflowName)}`,
    'on:',
    '  pull_request:',
    '    types: [closed]',
    'permissions:',
    '  contents: write',
    '  pull-requests: read',
    'jobs:',
    '  merge:',
    `    if: ${JSON.stringify(`\${{ github.event.pull_request.merged == true }}`)}`,
    '    runs-on: ubuntu-latest',
    '    steps:',
    ...renderStep('actions/checkout@v4', [
      ['ref', `\${{ github.event.pull_request.merge_commit_sha }}`],
      ['fetch-depth', '2'],
    ]),
    ...renderStep(actionReference('merge'), [['github_token', workflowToken]]),
    '',
  ].join('\n');
}

/**
 * Every generated workflow, by path relative to the output directory.
 *
 * @param {string} header the generated-file line
 * @returns {Array<[string, string]>} the files' paths and text
 */
export function renderWorkflows(header) {
  return [
    [previewWorkflowPath, renderPreviewWorkflow(header)],
    [previewCommentWorkflowPath, renderCommentWorkflow(header)],
    [mergeWorkflowPath, renderMergeWorkflow(header)],
  ];
}
