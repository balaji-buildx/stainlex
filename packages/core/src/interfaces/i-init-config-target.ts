/**
 * Where `init` writes its config, and what it must not replace.
 */
export interface IInitConfigTarget {
  /** The file to write, absolute and POSIX. */
  path: string;
  /** The config that already exists, absolute and POSIX, or `null` when `init` writes the first. */
  existingPath: string | null;
}
