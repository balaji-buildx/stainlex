/**
 * Where rung 4 reads the config repository's history: the scratch clone, at the ref the config
 * repository's `HEAD` was copied to, so the user's config repository is never read in place.
 */
export interface IConfigRevision {
  /** The repository holding the copy: the scratch clone. */
  repositoryPath: string;
  /** The copy's ref. */
  revision: string;
}
