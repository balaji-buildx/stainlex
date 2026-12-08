import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';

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

/**
 * The Note a merge raises when `merge_branch` is unset (P1: nothing is silently skipped): the merged
 * build was integrated, but no config branch's custom code was merged into the integrated branch.
 * The upstream `merge/action.yml` defaults `merge_branch` to `preview/<head ref>` (pinned read,
 * platform workflow); stainlex takes no default, because its preview builds no config branch.
 */
export const configBranchNotMergedNote: IDiagnostic = {
  code: 'Action/ConfigBranchNotMerged',
  severity: DiagnosticSeverity.note,
  message:
    '`merge_branch` is not set, so merge mode merged no config branch: the merged build was integrated, and no config branch custom code was copied onto the integrated branch.',
  location: { spec: null, config: null, surface: null },
  target: null,
  fix: "Set `merge_branch` to the config branch whose custom code should reach the integrated branch, built with build mode's `branch` input and pushed; leave it unset when there is none.",
};
