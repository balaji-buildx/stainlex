/**
 * The part of a forge that lists the files of a repository at a revision (F38, task 597-R).
 *
 * @remarks
 * Implemented by the GitHub and GitLab adapters. The local git read of the same listing is
 * `GitHistoryService.listFilesAt`; `LocalGitHost` holds no repository, so it does not implement
 * this port.
 */
export interface IRepositoryTreeHost {
  /**
   * Lists every file in the repository at a revision, whatever its depth.
   *
   * @param revision - the commit, branch or tag whose tree is listed.
   * @returns the repository-relative POSIX paths of the files (never directories), in the host's
   *   order; never a partial list.
   * @throws RepositoryTreeTruncatedException when the host cut the listing short.
   * @throws ForgeRequestFailedException when the forge refuses the call.
   */
  listFiles(revision: string): Promise<readonly string[]>;
}
