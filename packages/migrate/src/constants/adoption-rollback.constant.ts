/**
 * The branch `--push` proposes N1 from, in one PR into the integrated branch (M7 design appendix
 * §C, `--push`).
 */
export const adoptionReviewBranch = 'stainlex/adopt';

/**
 * The branch a rollback after the merge proposes the integrated branch's revert from. The name is
 * stainlex's own choice (UNCONFIRMED; listed in names to confirm).
 */
export const adoptionRevertBranch = 'stainlex/revert-adopt';

/**
 * The subject of each rollback commit, on `generated` and on the integrated branch: a `chore`, so
 * release state is untouched (M7 design appendix §C, which gives this exact text).
 */
export const adoptionRevertSubject = 'chore(internal): revert stainlex adoption';

/**
 * The trailer each rollback commit carries, valued with the commit it reverts (G1 on `generated`,
 * N1 on the revert branch), so a re-run recognises its own work and resumes instead of refusing.
 * The key is stainlex's own (UNCONFIRMED; listed in names to confirm).
 */
export const adoptionRevertTrailerKey = 'Stainlex-Adoption-Revert';
