/**
 * What to start for one tool command: an executable and its arguments, with no shell.
 */
export interface IToolInvocation {
  /** The absolute path of the executable. */
  readonly executable: string;
  /** Its arguments, with a package bin's installed path first for a `nodePackage` command. */
  readonly args: readonly string[];
}
