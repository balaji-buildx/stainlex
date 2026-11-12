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

/** The `-s ours` merge's subject: stainlex's own wording, UNCONFIRMED, fixed so the commit is deterministic. */
export const conflictMergeText = 'chore: open a review of a generated-code conflict';

/** The integrated branch once a first release exists (F37 branch table); before one, the release branch plays its role. */
export const nextBranch = 'next';

/** The release branch when `production_repo` names no `#branch` (F37). */
export const defaultReleaseBranch = 'main';
