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

/**
 * Under {@link scratchDataDirectory}: where G0's tree is written, so the surface readers and the
 * parity checks read the baseline SDK beside T1 in the working tree.
 */
export const scratchBaselineDirectoryName = 'baseline';

/**
 * Under {@link scratchDataDirectory}: where a copy of T1 is written with G0's manifest version, the
 * side the drift classification reads instead of the working tree.
 */
export const scratchRegeneratedDirectoryName = 'regenerated';

/**
 * Under {@link scratchDataDirectory}: the adoption record, G0, G1, N0 and N1 as JSON, which
 * `adopt --resume` and `--rollback` read (stainlex's own file, UNCONFIRMED).
 */
export const adoptionRecordFileName = 'adoption.json';
