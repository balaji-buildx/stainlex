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
//   a `pull_request` started. A probe step asks whether that run uploaded the comment artefact
//   (`actions/list-workflow-run-artifacts`, filtered by `name`); only when it did does the job
//   download that artefact alone into the runner's temporary directory and run the `comment`
//   sub-action, which validates the document and posts it. So `make_comment: false` posts nothing
//   and stays green, while a download that fails stays red. The job has no checkout and no `run:`
//   step, and the probe's script reads the run id from the event payload, never from an expression,
//   so the pull request's code and text are never run.
// - `stainlex-push.yml` runs on `push` to the base branch (`branch`'s default) and runs the `push`
//   sub-action, which runs `merge` when the push brought one merged pull request with the action's
//   own preview comment, as its tip, and `build` otherwise. It checks out the pushed commit with its
//   first parent (`fetch-depth: 2`), which `merge` diffs against when a target needs its computed
//   message. Its `concurrency` group is one per SDK repository and branch, with
//   `cancel-in-progress: false` and `queue: max`, so that pushes are meant to wait their turn
//   rather than race for the same branches. Without `queue: max` a group holds one pending run and
//   a newer one cancels it, losing that push's merge (reviewer's unpinned source: GitHub changelog
//   2026-05-07, "concurrency groups now allow larger queues"; UNCONFIRMED, as are `queue: max`'s
//   ceiling and the order it runs in). `contents: write` lets the pipeline push when the SDK
//   branches live in this repository; pushing to a separate SDK repository needs a token with
//   access to it (UNCONFIRMED).
// - Both the comment and the push workflow pass `preview_comment_author` from one entry, so the login
//   that writes the comment and the login push mode trusts can only be changed together. It is
//   rendered explicitly, though it equals the input's default, so a user who swaps the token sees it.
// - The preview and push jobs install the check toolchain (`check-toolchain.mjs`, M6 task 596) before
//   the action step, because their modes run the TypeScript lint and test steps and a runner has no
//   `node_modules` beside the action. The comment job runs no check, so it installs nothing.
//
// The event payload fields the action reads, and the two REST operations named above, are from the
// pinned REST description (`github/rest-api-description` at `e4d3628f`). Everything below about how
// GitHub runs these files is UNCONFIRMED, not a pinned read of GitHub's docs: the `permissions` keys
// and that they cap the `GITHUB_TOKEN`; that a `pull_request` run from a fork gets a read-only token
// and no secrets; that a `workflow_run` workflow runs from the default branch with a token that can
// write; the `pull_request` activity types; the `push.branches`, `workflow_run.workflows` and `types`
// filters; `concurrency`, `cancel-in-progress` and `queue`; `github.ref_name`; how soon after a push
// GitHub associates a merge commit with its pull request (a run that looks before then builds);
// the `actions/checkout`, `actions/upload-artifact`, `actions/download-artifact` and
// `actions/github-script` versions and inputs (`persist-credentials`, `fetch-depth`,
// `if-no-files-found`, `run-id`, `github-token`, `script`), and github-script's `github`,
// `context` and `core`; step `id`s and `steps.<id>.outputs`; `actions: read` being what a
// cross-run listing and download need; `pull-requests: write` being enough to comment;
// `runner.temp`; and `cancelled()`. A fork's pull request can add its own workflow named
// `stainlex preview`, which also starts the comment workflow: harmless, because the document is
// untrusted either way and `comment`'s validation is the only gate.

import { honouredActionInputs } from '../src/constants/action-inputs.constant.ts';
import { sdkRepoConcurrencyGroupPrefix } from '../src/constants/build-mode.constant.ts';
import { previewCommentAuthor } from '../src/constants/comment-mode.constant.ts';
import {
  defaultPreviewDirectoryName,
  previewArtefactsDirectoryName,
  previewCommentFileName,
} from '../src/constants/preview-comment.constant.ts';
import {
  previewCommentArtefactName,
  previewCommentWorkflowName,
  previewCommentWorkflowPath,
  previewPackagesArtefactName,
  previewWorkflowName,
  previewWorkflowPath,
} from '../src/constants/preview-workflow.constant.ts';
import { pushWorkflowName, pushWorkflowPath } from '../src/constants/push-workflow.constant.ts';
import { renderToolchainInstallStep } from './check-toolchain.mjs';

