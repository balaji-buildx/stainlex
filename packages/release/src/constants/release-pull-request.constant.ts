/**
 * The prefix of a release PR's head branch, `release-please--branches--` (release workflow observed,
 * §3; repo adoption §1). An existing branch with this prefix and the release branch after it is reused.
 */
export const releaseBranchPrefix = 'release-please--branches--';

/** The integrated branch a release PR brings in (F38): `next`. */
export const releaseSourceBranch = 'next';

/**
 * What joins the base branch and `next` in a new head branch's name, giving the observed
 * `release-please--branches--main--changes--next` (release workflow observed, §3). Only base `main`
 * is observed; the name for another base is UNCONFIRMED.
 */
export const releaseBranchChangesInfix = '--changes--';

/** The placeholder of `pull-request-title-pattern`, built so no string literal holds it. */
export const titleVersionPlaceholder = `$${'{version}'}`;

/**
 * The hidden line a release PR's body ends with, recording the version stainlex computed on its last
 * run: `<!-- stainlex:computed-version 1.3.0 -->`. A title whose version differs from it was edited by
 * a person. A stainlex mechanism: how Stainless told an edited title apart is UNCONFIRMED.
 */
export const computedVersionMarker = 'stainlex:computed-version';

/**
 * The heading of the release PR's list of detected breaks, which follows the changelog section. The
 * wording and place are stainlex's (F38 includes the annotation free, P10): UNCONFIRMED as Stainless's.
 */
export const detectedBreaksHeading = '### Detected breaking changes';

/**
 * What a detected break's line says when its acknowledging ignore entry gives no reason. Stainlex's
 * wording (UNCONFIRMED as anything Stainless wrote).
 */
export const missingBreakReason = 'no reason given';

/** The changelog file a release PR updates (release workflow observed, §4). */
export const changelogFileName = 'CHANGELOG.md';

/** The first line of `CHANGELOG.md` (`an-py CHANGELOG.md:1@40155da`). */
export const changelogTitle = '# Changelog';
