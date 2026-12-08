import type { IHunkRange } from './i-hunk-range.js';

/**
 * One hunk of a diff, reduced to what stays the same when the hunk is carried to another place: its
 * path and its `git patch-id --stable`, which ignores line numbers and whitespace, so a hunk
 * keeps its id when the lines around it move and when its line endings are LF or CRLF.
 */
export interface IHunkFingerprint {
  /** The repo-relative path of the file the hunk changes. */
  readonly path: string;
  /** The hunk's stable patch-id; for a change with no hunk (binary, mode), a hash of the change. */
  readonly patchId: string;
  /** The older-side lines it covers, or `null` for a change with no hunk, which covers the whole file. */
  readonly oldRange: IHunkRange | null;
}
