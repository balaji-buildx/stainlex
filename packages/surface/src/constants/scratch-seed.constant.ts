/**
 * The directory names a copy of an SDK tree into a scratch directory leaves out: installed packages
 * and git's own data. The baseline compile check's seed and the parity runner's suite tree share it.
 */
export const scratchSeedExclusions: readonly string[] = ['node_modules', '.git'];
