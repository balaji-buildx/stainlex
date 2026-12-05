/**
 * One file's lines in a `git diff -U0` between `generated` and the integrated branch (task 641): the
 * custom code the file carries.
 */
export interface ICustomCodeDiff {
  /** The file, relative to the repository's root. */
  path: string;
  /** The lines the integrated branch has that `generated` does not, in order. */
  addedLines: string[];
  /** The lines `generated` has that the integrated branch does not, in order. */
  removedLines: string[];
}
