import type { IPinnedFile } from './i-pinned-file.js';

/**
 * A set of files read from one GitHub repository at one commit, which `pnpm parity:fetch` pins and
 * fetches (M2c task 101, OD-45).
 *
 * @remarks
 * While `files` is empty the source is not pinned yet: the fetch lists the commit's tree once,
 * keeps the paths `include` matches, checks each download against the tree's git blob hash, and
 * writes the SHA-256s it computed into `files`. From then on it fetches only those files and refuses
 * any whose SHA-256 differs.
 */
export interface IPinnedSource {
  /** The repository, `<owner>/<name>`. */
  repository: string;
  /** The full 40-character commit SHA every file is read at. */
  commit: string;
  /** The directory below `test/parity/.cache/` the files are stored in, at their repository paths. */
  cacheDirectory: string;
  /** Regular expressions over repository paths: the scope the pin was taken from. */
  include: readonly string[];
  /** The pinned files, sorted by path; empty until the source is pinned. */
  files: readonly IPinnedFile[];
}