/** Where the comment job downloads the document: a fresh directory outside the workspace. */
const downloadDirectory = `\${{ runner.temp }}/${previewCommentArtefactName}`;

/** The workflow's token, which the comment job passes to the download and the comment action. */
const workflowToken = `\${{ secrets.GITHUB_TOKEN }}`;

/**
 * The `preview_comment_author` entry, the one value both the comment workflow (which writes the
 * comment) and the push workflow (which trusts it) pass, so the two are always rendered together.
 * A user who passes another token as `github_token` changes it to that token's login in both.
 *
 * @type {[string, string]}
 */
const previewCommentAuthorInput = ['preview_comment_author', previewCommentAuthor];

/** Where a copied workflow names the published action. */
const actionReference = (mode) => `<owner>/<repository>/${mode}@<ref>`;

/** The comment job's probe step, whose output gates the download and the comment. */
const probeStepId = 'probe';

/** The comment job's gate: the preview run uploaded the comment artefact. */
const uploadedCondition = `\${{ steps.${probeStepId}.outputs.uploaded == 'true' }}`;

/**
 * The probe's script: lists the completed run's artefacts by the comment artefact's name and says
 * whether there is one. It reads the run id from the event payload, not from an expression.
 */
const probeScript = [
  'const { data } = await github.rest.actions.listWorkflowRunArtifacts({',
  '  owner: context.repo.owner,',
  '  repo: context.repo.repo,',
  '  run_id: context.payload.workflow_run.id,',
  `  name: ${JSON.stringify(previewCommentArtefactName)},`,
  '});',
  "core.setOutput('uploaded', String(data.total_count > 0));",
].join('\n');

/** The base branch the push workflow runs on: `branch`'s declared default. */
const baseBranch = honouredActionInputs.find(({ name }) => name === 'branch')?.defaultValue;

/**
 * Renders one step. Every scalar is a JSON string, which is also a valid YAML scalar.
 *
 * @param {string} uses the action the step runs
 * @param {ReadonlyArray<[string, string | boolean]>} inputs the step's `with:` entries
 * @param {string | null} condition the step's `if:`, or `null`
 * @param {string | null} id the step's `id:`, or `null`
 * @returns {string[]} the step's lines, indented for a job's `steps:`
 */
