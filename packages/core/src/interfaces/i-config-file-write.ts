/**
 * A config file text that `lint --fix` has decided to write because a patch changed it.
 */
export interface IConfigFileWrite {
  /** The file, absolute and POSIX. */
  path: string;
  /** The file relative to the workspace root, for messages. */
  file: string;
  /** The patched text, in the line endings the file had. */
  text: string;
}
