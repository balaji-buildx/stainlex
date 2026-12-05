/**
 * The ref `adopt --resume` fetches the remote's `integrated--merge-conflict` into, in the scratch
 * clone, to read the adoption conflict review's merged result (stainlex's own ref, UNCONFIRMED).
 */
export const reviewedIntegrationRef = 'refs/stainlex/reviewed-integration';

/**
 * The suffix of the fresh clone of the push target `adopt --rollback` reverts in, beside the
 * scratch clone: `.stainlex/adopt/<repo-name>-rollback/` (stainlex's own name, UNCONFIRMED).
 */
export const rollbackCloneSuffix = '-rollback';
