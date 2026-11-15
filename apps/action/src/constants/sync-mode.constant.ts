/**
 * The branch the spec pull request is opened from. A stainlex choice, UNCONFIRMED: the upstream
 * polling ran in a hosted dashboard, so it has no branch name to follow (F40 "Spec polling").
 */
export const specSyncBranch = 'stainlex/spec-sync';

/** The commit message and pull request title of a spec update. Stainlex's own wording, UNCONFIRMED. */
export const specSyncTitle = 'chore: update the OpenAPI spec';

/** How long the spec URL may take to answer before the run fails, in milliseconds. A stainlex choice, UNCONFIRMED. */
export const specFetchTimeoutMs = 30_000;

/**
 * The inputs sync mode uses beyond `sharedModeInputs`; every other honoured input that is set
 * raises `Action/InputNotUsed` (P1).
 */
export const syncModeInputs: readonly string[] = [
  'spec_url',
  'oas_path',
  'branch',
  'commit_message',
  'github_token',
];
