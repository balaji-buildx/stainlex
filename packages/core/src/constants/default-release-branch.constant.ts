/**
 * The release branch an SDK repository's baseline falls back to when it has no
 * `breaking-change-baseline` tag: `main`, the last fallback F38 names after `publish.release.branch`
 * and the `#branch` of `production_repo`. Neither key is honoured yet, so `diff --sdk-repo` always
 * uses it.
 */
export const defaultReleaseBranch = 'main';
