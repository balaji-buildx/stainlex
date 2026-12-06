/**
 * The inputs merge mode uses beyond `sharedModeInputs`; every other honoured input that is set
 * raises `Action/InputNotUsed` (P1). `github_token` reads the preview comment, `preview_comment_author`
 * names the login whose marked comment counts (push mode hands both on, task 589), and
 * `multiple_commit_messages` says whether a computed message is the target's own or the one every
 * SDK shares, as it did for the preview. `merge_branch` names the config branch merged into each
 * integrated branch after the build is integrated.
 */
export const mergeModeInputs: readonly string[] = [
  'config_path',
  'oas_path',
  'github_token',
  'preview_comment_author',
  'multiple_commit_messages',
  'merge_branch',
];

/**
 * The suffix that names a commit's first parent in git's revision syntax. The merge commit's first
 * parent is the base branch before the merge, the side the computed message is diffed from.
 */
export const firstParentSuffix = '^1';
