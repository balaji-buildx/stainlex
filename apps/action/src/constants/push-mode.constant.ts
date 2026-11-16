/**
 * The input push mode consumes itself, to look up the pull request the pushed commit came from. It
 * is handed on to `merge`, which reads the comment with it, and taken out before `build`, which
 * would otherwise note it as unused (P1).
 */
export const pushLookupInput = 'github_token';

/** The prefix of a pushed branch's full ref (pinned `webhook-push` schema, `ref`). */
export const branchRefPrefix = 'refs/heads/';

/**
 * How many pushed commits push mode looks up at once: a merge-commit push carries the pull
 * request's own commits too, one lookup each, so the lookups are bounded rather than all started
 * together. A stainlex choice.
 */
export const pushLookupBatchSize = 8;
