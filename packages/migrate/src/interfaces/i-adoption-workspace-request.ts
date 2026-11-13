/**
 * What `AdoptionWorkspaceService` makes a scratch clone from.
 */
export interface IAdoptionWorkspaceRequest {
  /** The user's repository, absolute: a working clone or a bare mirror. It is never written. */
  sourcePath: string;
  /** Where stainlex was run, absolute: the scratch clone goes under its `.stainlex/adopt/`. */
  startDirectory: string;
  /** The config repository (`--config-repo`), absolute, whose `HEAD` is copied in; `null` when none. */
  configRepositoryPath: string | null;
}
