/**
 * The tag that marks an SDK repository's breaking-change baseline: the revision whose public
 * surface and tests a new build is compared against (F41, M6 design §3.1 item 4).
 */
export const breakingChangeBaselineTag = 'breaking-change-baseline';

/**
 * The remote whose tracking branch stands in for a missing local release branch: a CI checkout
 * usually has only `origin/<branch>` (unconfirmed name).
 */
export const releaseBranchRemote = 'origin';
