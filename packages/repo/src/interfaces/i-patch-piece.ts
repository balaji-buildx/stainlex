import type { IHunkRange } from './i-hunk-range.js';

/**
 * One hunk, or one hunkless change, cut from a diff, with the file header it needs to be read as a
 * patch.
 */
export interface IPatchPiece {
  /** The repo-relative path of the file it changes. */
  readonly path: string;
  /** The patch text: the file's header lines, then the hunk. */
  readonly text: string;
  /** The older-side lines the hunk covers, or `null` when the change has no hunk. */
  readonly oldRange: IHunkRange | null;
}
