/**
 * The directory under stainlex's own `.stainlex/` that `adopt` makes its scratch clones in, one per
 * repository as `.stainlex/adopt/<repo-name>/` (M7 design §3.3, decision 2).
 */
export const adoptionDirectoryName = 'adopt';

/** The ref the config repository's `HEAD` is copied to in the scratch clone, for rung 4. */
export const configRepositoryRef = 'refs/stainlex/config-repository';

/**
 * Where the scratch clone keeps what is not T1, inside its own `.git` directory so that its working
 * tree holds T1 alone. Deleting the clone deletes it.
 */
export const scratchDataDirectory: readonly string[] = ['.git', 'stainlex'];

/** Under {@link scratchDataDirectory}: where every target is built, one directory per target. */
export const scratchOutputDirectoryName = 'output';

/** Under {@link scratchDataDirectory}: where a config-repo commit's tree is written to be measured. */
export const scratchInputsDirectoryName = 'inputs';

/** A mirror's directory suffix, dropped from `<repo-name>`. */
export const mirrorSuffixPattern = /\.git$/i;
