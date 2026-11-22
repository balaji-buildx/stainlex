/**
 * The inputs push mode consumes itself, to look up the pull requests the pushed commits came from
 * and the preview comment's author. They are handed on to `merge`, which reads the comment with
 * them, and taken out before `build`, which would otherwise note them as unused (P1).
 */
export const pushModeInputs: readonly string[] = ['github_token', 'preview_comment_author'];

/**
 * The most commits a push event lists (pinned `webhook-push`, `commits`: "includes a maximum of 2048
 * commits"). A push that lists this many may have carried more, so push mode cannot see every merge
 * it brought and refuses it. Which commits a truncated list keeps is not pinned.
 */
export const pushCommitsCap = 2048;

/** The prefix of a pushed branch's full ref (pinned `webhook-push` schema, `ref`). */
export const branchRefPrefix = 'refs/heads/';

/**
 * How many pushed commits push mode looks up at once: a merge-commit push carries the pull
 * request's own commits too, one lookup each, so the lookups are bounded rather than all started
 * together. A stainlex choice.
 */
export const pushLookupBatchSize = 8;
