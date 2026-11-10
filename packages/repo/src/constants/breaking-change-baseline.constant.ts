/**
 * The tag that marks an SDK repository's breaking-change baseline: the revision whose public
 * surface and tests a new build is compared against (F41, M6 design §3.1 item 4).
 */
export const breakingChangeBaselineTag = 'breaking-change-baseline';

/**
 * The release branch used as the baseline when the tag is absent: `main`, the default of
 * `targets.*.publish.release.branch` (`wiki/03-stainless-reference/config-reference-targets.md`).
 *
 * @remarks
 * Only the default. A configured branch, or the `#branch` of `production_repo` (F38), is not read
 * here yet.
 */
export const defaultReleaseBranch = 'main';
