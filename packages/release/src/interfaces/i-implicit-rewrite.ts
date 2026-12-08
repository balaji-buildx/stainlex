/** How one implicit version file is rewritten: the file's path, and its new content from its current content. */
export interface IImplicitRewrite {
  /** The file's path from the repository root. */
  readonly path: string;
  /**
   * Rewrites the file.
   *
   * @param content - the file's current content.
   * @returns the file's new content.
   */
  readonly rewrite: (content: string) => string;
}
