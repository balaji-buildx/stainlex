/**
 * The branch a conflict review merges into: the integrated tip with the previous generated commit
 * merged in by `-s ours`, so the review's merge base is that commit (F37 branch table; M6 design
 * §3.2.3.3).
 */
export const integratedConflictBranch = 'integrated--merge-conflict';

/** The branch a conflict review brings in: the generated commit that conflicted (F37 branch table). */
export const generatedConflictBranch = 'generated--merge-conflict';

/**
 * The trailer the `-s ours` merge carries once per path the cherry-pick left unmerged, so a resume
 * reads which paths the human resolved from the repository alone (the name is a stainlex choice,
 * UNCONFIRMED against Stainless).
 */
export const conflictingPathTrailerKey = 'Stainlex-Conflicting-Path';

/**
 * The trailer the `-s ours` merge carries when the review is of a pick that merged cleanly but failed
 * post-merge vetting (570-V), with {@link mergeVetReviewReason} as its value: the review's record of
 * its kind, read from the repository alone, so its resume accepts custom-only hunks and vets the
 * resolution. The name is a stainlex choice, UNCONFIRMED.
 */
export const reviewReasonTrailerKey = 'Stainlex-Review-Reason';

/** The {@link reviewReasonTrailerKey} value of a post-merge vetting review. */
export const mergeVetReviewReason = 'merge-vet';

/** The `-s ours` merge's subject: stainlex's own wording, UNCONFIRMED, fixed so the commit is deterministic. */
export const conflictMergeText = 'chore: open a review of a generated-code conflict';

/**
 * The local ref that records how far a merged review's check got. A resume first points it at the
 * integrated branch's tip from just before the fast-forward: the custom-code baseline of that
 * resume and of any rerun after an interruption, and the furthest back a Fatal resets the
 * integrated branch (ON-44). Once the invariant held, it points at the resolution itself, which
 * marks the resolution as checked (ON-45). It is deleted when a `--push` run closes the review. The
 * name is a stainlex choice, UNCONFIRMED.
 */
export const reviewBaselineRef = 'refs/stainlex/review-baseline';

/**
 * The local ref that records the integrated branch's tip after the newest pick a resume made on top
 * of a resolution that is not checked yet. Commits on the integrated branch beyond it are not the
 * build's own, whatever trailer they carry (ON-48). It is deleted with {@link reviewBaselineRef}.
 * The name is a stainlex choice, UNCONFIRMED.
 */
export const reviewPicksRef = 'refs/stainlex/review-picks';

/** The integrated branch once a first release exists (F37 branch table); before one, the release branch plays its role. */
export const nextBranch = 'next';

/** The release branch when `production_repo` names no `#branch` (F37). */
export const defaultReleaseBranch = 'main';
