// No runtime import: `tools/generate-action-metadata.mjs` may load this file with Node's type
// stripping before anything is built.

/**
 * The GitLab CI behaviour the action relies on is UNCONFIRMED throughout: none of it is a pinned
 * read of GitLab's documentation (https://docs.gitlab.com/ci/variables/predefined_variables/ and
 * https://docs.gitlab.com/ci/yaml/ name it; neither was fetched for this task, which had no network).
 */

/** The variable GitLab sets to `true` in every CI job; the action's switch to GitLab behaviour. UNCONFIRMED. */
export const gitlabCiVariable = 'GITLAB_CI';

/**
 * The prefix of the variables that carry the action's inputs under GitLab CI: `oas_path` is
 * `STAINLEX_OAS_PATH`. Stainlex's own choice, UNCONFIRMED against any GitLab convention: a bare
 * `BRANCH` or `ORG` is an ordinary project variable, and GitLab injects project, group and instance
 * variables into every job, so a bare name could silently become an input.
 */
export const gitlabInputVariablePrefix = 'STAINLEX_';

/** The checkout's directory, where the action runs. UNCONFIRMED. */
export const gitlabProjectDirectoryVariable = 'CI_PROJECT_DIR';

/** The project's full path, such as `acme/api`, which the REST API takes URL-encoded as the project id. UNCONFIRMED. */
export const gitlabProjectPathVariable = 'CI_PROJECT_PATH';

/** The variable that carries the token the GitLab adapter authenticates with. */
export const gitlabTokenVariable = 'GITLAB_TOKEN';

/** The REST API's base URL for this GitLab instance, ending in `/api/v4`. UNCONFIRMED. */
export const gitlabApiUrlVariable = 'CI_API_V4_URL';

/** The merge request's `iid`, set on a merge request pipeline. UNCONFIRMED. */
export const gitlabMergeRequestIidVariable = 'CI_MERGE_REQUEST_IID';

/** The merge request's source branch, the preview's head. Set on a merge request pipeline. UNCONFIRMED. */
export const gitlabSourceBranchVariable = 'CI_MERGE_REQUEST_SOURCE_BRANCH_NAME';

/** The merge request's target branch, the preview's base. Set on a merge request pipeline. UNCONFIRMED. */
export const gitlabTargetBranchVariable = 'CI_MERGE_REQUEST_TARGET_BRANCH_NAME';

/**
 * The commit message of the pipeline's commit: build mode's loop guard reads it under GitLab CI,
 * where GitHub has an event file. UNCONFIRMED, and the risk is named: that it holds the FULL message
 * (the trailers are at the end), not only the title. If it were the title alone the guard would never
 * match and the build job, which pushes, would run on its own commit again and again.
 */
export const gitlabCommitMessageVariable = 'CI_COMMIT_MESSAGE';

/**
 * Why preview mode does not use `github_token` under GitLab CI: the note is posted with
 * `GITLAB_TOKEN`, and a GitHub-named token is never handed to the GitLab adapter.
 */
export const gitlabPreviewUnusedInputReasons: ReadonlyMap<string, string> = new Map([
  [
    'github_token',
    '`github_token` is not used under GitLab CI: the merge request note is posted with the GITLAB_TOKEN variable.',
  ],
]);

/**
 * The honoured inputs the template does not declare as variables: `spec_url` belongs to `sync` mode,
 * which has no GitLab path yet (its forge client is GitHub's), `github_token` is replaced by
 * `GITLAB_TOKEN`, `merge_branch` is read by no mode, and `preview_comment_author` belongs to the
 * GitHub-only `comment`, `push` and `merge` modes (tasks 589 and 590), which the template has no job
 * for. Setting one anyway raises `Action/InputNotUsed`.
 */
export const gitlabTemplateOmittedInputs: readonly string[] = [
  'spec_url',
  'github_token',
  'merge_branch',
  'preview_comment_author',
];