function renderStep(uses, inputs, condition = null, id = null) {
  const keys = [
    ['id', id],
    ['if', condition],
    ['uses', uses],
  ].filter(([, value]) => value !== null);
  const lines = keys.map(
    ([key, value], index) => `      ${index === 0 ? '- ' : '  '}${key}: ${JSON.stringify(value)}`,
  );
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
 * @param {readonly string[]} toolchainSpecifiers the pinned check toolchain packages
 * @returns {string} the file's text, LF-terminated
 */
function renderPreviewWorkflow(header, toolchainSpecifiers) {
  const uploadCondition = `\${{ !cancelled() }}`;
  return [
    header,
    '# Fork-safe preview, part 1 of 2: builds the preview with a read-only token and no secrets, and',
    `# uploads the comment document for "${previewCommentWorkflowName}" to post. Copy both files into`,
    '# `.github/workflows/` and replace `<owner>/<repository>` and `<ref>` with where you publish the',
    "# action. UNCONFIRMED, not a pinned read of GitHub's docs: the `permissions` keys, that a run",
    "# from a fork gets a read-only token and no secrets, and the actions' versions and inputs.",
    "# The install step puts the check toolchain in the runner's temporary directory. UNCONFIRMED: that",
    '# the image has npm and reaches the npm registry, and `$RUNNER_TEMP` and `$GITHUB_ENV`.',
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
    ...renderToolchainInstallStep(toolchainSpecifiers),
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
    '# document against its schema and a size cap before anything is posted. A preview that uploaded',
    '# no document (`make_comment: false`) skips the download and the comment. UNCONFIRMED, not a',
    "# pinned read of GitHub's docs: the `workflow_run` trigger running from the default branch with a",
    "# token that can write, the `permissions` keys, and the actions' versions and inputs.",
    "# `preview_comment_author` must match the push workflow's: change both if `github_token` is not",
    '# the workflow token (that `GITHUB_TOKEN` comments as github-actions[bot] is UNCONFIRMED).',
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
    ...renderStep('actions/github-script@v7', [['script', probeScript]], null, probeStepId),
    ...renderStep(
      'actions/download-artifact@v4',
      [
        ['name', previewCommentArtefactName],
        ['path', downloadDirectory],
        ['run-id', `\${{ github.event.workflow_run.id }}`],
        ['github-token', workflowToken],
      ],
      uploadedCondition,
    ),
    ...renderStep(
      actionReference('comment'),
      [
        ['output_dir', downloadDirectory],
        ['github_token', workflowToken],
        previewCommentAuthorInput,
      ],
      uploadedCondition,
    ),
    '',
  ].join('\n');
}

/**
 * Renders the `push` workflow, the one owner of a push to the base branch.
 *
 * @param {string} header the generated-file line
 * @param {readonly string[]} toolchainSpecifiers the pinned check toolchain packages
 * @returns {string} the file's text, LF-terminated
 */
function renderPushWorkflow(header, toolchainSpecifiers) {
  const group = `${sdkRepoConcurrencyGroupPrefix}/<sdk-owner>/<sdk-repository>/\${{ github.ref_name }}`;
  return [
    header,
    '# Push: on a push to the base branch, merges a previewed pull request with the commit messages',
    '# edited in its preview comment, or builds any other push. It is the only workflow that runs on',
    '# that push: do not also run `build` on it. Replace `<sdk-owner>/<sdk-repository>` with the SDK',
    '# repository the build pushes to, and `main` if your base branch differs. `queue: max` is meant',
    '# to keep every push waiting its turn; without it a newer push cancels a pending one. UNCONFIRMED,',
    "# not a pinned read of GitHub's docs: the `push.branches` filter, `concurrency` and `queue`, the",
    "# `permissions` keys, and the actions' versions and inputs. `preview_comment_author` must match",
    "# the comment workflow's: change both if `github_token` is not the workflow token.",
    "# The install step puts the check toolchain in the runner's temporary directory. UNCONFIRMED: that",
    '# the image has npm and reaches the npm registry, and `$RUNNER_TEMP` and `$GITHUB_ENV`.',
    `name: ${JSON.stringify(pushWorkflowName)}`,
    'on:',
    '  push:',
    `    branches: [${JSON.stringify(baseBranch)}]`,
    'permissions:',
    '  contents: write',
    '  pull-requests: read',
    'concurrency:',
    `  group: ${JSON.stringify(group)}`,
    '  cancel-in-progress: false',
    '  queue: max',
    'jobs:',
    '  push:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    ...renderStep('actions/checkout@v4', [['fetch-depth', '2']]),
    ...renderToolchainInstallStep(toolchainSpecifiers),
    ...renderStep(actionReference('push'), [
      ['github_token', workflowToken],
      previewCommentAuthorInput,
    ]),
    '',
  ].join('\n');
}

/**
 * Every generated workflow, by path relative to the output directory.
 *
 * @param {string} header the generated-file line
 * @param {readonly string[]} toolchainSpecifiers the pinned check toolchain packages
 * @returns {Array<[string, string]>} the files' paths and text
 */
export function renderWorkflows(header, toolchainSpecifiers) {
  return [
    [previewWorkflowPath, renderPreviewWorkflow(header, toolchainSpecifiers)],
    [previewCommentWorkflowPath, renderCommentWorkflow(header)],
    [pushWorkflowPath, renderPushWorkflow(header, toolchainSpecifiers)],
  ];
}
